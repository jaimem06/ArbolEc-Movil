import TcpSocket from 'react-native-tcp-socket';
import { RegisterTreeForm } from '../drawer/presentation/screens/RegisterTree/types';

export type CollabRole = 'master' | 'worker' | 'none';

export interface CollabMessage {
  type: 'JOIN' | 'JOIN_ACK' | 'REQUEST_LOCK' | 'LOCK_GRANTED' | 'LOCK_RELEASED' | 'STATE_UPDATE' | 'FINISH_SESSION' | 'HEARTBEAT';
  section?: string;
  data?: any;
  senderName?: string;
  senderId?: string;
}

class CollabManager {
  private static instance: CollabManager;
  private server: any = null;
  private client: any = null;
  private role: CollabRole = 'none';
  private clients: Map<string, any> = new Map();
  private onMessageReceived: ((msg: CollabMessage) => void) | null = null;
  private onConnectionStatusChange: ((connected: boolean) => void) | null = null;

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

  // --- MASTER LOGIC (Server) ---
  public startMasterSession(port: number = 8888) {
    this.role = 'master';
    this.server = TcpSocket.createServer((socket) => {
      const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
      console.log('[Collab] Client connected:', clientId);
      this.clients.set(clientId, socket);

      socket.on('data', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleIncomingMessage(message, clientId);
        } catch (e) {
          console.error('[Collab] Error parsing master data:', e);
        }
      });

      socket.on('error', (error) => {
        console.error('[Collab] Socket error:', error);
        this.clients.delete(clientId);
      });

      socket.on('close', () => {
        console.log('[Collab] Client disconnected:', clientId);
        this.clients.delete(clientId);
      });
    }).listen({ port, host: '0.0.0.0' });

    console.log('[Collab] Server started on port', port);
    this.onConnectionStatusChange?.(true);
  }

  // --- WORKER LOGIC (Client) ---
  public joinSession(host: string, port: number) {
    this.role = 'worker';
    this.client = TcpSocket.createConnection({ port, host }, () => {
      console.log('[Collab] Connected to Master');
      this.onConnectionStatusChange?.(true);
      this.sendMessage({ type: 'JOIN', senderName: 'Worker Device' });
    });

    this.client.on('data', (data: any) => {
      try {
        const message = JSON.parse(data.toString());
        this.handleIncomingMessage(message);
      } catch (e) {
        console.error('[Collab] Error parsing worker data:', e);
      }
    });

    this.client.on('close', () => {
      this.onConnectionStatusChange?.(false);
      this.role = 'none';
    });
  }

  // --- COMMON LOGIC ---
  private handleIncomingMessage(msg: CollabMessage, clientId?: string) {
    if (this.role === 'master' && msg.type === 'STATE_UPDATE') {
      // Broadcast state update to all other workers
      this.broadcast(msg, clientId);
    }
    this.onMessageReceived?.(msg);
  }

  public sendMessage(msg: CollabMessage) {
    const data = JSON.stringify(msg) + '\n';
    if (this.role === 'worker' && this.client) {
      this.client.write(data);
    } else if (this.role === 'master') {
      // Master sending to all workers
      this.broadcast(msg);
    }
  }

  private broadcast(msg: CollabMessage, excludeClientId?: string) {
    const data = JSON.stringify(msg) + '\n';
    this.clients.forEach((socket, id) => {
      if (id !== excludeClientId) {
        socket.write(data);
      }
    });
  }

  public stopSession() {
    if (this.server) {
      this.server.close();
      this.server = null;
    }
    if (this.client) {
      this.client.destroy();
      this.client = null;
    }
    this.clients.clear();
    this.role = 'none';
    this.onConnectionStatusChange?.(false);
  }

  public getRole() { return this.role; }
}

export default CollabManager.getInstance();
