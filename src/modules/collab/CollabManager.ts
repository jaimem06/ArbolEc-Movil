import TcpSocket from 'react-native-tcp-socket';
import { Platform } from 'react-native';

export type CollabRole = 'master' | 'worker' | 'none';

export interface CollabMessage {
  type: 'JOIN' | 'JOIN_ACK' | 'REQUEST_LOCK' | 'LOCK_GRANTED' | 'LOCK_RELEASED' | 'STATE_UPDATE' | 'FINISH_SESSION' | 'HEARTBEAT' | 'ASSIGN_SECTIONS';
  section?: string;
  data?: any;
  senderName?: string;
  senderId?: string;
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
  private onMessageReceived: ((msg: CollabMessage) => void) | null = null;
  private onConnectionStatusChange: ((connected: boolean) => void) | null = null;
  private heartbeatInterval: any = null;

  private constructor() {}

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

  private clientLastSeen: Map<string, number> = new Map();
  private lastMasterSeen: number = 0;

  // --- HEARTBEAT LOGIC ---
  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
        const now = Date.now();
        
        if (this.role === 'master') {
            // Master envía latido y limpia desconectados
            this.sendMessage({ type: 'HEARTBEAT' });
            this.clients.forEach((_, id) => {
                const lastSeen = this.clientLastSeen.get(id) || 0;
                if (now - lastSeen > 25000) { // 25s sin noticias
                    console.log(`[Collab] Client timeout: ${id}`);
                    this.cleanupClient(id);
                }
            });
        } else if (this.role === 'worker' && this.client) {
            // Worker envía latido y verifica Master
            this.sendMessage({ type: 'HEARTBEAT' });
            if (now - this.lastMasterSeen > 25000) {
                console.log('[Collab] Master timeout detected by Worker');
                this.stopSession();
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

            socket.on('error', (err) => {
                console.error(`[Collab] Socket error for ${clientId}:`, err);
                this.cleanupClient(clientId);
            });
            socket.on('close', () => {
                console.log(`[Collab] Socket closed for ${clientId}`);
                this.cleanupClient(clientId);
            });
          });

          this.server.on('error', (err: any) => {
            const errStr = err?.toString() || '';
            if (errStr.includes('EADDRINUSE') && port < basePort + 3) {
                console.log(`[Collab] Port ${port} busy, retrying on ${port + 1} in 500ms...`);
                this.server = null;
                setTimeout(() => tryListen(port + 1), 500);
            } else {
                console.error('[Collab] Server BIND error:', err);
                this.onConnectionStatusChange?.(false);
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
  }

  // --- WORKER LOGIC (Client) ---
  public joinSession(host: string, port: number) {
    this.stopSession();
    this.role = 'worker';
    this.clientBuffer = '';
    
    try {
      this.client = TcpSocket.createConnection({ port, host }, () => {
        console.log('[Collab] Connected to Master');
        this.lastMasterSeen = Date.now();
        this.onConnectionStatusChange?.(true);
        this.sendMessage({ type: 'JOIN', senderName: 'Worker Device' });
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
          console.error('[Collab] Worker Socket error:', error);
      });

      this.client.on('close', () => {
        console.log('[Collab] Connection to Master closed');
        this.onConnectionStatusChange?.(false);
        this.role = 'none';
        this.clientBuffer = '';
        this.stopHeartbeat();
      });
    } catch (err) {
      console.error('[Collab] Failed to join session:', err);
      this.role = 'none';
    }
  }

  // --- COMMON LOGIC ---
  private handleIncomingMessage(msg: CollabMessage, clientId?: string) {
    if (clientId) this.clientLastSeen.set(clientId, Date.now());
    else this.lastMasterSeen = Date.now();

    if (msg.type === 'HEARTBEAT') return;

    if (this.role === 'master' && msg.type === 'STATE_UPDATE') {
      this.broadcast(msg, clientId);
    }
    this.onMessageReceived?.(msg);
  }

  public sendMessage(msg: CollabMessage) {
    const data = JSON.stringify(msg) + DELIMITER;
    if (this.role === 'worker' && this.client) {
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
