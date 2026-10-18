import TcpSocket from 'react-native-tcp-socket';
import { Platform, AppState, AppStateStatus } from 'react-native';
import { SpecializedRole } from './collabConstants';

export type CollabRole = 'master' | 'worker' | 'none';

export interface CollabMessage {
  type: 
    | 'JOIN'              // W → M: request to join
    | 'JOIN_ACK'          // M → W: confirmation with initial state
    | 'ROLE_ASSIGNMENT'   // M → all: role assignment
    | 'STATE_UPDATE'      // bidir: partial form update
    | 'OBS_SYNC'          // bidir: sync observations
    | 'HEARTBEAT'         // bidir: keep-alive
    | 'FINISH_SESSION'    // M → all: end session
    | 'NEXT_TREE'         // M → all: keep session but clear form
    | 'PEER_LIST'         // M → all: updated peer list
    | 'QUEUE_PUSH'        // Geo → todos: nuevo árbol encolado
    | 'QUEUE_UPDATE'      // Cualquiera → todos: actualización de form de un árbol en cola
    | 'QUEUE_SECTION_DONE'// Daso/Fito → todos: terminé mi sección de este árbol
    | 'QUEUE_EDIT_START'  // Cualquiera → todos: estoy editando este árbol
    | 'QUEUE_EDIT_END'    // Cualquiera → todos: dejé de editar este árbol
    | 'BATCH_SAVE'        // Master → todos: guardado en lote finalizado
    | 'RECONNECT'         // W → M: reconnect with previous peerId
    | 'PEER_DISCONNECTED';// local master UI event
  
  senderId?: string;
  senderName?: string;
  senderSpecializedRole?: SpecializedRole;
  data?: any;
  version?: number;
  timestamp?: number;
}

const DELIMITER = '###EOM###';

class CollabManager {
  private static instance: CollabManager;
  private server: any = null;
  private client: any = null;
  private role: CollabRole = 'none';
  private clients: Map<string, any> = new Map();
  private buffers: Map<string, string> = new Map(); // Per-socket buffer for server
  private clientBuffer: string = ''; // Buffer for worker
  private clientLastSeen: Map<string, number> = new Map();
  private clientToSenderId: Map<string, string> = new Map();
  private onMessageReceived: ((msg: CollabMessage) => void) | null = null;
  private onConnectionStatusChange: ((connected: boolean) => void) | null = null;
  private heartbeatInterval: any = null;

  // Reconnect logic
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 50; // Increased to 50 for better resilience on mobile (doze mode)
  private reconnectTimer: any = null;
  private retryTimer: any = null;
  private lastHost: string = '';
  private lastPort: number = 0;
  private lastSenderName: string = 'Worker';
  private appStateSubscription: any = null;

  private constructor() {
    this.appStateSubscription = AppState.addEventListener('change', this.handleAppStateChange);
  }

  private handleAppStateChange = (nextAppState: AppStateStatus) => {
    if (nextAppState === 'active') {
      const now = Date.now();
      this.lastMasterSeen = now;
      this.clientLastSeen.forEach((_, id) => {
        this.clientLastSeen.set(id, now);
      });
    }
  };

  public static getInstance(): CollabManager {
    if (!CollabManager.instance) {
      CollabManager.instance = new CollabManager();
    }
    return CollabManager.instance;
  }

  public setCallbacks(
    onMsg: (msg: CollabMessage) => void,
    onStatus: (connected: boolean) => void
  ) {
    this.onMessageReceived = onMsg;
    this.onConnectionStatusChange = onStatus;
  }

  private activePort: number = 8888;

  private lastMasterSeen: number = 0;

  private lastTickTime: number = 0;

  // --- HEARTBEAT LOGIC ---
  private startHeartbeat() {
    this.stopHeartbeat();
    this.lastTickTime = Date.now();
    this.heartbeatInterval = setInterval(() => {
        const now = Date.now();
        const deltaTick = now - this.lastTickTime;
        this.lastTickTime = now;
        
        // If the interval fired much later than expected, the app was suspended.
        // Ignore this tick to prevent false timeouts.
        if (deltaTick > 15000) {
            console.log(`[Collab] App suspension detected (delta=${deltaTick}ms), skipping timeout check`);
            this.lastMasterSeen = now;
            this.clientLastSeen.forEach((_, id) => this.clientLastSeen.set(id, now));
            return;
        }
        
        if (this.role === 'master') {
            this.sendMessage({ type: 'HEARTBEAT' });
            this.clients.forEach((_, id) => {
                const lastSeen = this.clientLastSeen.get(id) || 0;
                if (now - lastSeen > 25000) {
                    console.log(`[Collab] Client timeout: ${id}`);
                    this.cleanupClient(id);
                }
            });
        } else if (this.role === 'worker' && this.client) {
            this.sendMessage({ type: 'HEARTBEAT' });
            if (now - this.lastMasterSeen > 25000) {
                console.log('[Collab] Master timeout detected by Worker, attempting reconnect...');
                this.scheduleReconnect();
            }
        }
    }, 10000); 
  }

  private stopHeartbeat() {
    if (this.heartbeatInterval) {
        clearInterval(this.heartbeatInterval);
        this.heartbeatInterval = null;
    }
  }

  // --- MASTER LOGIC (Server) ---
  public startMasterSession(host: string = '0.0.0.0', basePort: number = 8888) {
    if (this.role === 'master' && this.server) {
        console.log('[Collab] Master session already active on', host);
        return;
    }

    this.stopSession(); 
    this.role = 'master';
    this.activePort = basePort;
    
    const tryListen = (port: number) => {
        // Abort if role changed or session stopped during retry delay
        if (this.role !== 'master') return;
        
        try {
          this.server = TcpSocket.createServer((socket) => {
            const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
            console.log('[Collab] Client connected:', clientId);
            this.clients.set(clientId, socket);
            this.buffers.set(clientId, '');
            this.clientLastSeen.set(clientId, Date.now());

            socket.on('data', (data) => {
              this.clientLastSeen.set(clientId, Date.now());
              let buffer = this.buffers.get(clientId) || '';
              buffer += data.toString();
              const messages = buffer.split(DELIMITER);
              this.buffers.set(clientId, messages.pop() || '');

              messages.forEach(rawMsg => {
                  if (!rawMsg.trim()) return;
                  try {
                      const message = JSON.parse(rawMsg);
                      this.handleIncomingMessage(message, clientId);
                  } catch (e) {
                      console.error('[Collab] Error parsing master chunk:', e);
                  }
              });
            });

            socket.on('error', (err: any) => {
                const errStr = String(err?.message || err || '').toLowerCase();
                if (errStr.includes('broken pipe') || errStr.includes('epipe') || errStr.includes('econnreset') || errStr.includes('connection reset')) {
                    // Suppress harmless log for broken pipe during large photo uploads
                    this.cleanupClient(clientId);
                    return;
                }
                console.error(`[Collab] Socket error for ${clientId}:`, err);
                this.cleanupClient(clientId);
            });
            socket.on('close', () => {
                console.log(`[Collab] Socket closed for ${clientId}`);
                this.cleanupClient(clientId);
            });
          });

          this.server.on('error', (err: any) => {
            const errStr = (err?.message || err?.toString() || '').toUpperCase();
            if (errStr.includes('EADDRINUSE') && port < basePort + 10) {
                console.log(`[Collab] Port ${port} busy, retrying on ${port + 1} in 500ms...`);
                try { this.server?.close(); } catch(e) {}
                this.server = null;
                if (this.retryTimer) clearTimeout(this.retryTimer);
                this.retryTimer = setTimeout(() => tryListen(port + 1), 500);
            } else {
                console.error('[Collab] Server BIND error:', err);
                this.onConnectionStatusChange?.(false);
                try { this.server?.close(); } catch(e) {}
                this.server = null;
                this.role = 'none';
            }
          });

          this.server.listen({ port, host, reuseAddress: true }, () => {
            this.activePort = port;
            console.log(`[Collab] Master server listening on ${host}:${port}`);
            this.onConnectionStatusChange?.(true);
            this.startHeartbeat();
          });

        } catch (err) {
          console.error('[Collab] Critical failure starting server:', err);
          this.server = null;
          this.role = 'none';
        }
    };

    tryListen(basePort);
  }

  public getActivePort() { return this.activePort; }

  private cleanupClient(clientId: string) {
    this.clients.delete(clientId);
    this.buffers.delete(clientId);
    const senderId = this.clientToSenderId.get(clientId);
    if (senderId) {
        this.onMessageReceived?.({ type: 'PEER_DISCONNECTED', senderId });
        this.clientToSenderId.delete(clientId);
    }
  }

  // --- WORKER LOGIC (Client) ---
  public joinSession(host: string, port: number, isReconnect = false, senderName = 'Worker') {
    if (!isReconnect) {
        this.stopSession();
        this.reconnectAttempts = 0;
        this.lastSenderName = senderName;
    }
    
    this.role = 'worker';
    this.lastHost = host;
    this.lastPort = port;
    this.clientBuffer = '';
    
    try {
      this.client = TcpSocket.createConnection({ port, host }, () => {
        console.log('[Collab] Connected to Master');
        this.lastMasterSeen = Date.now();
        this.reconnectAttempts = 0; // reset on success
        this.onConnectionStatusChange?.(true);
        this.sendMessage({ type: isReconnect ? 'RECONNECT' : 'JOIN', senderName: this.lastSenderName });
        this.startHeartbeat();
      });

      this.client.on('data', (data: any) => {
        this.lastMasterSeen = Date.now();
        this.clientBuffer += data.toString();
        const messages = this.clientBuffer.split(DELIMITER);
        this.clientBuffer = messages.pop() || '';

        messages.forEach(rawMsg => {
            if (!rawMsg.trim()) return;
            try {
                const message = JSON.parse(rawMsg);
                this.handleIncomingMessage(message);
            } catch (e) {
                console.error('[Collab] Error parsing worker chunk:', e, rawMsg.substring(0, 50));
            }
        });
      });

      this.client.on('error', (error: any) => {
          const errStr = String(error?.message || error || '').toLowerCase();
          if (errStr.includes('broken pipe') || errStr.includes('epipe') || errStr.includes('econnreset') || errStr.includes('connection reset')) {
              return; // Suppress
          }
          console.error('[Collab] Worker Socket error:', error);
      });

      this.client.on('close', () => {
        console.log('[Collab] Connection to Master closed');
        this.client = null;
        this.stopHeartbeat();
        this.scheduleReconnect();
      });
    } catch (err) {
      console.error('[Collab] Failed to join session:', err);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.role !== 'worker') return;
    
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        console.log('[Collab] Max reconnect attempts reached. Giving up.');
        this.onConnectionStatusChange?.(false);
        this.role = 'none';
        return;
    }
    
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 8000);
    this.reconnectAttempts++;
    
    console.log(`[Collab] Scheduling reconnect attempt ${this.reconnectAttempts} in ${delay}ms...`);
    
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
        if (this.role === 'worker') {
            this.joinSession(this.lastHost, this.lastPort, true);
        }
    }, delay);
  }

  // --- COMMON LOGIC ---
  private handleIncomingMessage(msg: CollabMessage, clientId?: string) {
    if (msg.type !== 'HEARTBEAT') {
        console.log(`[Collab] 📥 Received ${msg.type} from ${msg.senderSpecializedRole || clientId || 'Server'}`, msg.data ? `Keys: ${Object.keys(msg.data).join(', ')}` : '');
    }
    if (clientId) {
        this.clientLastSeen.set(clientId, Date.now());
        // For JOIN/RECONNECT, inject clientId so the receiver knows the socket id
        if (msg.type === 'JOIN' || msg.type === 'RECONNECT') {
            msg.senderId = clientId;
        }
        if (msg.senderId) {
            this.clientToSenderId.set(clientId, msg.senderId);
        }
    }
    else {
        this.lastMasterSeen = Date.now();
    }

    if (msg.type === 'HEARTBEAT') return;

    // Si el Master cerró la sesión intencionalmente, el Worker debe detener
    // su gestor TCP para no entrar en un bucle infinito de reconexión.
    if (msg.type === 'FINISH_SESSION' && this.role === 'worker') {
        console.log('[Collab] Intentionally stopping worker TCP session due to FINISH_SESSION');
        this.stopSession();
    }

    if (this.role === 'master' && (msg.type === 'STATE_UPDATE' || msg.type === 'OBS_SYNC')) {
      this.broadcast(msg, clientId);
    }
    this.onMessageReceived?.(msg);
  }

  public sendMessage(msg: CollabMessage) {
    if (msg.type !== 'HEARTBEAT') {
        console.log(`[Collab] 📤 Sending ${msg.type} as ${this.role}`, msg.data ? `Keys: ${Object.keys(msg.data).join(', ')}` : '');
    }
    if (this.role === 'worker' && this.client) {
      const data = JSON.stringify(msg) + DELIMITER;
      try {
        this.client.write(data);
      } catch (e) {
        console.error('[Collab] Failed to send message (Worker):', e);
      }
    } else if (this.role === 'master') {
      this.broadcast(msg);
    }
  }

  private broadcast(msg: CollabMessage, excludeClientId?: string) {
    if (msg.type !== 'HEARTBEAT') {
        console.log(`[Collab] 📡 Broadcasting ${msg.type} to ${this.clients.size} clients (excluding ${excludeClientId || 'none'})`);
    }
    const data = JSON.stringify(msg) + DELIMITER;
    this.clients.forEach((socket, id) => {
      if (id !== excludeClientId) {
        try {
            socket.write(data);
        } catch (e) {
            console.error('[Collab] Broadcast failed for client', id, e);
            this.cleanupClient(id);
        }
      }
    });
  }

  public stopSession() {
    this.stopHeartbeat();
    if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
    }
    if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = null;
    }
    if (this.server) {
      try { 
        this.server.close(); 
        console.log('[Collab] Server closed');
      } catch (e) {}
      this.server = null;
    }
    if (this.client) {
      try { 
        this.client.destroy(); 
        console.log('[Collab] Client connection destroyed');
      } catch (e) {}
      this.client = null;
    }
    this.clients.forEach((socket) => {
        try { socket.destroy(); } catch(e) {}
    });
    this.clients.clear();
    this.buffers.clear();
    this.clientBuffer = '';
    this.role = 'none';
    this.onConnectionStatusChange?.(false);
  }

  public getRole() { return this.role; }
}

export default CollabManager.getInstance();
