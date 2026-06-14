import { create } from 'zustand';
import { SpecializedRole, ROLE_STEP_MAP } from '@modules/collab/collabConstants';
import { TreeQueueItem } from '@modules/collab/treeQueue';
import { RegisterTreeForm } from '../../modules/drawer/presentation/screens/RegisterTree/types';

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
  removePeerCompletely: (id: string) => void;
  updatePeerRole: (id: string, specializedRole: SpecializedRole) => void;
  setPeers: (peers: CollabPeer[]) => void;
  
  // Role locks
  applyRoleLocks: (assignments: Record<string, { lockedBy: string; role: SpecializedRole }>) => void;
  
  // Observations CRDT
  addObservation: (entry: ObservationEntry) => void;
  removeObservation: (id: string) => void;
  updateObservation: (id: string, newText: string) => void;
  mergeObservations: (remote: ObservationEntry[]) => void;
  clearObservations: () => void;
  
  // Helpers
  canEditStep: (stepIndex: number) => boolean;
  getStepLockInfo: (stepIndex: number) => { locked: boolean; lockedBy: string; role: SpecializedRole | null } | null;
  incrementVersion: () => void;
  
  // --- PIPELINE QUEUE ---
  treeQueue: TreeQueueItem[];
  activeQueueId: string | null;
  pipelineMode: boolean;
  treeCounter: number;

  setPipelineMode: (active: boolean) => void;
  pushToQueue: (item: TreeQueueItem) => void;
  updateQueueItem: (queueId: string, updates: Partial<TreeQueueItem>) => void;
  updateQueueItemForm: (queueId: string, formUpdates: Partial<RegisterTreeForm>) => void;
  setActiveQueueId: (queueId: string | null) => void;
  markSectionComplete: (queueId: string, role: NonNullable<SpecializedRole>) => void;
  getNextForMyRole: () => TreeQueueItem | null;
  syncQueue: (remoteQueue: TreeQueueItem[]) => void;
  incrementTreeCounter: () => number;
  clearQueue: () => void;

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
  
  treeQueue: [],
  activeQueueId: null,
  pipelineMode: false,
  treeCounter: 1,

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
  
  removePeerCompletely: (id) => set((state) => {
    const peerToRemove = state.peers.find(p => p.id === id);
    const newLocks = { ...state.roleLocks };
    if (peerToRemove) {
      Object.keys(newLocks).forEach(key => {
        if (newLocks[key].lockedBy === peerToRemove.name) {
          delete newLocks[key];
        }
      });
    }
    return {
      peers: state.peers.filter(p => p.id !== id),
      roleLocks: newLocks
    };
  }),
  
  updatePeerRole: (id, role) => set((state) => ({
    peers: state.peers.map(p => p.id === id ? { ...p, specializedRole: role } : p)
  })),
  
  setPeers: (peers) => set({ peers }),
  
  applyRoleLocks: (assignments) => set({ roleLocks: assignments, rolesAssigned: true }),
  
  addObservation: (entry) => set(state => ({
    observations: [...state.observations, entry],
    stateVersion: state.stateVersion + 1
  })),
  removeObservation: (id) => set(state => ({
    observations: state.observations.filter(o => o.id !== id),
    stateVersion: state.stateVersion + 1
  })),
  updateObservation: (id, newText) => set(state => ({
    observations: state.observations.map(o => o.id === id ? { ...o, text: newText, timestamp: Date.now() } : o),
    stateVersion: state.stateVersion + 1
  })),
  mergeObservations: (remote) => set(state => {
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
  
  setPipelineMode: (active) => set({ pipelineMode: active }),
  
  pushToQueue: (item) => set((state) => ({ treeQueue: [...state.treeQueue, item] })),
  
  updateQueueItem: (queueId, updates) => set((state) => ({
    treeQueue: state.treeQueue.map(item => item.queueId === queueId ? { ...item, ...updates } : item)
  })),

  updateQueueItemForm: (queueId, formUpdates) => set((state) => ({
    treeQueue: state.treeQueue.map(item => item.queueId === queueId ? { ...item, form: { ...item.form, ...formUpdates } } : item)
  })),

  setActiveQueueId: (queueId) => set({ activeQueueId: queueId }),

  markSectionComplete: (queueId, role) => set((state) => {
    return {
      treeQueue: state.treeQueue.map(item => {
        if (item.queueId !== queueId) return item;
        const newCompleted = { ...item.completedSections, [role]: true };
        
        let newStage = item.stage;
        if (newCompleted.dasometrico && newCompleted.fitosanitario) {
            newStage = 'completed';
        } else if (newCompleted.dasometrico || newCompleted.fitosanitario) {
            newStage = 'in_progress';
        }

        return {
          ...item,
          completedSections: newCompleted,
          stage: newStage,
        };
      })
    };
  }),

  getNextForMyRole: () => {
    const state = get();
    if (!state.pipelineMode || !state.specializedRole) return null;
    
    if (state.specializedRole === 'georreferencial') return null; // Geo always creates new

    return state.treeQueue.find(item => {
      if (item.stage === 'geo_pending') return false; // Not ready yet
      if (item.stage === 'completed') return false; // Done
      
      if (state.specializedRole === 'dasometrico') {
        return !item.completedSections.dasometrico;
      }
      if (state.specializedRole === 'fitosanitario') {
        return !item.completedSections.fitosanitario;
      }
      return false;
    }) || null;
  },

  syncQueue: (remoteQueue) => set((state) => {
    if (!remoteQueue || remoteQueue.length === 0) return state;
    
    const newQueue = [...state.treeQueue];
    
    remoteQueue.forEach(remoteItem => {
      const localIdx = newQueue.findIndex(i => i.queueId === remoteItem.queueId);
      if (localIdx === -1) {
        newQueue.push(remoteItem);
      } else {
        const localItem = newQueue[localIdx];
        
        // Deep merge of the form fields is complex, but for syncQueue we trust the remote data if we don't have it,
        // or we take a simple approach for now. Real partial merges happen in QUEUE_UPDATE.
        // For queue metadata:
        const mergedCompleted = {
            georreferencial: localItem.completedSections.georreferencial || remoteItem.completedSections.georreferencial,
            dasometrico: localItem.completedSections.dasometrico || remoteItem.completedSections.dasometrico,
            fitosanitario: localItem.completedSections.fitosanitario || remoteItem.completedSections.fitosanitario,
        };
        
        let newStage = localItem.stage;
        if (mergedCompleted.dasometrico && mergedCompleted.fitosanitario) newStage = 'completed';
        else if (mergedCompleted.dasometrico || mergedCompleted.fitosanitario) newStage = 'in_progress';
        else if (mergedCompleted.georreferencial) newStage = 'queued';

        newQueue[localIdx] = {
            ...localItem,
            ...remoteItem,
            form: { ...localItem.form, ...remoteItem.form }, // rudimentary merge, proper merge is in QUEUE_UPDATE
            completedSections: mergedCompleted,
            stage: newStage,
            activeEditors: Array.from(new Set([...(localItem.activeEditors||[]), ...(remoteItem.activeEditors||[])]))
        };
      }
    });
    
    return { treeQueue: newQueue };
  }),

  incrementTreeCounter: () => {
    const next = get().treeCounter + 1;
    set({ treeCounter: next });
    return next;
  },

  clearQueue: () => set({ treeQueue: [], activeQueueId: null, treeCounter: 1 }),

  resetSession: () => set({
    networkRole: 'none',
    specializedRole: null,
    isConnected: false,
    sessionActive: false,
    rolesAssigned: false,
    peers: [],
    roleLocks: {},
    stateVersion: 0,
    treeQueue: [],
    activeQueueId: null,
    pipelineMode: false,
    treeCounter: 1,
  }),
}));
