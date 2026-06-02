import { create } from 'zustand';
import { SpecializedRole, ROLE_STEP_MAP } from '@modules/collab/collabConstants';

export type CollabRole = 'master' | 'worker' | 'none';

export interface CollabPeer {
  id: string;           // clientId of socket (ip:port) or internal ID
  name: string;         // Real user name
  role: CollabRole;     // master | worker
  specializedRole: SpecializedRole;
  isConnected: boolean;
  lastSeen: number;
}

export interface ObservationEntry {
  id: string;           // UUID unique
  author: string;       // Peer name
  authorRole: SpecializedRole;
  text: string;
  timestamp: number;    // Date.now() for CRDT merge
}

interface CollabState {
  // Identity
  networkRole: CollabRole;         // master | worker | none
  specializedRole: SpecializedRole;
  myId: string;
  myName: string;
  
  // Session
  isConnected: boolean;
  sessionActive: boolean;
  rolesAssigned: boolean;          // Flag: roles were assigned
  
  // Peers
  peers: CollabPeer[];
  
  // Locks per step
  roleLocks: Record<string, {      // key: "step-0", "step-1", etc.
    lockedBy: string;              // Peer name
    role: SpecializedRole;
  }>;
  
  // Concurrent observations
  observations: ObservationEntry[];
  
  // State version for conflict resolution
  stateVersion: number;
  
  // Actions
  setNetworkRole: (role: CollabRole) => void;
  setSpecializedRole: (role: SpecializedRole) => void;
  setMyName: (name: string) => void;
  setMyId: (id: string) => void;
  setConnected: (connected: boolean) => void;
  setSessionActive: (active: boolean) => void;
  setRolesAssigned: (assigned: boolean) => void;
  
  // Peer management
  addPeer: (peer: CollabPeer) => void;
  removePeer: (id: string) => void;
  updatePeerRole: (id: string, specializedRole: SpecializedRole) => void;
  setPeers: (peers: CollabPeer[]) => void;
  
  // Role locks
  applyRoleLocks: (assignments: Record<string, { lockedBy: string; role: SpecializedRole }>) => void;
  
  // Observations CRDT
  addObservation: (entry: ObservationEntry) => void;
  mergeObservations: (remote: ObservationEntry[]) => void;
  clearObservations: () => void;
  
  // Helpers
  canEditStep: (stepIndex: number) => boolean;
  getStepLockInfo: (stepIndex: number) => { locked: boolean; lockedBy: string; role: SpecializedRole | null } | null;
  incrementVersion: () => void;
  
  resetSession: () => void;
}

export const useCollabStore = create<CollabState>((set, get) => ({
  networkRole: 'none',
  specializedRole: null,
  myId: '',
  myName: '',
  isConnected: false,
  sessionActive: false,
  rolesAssigned: false,
  peers: [],
  roleLocks: {},
  observations: [],
  stateVersion: 0,

  setNetworkRole: (role) => set({ networkRole: role }),
  setSpecializedRole: (role) => set({ specializedRole: role }),
  setMyName: (name) => set({ myName: name }),
  setMyId: (id) => set({ myId: id }),
  setConnected: (isConnected) => set({ isConnected }),
  setSessionActive: (active) => set({ sessionActive: active }),
  setRolesAssigned: (assigned) => set({ rolesAssigned: assigned }),
  
  addPeer: (peer) => set((state) => {
    const existing = state.peers.find(p => p.id === peer.id);
    if (existing) {
      return { peers: state.peers.map(p => p.id === peer.id ? { ...p, ...peer, isConnected: true } : p) };
    }
    return { peers: [...state.peers, peer] };
  }),
  
  removePeer: (id) => set((state) => ({
    peers: state.peers.map(p => p.id === id ? { ...p, isConnected: false } : p)
  })),
  
  updatePeerRole: (id, role) => set((state) => ({
    peers: state.peers.map(p => p.id === id ? { ...p, specializedRole: role } : p)
  })),
  
  setPeers: (peers) => set({ peers }),
  
  applyRoleLocks: (assignments) => set({ roleLocks: assignments, rolesAssigned: true }),
  
  addObservation: (entry) => set((state) => ({
    observations: [...state.observations, entry].sort((a, b) => a.timestamp - b.timestamp)
  })),
  
  mergeObservations: (remote) => set((state) => {
    const existingIds = new Set(state.observations.map(o => o.id));
    const newObs = remote.filter(o => !existingIds.has(o.id));
    if (newObs.length === 0) return state; // No new observations
    
    return {
      observations: [...state.observations, ...newObs].sort((a, b) => a.timestamp - b.timestamp),
    };
  }),

  clearObservations: () => set({ observations: [] }),
  
  incrementVersion: () => set((state) => ({ stateVersion: state.stateVersion + 1 })),
  
  canEditStep: (stepIndex) => {
    const { networkRole, specializedRole, sessionActive, rolesAssigned } = get();
    // If not in a session, or session is just started without roles, everyone can edit
    if (!sessionActive || !rolesAssigned) return true;
    // Step 5 is review, read-only
    if (stepIndex === 5) return false;
    // Otherwise, check if my specialized role grants me access to this step
    if (!specializedRole) return false;
    const allowedSteps = ROLE_STEP_MAP[specializedRole];
    return allowedSteps?.includes(stepIndex) ?? false;
  },
  
  getStepLockInfo: (stepIndex) => {
    const { sessionActive, rolesAssigned, roleLocks } = get();
    if (!sessionActive || !rolesAssigned) return null;
    
    const lock = roleLocks[`step-${stepIndex}`];
    if (!lock) return null;
    
    return {
      locked: true,
      lockedBy: lock.lockedBy,
      role: lock.role,
    };
  },
  
  resetSession: () => set({
    networkRole: 'none',
    specializedRole: null,
    isConnected: false,
    sessionActive: false,
    rolesAssigned: false,
    peers: [],
    roleLocks: {},
    // Keep observations to not lose them immediately if disconnected by accident? 
    // Actually better to clear them or maybe let the caller clear them, but usually session end means start fresh.
    stateVersion: 0,
  }),
}));
