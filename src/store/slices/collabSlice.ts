import { create } from 'zustand';
import { CollabRole } from 'modules/collab/CollabManager';

interface CollabState {
  role: CollabRole;
  isConnected: boolean;
  clients: string[]; // List of worker names/IPs
  locks: Record<string, string>; // sectionName -> userId/name
  sessionId: string | null;
  myName: string;

  // Actions
  setRole: (role: CollabRole) => void;
  setMyName: (name: string) => void;
  setConnected: (connected: boolean) => void;
  addClient: (client: string) => void;
  removeClient: (client: string) => void;
  setLock: (section: string, owner: string) => void;
  releaseLock: (section: string) => void;
  resetSession: () => void;
}

export const useCollabStore = create<CollabState>((set) => ({
  role: 'none',
  isConnected: false,
  clients: [],
  locks: {},
  sessionId: null,
  myName: '',

  setRole: (role) => set({ role }),
  setMyName: (name) => set({ myName: name }),
  setConnected: (isConnected) => set({ isConnected }),
  addClient: (client) => set((state) => ({ 
    clients: state.clients.includes(client) ? state.clients : [...state.clients, client] 
  })),
  removeClient: (client) => set((state) => ({ 
    clients: state.clients.filter(c => c !== client) 
  })),
  setLock: (section, owner) => set((state) => ({
    locks: { ...state.locks, [section]: owner }
  })),
  releaseLock: (section) => set((state) => ({
    locks: { ...state.locks, [section]: '' }
  })),
  resetSession: () => set({
    role: 'none',
    isConnected: false,
    clients: [],
    locks: {},
    sessionId: null,
    myName: ''
  }),
}));
