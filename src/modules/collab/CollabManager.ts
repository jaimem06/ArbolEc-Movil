import TcpSocket from 'react-native-tcp-socket';
import { AppState, AppStateStatus } from 'react-native';
import { SpecializedRole } from './collabConstants';

export type CollabRole = 'master' | 'worker' | 'none';

export interface CollabMessage {
  type:
    | 'JOIN'              // W → M: request to join
    | 'JOIN_ACK'          // M → W (solo al que se une): estado inicial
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
  /** Árbol (ronda) al que pertenece un STATE_UPDATE: el receptor descarta los de un árbol ya guardado. */
  roundId?: string;
}

const DELIMITER = '###EOM###';

/**
 * Mensajes de un par que el maestro reenvía al resto. Antes solo se reenviaban STATE_UPDATE y
 * OBS_SYNC: en modo pipeline el fitosanitario nunca veía la sección terminada del dasométrico.
 */
const RELAYED_TYPES = new Set<CollabMessage['type']>([
  'STATE_UPDATE', 'OBS_SYNC', 'QUEUE_PUSH', 'QUEUE_UPDATE',
  'QUEUE_SECTION_DONE', 'QUEUE_EDIT_START', 'QUEUE_EDIT_END',
]);

/** Búfer máximo por conexión (caracteres) sin encontrar fin de mensaje: protege la memoria. */
const DEFAULT_MAX_BUFFER_CHARS = 64 * 1024 * 1024;

const HEARTBEAT_MS = 10000;
const PEER_TIMEOUT_MS = 25000;
/** Si el intervalo tardó más que esto, la app estuvo suspendida (Doze, cámara): no hay timeout real. */
const SUSPENSION_GAP_MS = 15000;

const DEBUG = typeof __DEV__ !== 'undefined' && __DEV__;
const debug = (...args: unknown[]) => { if (DEBUG) console.log('[Collab]', ...args); };

const isHarmlessSocketError = (err: unknown): boolean => {
  const text = String((err as any)?.message || err || '').toLowerCase();
  return text.includes('broken pipe') || text.includes('epipe') || text.includes('econnreset') || text.includes('connection reset');
};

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
  /** Datos extra del JOIN/RECONNECT; se piden en cada conexión porque cambian durante la sesión. */
  private joinDataProvider: (() => Record<string, unknown>) | null = null;
  private heartbeatInterval: any = null;

  // Reconnect logic
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 50; // Alto a propósito: Doze y la cámara cortan la conexión a menudo
  private reconnectTimer: any = null;
  private retryTimer: any = null;
  private lastHost: string = '';
  private lastPort: number = 0;
  private lastSenderName: string = 'Worker';
  private lastDeviceId: string = '';
  private appStateSubscription: any = null;
  private maxBufferChars = DEFAULT_MAX_BUFFER_CHARS;

  private constructor() {
    this.appStateSubscription = AppState.addEventListener('change', this.handleAppStateChange);
  }

  private handleAppStateChange = (nextAppState: AppStateStatus) => {
    if (nextAppState === 'active') {
      const now = Date.now();
      this.lastMasterSeen = now;
      this.lastTickTime = now;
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

  public setJoinDataProvider(provider: (() => Record<string, unknown>) | null) {
    this.joinDataProvider = provider;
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
        if (deltaTick > SUSPENSION_GAP_MS) {
            debug(`app suspension detected (delta=${deltaTick}ms), skipping timeout check`);
            this.lastMasterSeen = now;
            this.clientLastSeen.forEach((_, id) => this.clientLastSeen.set(id, now));
            return;
        }

        if (this.role === 'master') {
            this.sendMessage({ type: 'HEARTBEAT' });
            Array.from(this.clients.keys()).forEach((id) => {
                const lastSeen = this.clientLastSeen.get(id) || 0;
                if (now - lastSeen > PEER_TIMEOUT_MS) {
                    debug(`client timeout: ${id}`);
                    this.cleanupClient(id, true);
                }
            });
        } else if (this.role === 'worker' && this.client) {
            this.sendMessage({ type: 'HEARTBEAT' });
            if (now - this.lastMasterSeen > PEER_TIMEOUT_MS) {
                debug('master timeout detected by worker, reconnecting');
                this.dropWorkerConnection();
                this.scheduleReconnect();
            }
        }
    }, HEARTBEAT_MS);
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
        debug('master session already active on', host);
        return;
    }

    this.stopSession();
    this.role = 'master';
    this.activePort = basePort;

    const tryListen = (port: number) => {
        // Abort if role changed or session stopped during retry delay
        if (this.role !== 'master') return;

        try {
          this.server = TcpSocket.createServer((socket: any) => {
            const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
            debug('client connected:', clientId);
            this.clients.set(clientId, socket);
            this.buffers.set(clientId, '');
            this.clientLastSeen.set(clientId, Date.now());

            socket.on('data', (data: any) => {
              if (this.clients.get(clientId) !== socket) return;
              this.clientLastSeen.set(clientId, Date.now());
              const buffer = (this.buffers.get(clientId) || '') + data.toString();
              const messages = buffer.split(DELIMITER);
              const rest = messages.pop() || '';
              if (rest.length > this.maxBufferChars) {
                  console.warn(`[Collab] buffer overflow from ${clientId}, dropping connection`);
                  this.cleanupClient(clientId, true);
                  return;
              }
              this.buffers.set(clientId, rest);

              messages.forEach(rawMsg => {
                  if (!rawMsg.trim()) return;
                  try {
                      const message = JSON.parse(rawMsg);
                      this.handleIncomingMessage(message, clientId);
                  } catch (e) {
                      console.warn('[Collab] Error parsing master chunk:', e);
                  }
              });
            });

            socket.on('error', (err: any) => {
                if (!isHarmlessSocketError(err)) console.warn(`[Collab] Socket error for ${clientId}:`, err);
                if (this.clients.get(clientId) === socket) this.cleanupClient(clientId);
            });
            socket.on('close', () => {
                debug(`socket closed for ${clientId}`);
                if (this.clients.get(clientId) === socket) this.cleanupClient(clientId);
            });
          });

          this.server.on('error', (err: any) => {
            const errStr = (err?.message || err?.toString() || '').toUpperCase();
            if (errStr.includes('EADDRINUSE') && port < basePort + 10) {
                debug(`port ${port} busy, retrying on ${port + 1}`);
                try { this.server?.close(); } catch (e) {}
                this.server = null;
                if (this.retryTimer) clearTimeout(this.retryTimer);
                this.retryTimer = setTimeout(() => tryListen(port + 1), 500);
            } else {
                console.error('[Collab] Server BIND error:', err);
                this.onConnectionStatusChange?.(false);
                try { this.server?.close(); } catch (e) {}
                this.server = null;
                this.role = 'none';
            }
          });

          this.server.listen({ port, host, reuseAddress: true }, () => {
            this.activePort = port;
            debug(`master listening on ${host}:${port}`);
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

  /** Clientes conectados al maestro (ids de socket). */
  public getClientIds(): string[] { return Array.from(this.clients.keys()); }

  private cleanupClient(clientId: string, destroySocket = false) {
    const socket = this.clients.get(clientId);
    this.clients.delete(clientId);
    this.buffers.delete(clientId);
    this.clientLastSeen.delete(clientId);
    // Un timeout sin cerrar el socket lo dejaba vivo y huérfano.
    if (destroySocket && socket) {
      try { socket.destroy(); } catch (e) {}
    }
    const senderId = this.clientToSenderId.get(clientId);
    if (senderId) {
        this.clientToSenderId.delete(clientId);
        this.onMessageReceived?.({ type: 'PEER_DISCONNECTED', senderId });
    }
  }

  // --- WORKER LOGIC (Client) ---
  public joinSession(host: string, port: number, isReconnect = false, senderName = 'Worker', deviceId?: string) {
    if (!isReconnect) {
        this.stopSession();
        this.reconnectAttempts = 0;
        this.lastSenderName = senderName;
        this.lastDeviceId = deviceId || '';
    }

    // Una reconexión nunca debe dejar dos sockets: el viejo podía cerrarse después y anular al nuevo.
    this.dropWorkerConnection();
    this.role = 'worker';
    this.lastHost = host;
    this.lastPort = port;
    this.clientBuffer = '';

    try {
      const socket = TcpSocket.createConnection({ port, host }, () => {
        if (this.client !== socket) return;
        debug('connected to master');
        this.lastMasterSeen = Date.now();
        this.reconnectAttempts = 0; // reset on success
        this.onConnectionStatusChange?.(true);
        let extra: Record<string, unknown> = {};
        try {
          extra = this.joinDataProvider?.() || {};
        } catch (e) {
          console.warn('[Collab] join data provider failed', e);
        }
        this.sendMessage({
          type: isReconnect ? 'RECONNECT' : 'JOIN',
          senderName: this.lastSenderName,
          data: { ...extra, deviceId: this.lastDeviceId || undefined, protocolVersion: 2 },
        });
        this.startHeartbeat();
      });
      this.client = socket;

      socket.on('data', (data: any) => {
        if (this.client !== socket) return;
        this.lastMasterSeen = Date.now();
        this.clientBuffer += data.toString();
        const messages = this.clientBuffer.split(DELIMITER);
        this.clientBuffer = messages.pop() || '';
        if (this.clientBuffer.length > this.maxBufferChars) {
            console.warn('[Collab] buffer overflow from master, reconnecting');
            this.dropWorkerConnection();
            this.scheduleReconnect();
            return;
        }

        messages.forEach(rawMsg => {
            if (!rawMsg.trim()) return;
            try {
                const message = JSON.parse(rawMsg);
                this.handleIncomingMessage(message);
            } catch (e) {
                console.warn('[Collab] Error parsing worker chunk:', e);
            }
        });
      });

      socket.on('error', (error: any) => {
          if (!isHarmlessSocketError(error)) console.warn('[Collab] Worker Socket error:', error);
      });

      socket.on('close', () => {
        if (this.client !== socket) return;
        debug('connection to master closed');
        this.client = null;
        this.stopHeartbeat();
        this.onConnectionStatusChange?.(false);
        this.scheduleReconnect();
      });
    } catch (err) {
      console.warn('[Collab] Failed to join session:', err);
      this.client = null;
      this.scheduleReconnect();
    }
  }

  /** Nombre con el que el trabajador se presenta (cambia si el maestro le asigna uno único). */
  public setSenderName(name: string) {
    if (name) this.lastSenderName = name;
  }

  private dropWorkerConnection() {
    const socket = this.client;
    this.client = null;
    this.stopHeartbeat();
    if (socket) {
      try { socket.destroy(); } catch (e) {}
    }
  }

  private scheduleReconnect() {
    if (this.role !== 'worker') return;

    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        debug('max reconnect attempts reached');
        this.onConnectionStatusChange?.(false);
        this.role = 'none';
        return;
    }

    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 8000);
    this.reconnectAttempts++;

    debug(`reconnect attempt ${this.reconnectAttempts} in ${delay}ms`);

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        if (this.role === 'worker' && !this.client) {
            this.joinSession(this.lastHost, this.lastPort, true);
        }
    }, delay);
  }

  // --- COMMON LOGIC ---
  private handleIncomingMessage(msg: CollabMessage, clientId?: string) {
    if (!msg || typeof msg.type !== 'string') return;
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
    debug(`received ${msg.type} from ${msg.senderName || clientId || 'master'}`);

    // Si el Master cerró la sesión intencionalmente, el Worker debe detener
    // su gestor TCP para no entrar en un bucle infinito de reconexión.
    if (msg.type === 'FINISH_SESSION' && this.role === 'worker') {
        this.stopSession();
    }

    if (this.role === 'master' && clientId && RELAYED_TYPES.has(msg.type)) {
      this.broadcast(msg, clientId);
    }
    this.onMessageReceived?.(msg);
  }

  public sendMessage(msg: CollabMessage) {
    if (msg.type !== 'HEARTBEAT') debug(`sending ${msg.type} as ${this.role}`);
    if (this.role === 'worker' && this.client) {
      const data = JSON.stringify(msg) + DELIMITER;
      try {
        this.client.write(data);
      } catch (e) {
        console.warn('[Collab] Failed to send message (Worker):', e);
      }
    } else if (this.role === 'master') {
      this.broadcast(msg);
    }
  }

  /** Envía solo a un cliente (p. ej. el JOIN_ACK al que se acaba de unir). */
  public sendToClient(clientId: string, msg: CollabMessage): boolean {
    if (this.role !== 'master') return false;
    const socket = this.clients.get(clientId);
    if (!socket) return false;
    try {
      socket.write(JSON.stringify(msg) + DELIMITER);
      return true;
    } catch (e) {
      console.warn('[Collab] Direct send failed for client', clientId, e);
      this.cleanupClient(clientId, true);
      return false;
    }
  }

  private broadcast(msg: CollabMessage, excludeClientId?: string) {
    const data = JSON.stringify(msg) + DELIMITER;
    Array.from(this.clients.entries()).forEach(([id, socket]) => {
      if (id !== excludeClientId) {
        try {
            socket.write(data);
        } catch (e) {
            console.warn('[Collab] Broadcast failed for client', id, e);
            this.cleanupClient(id, true);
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
      try { this.server.close(); } catch (e) {}
      this.server = null;
    }
    // Rol a 'none' ANTES de cerrar: los eventos 'close' que disparan los destroy no deben
    // programar reconexiones ni avisar desconexiones de pares.
    this.role = 'none';
    const client = this.client;
    this.client = null;
    if (client) {
      try { client.destroy(); } catch (e) {}
    }
    const sockets = Array.from(this.clients.values());
    this.clients.clear();
    this.buffers.clear();
    this.clientLastSeen.clear();
    this.clientToSenderId.clear();
    sockets.forEach((socket) => {
        try { socket.destroy(); } catch(e) {}
    });
    this.clientBuffer = '';
    this.onConnectionStatusChange?.(false);
  }

  /**
   * Cierre del líder: envía el último mensaje y cierra las conexiones de forma ordenada (`end()`
   * vacía lo pendiente antes de cerrar). Con `destroy()` inmediato el FINISH_SESSION podía no llegar.
   */
  public endSession(finalMessage?: CollabMessage) {
    if (this.role !== 'master') {
      this.stopSession();
      return;
    }
    if (finalMessage) this.broadcast(finalMessage);
    this.stopHeartbeat();
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.role = 'none';
    const sockets = Array.from(this.clients.values());
    this.clients.clear();
    this.buffers.clear();
    this.clientLastSeen.clear();
    this.clientToSenderId.clear();
    sockets.forEach((socket) => {
      try {
        if (typeof socket.end === 'function') socket.end();
        else socket.destroy();
      } catch (e) {
        try { socket.destroy(); } catch (_) {}
      }
    });
    if (this.server) {
      try { this.server.close(); } catch (e) {}
      this.server = null;
    }
    this.onConnectionStatusChange?.(false);
  }

  public getRole() { return this.role; }
}

export default CollabManager.getInstance();
