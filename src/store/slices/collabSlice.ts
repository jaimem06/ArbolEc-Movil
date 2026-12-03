import { create } from 'zustand';
import { SpecializedRole, AssignedRole, ROLE_STEP_MAP } from '@modules/collab/collabConstants';
import { TreeQueueItem } from '@modules/collab/treeQueue';
import {
  ObservationEntry,
  deepMergeForm,
  generateCollabId,
  mergeObservationLists,
  mergeSections,
  stageFromSections,
} from '@modules/collab/collabUtils';
import { RegisterTreeForm } from '../../modules/drawer/presentation/screens/RegisterTree/types';

export type { ObservationEntry } from '@modules/collab/collabUtils';

export type CollabRole = 'master' | 'worker' | 'none';

export interface CollabPeer {
  id: string;           // clientId of socket (ip:port) or internal ID
  name: string;         // Nombre único dentro de la sesión
  role: CollabRole;     // master | worker
  specializedRole: SpecializedRole;
  isConnected: boolean;
  lastSeen: number;
  deviceId?: string;    // Identidad estable del dispositivo (protocolo v2)
}

export type RoleLock = { lockedBy: string; role: SpecializedRole };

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

  // Locks per step — key: "step-0", "step-1", etc.
  roleLocks: Record<string, RoleLock>;

  // Concurrent observations (incluye tombstones; la UI usa visibleObservations)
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
  applyRoleLocks: (assignments: Record<string, RoleLock>) => void;

  // Observations CRDT
  addObservation: (entry: ObservationEntry) => void;
  removeObservation: (id: string) => void;
  updateObservation: (id: string, newText: string) => void;
  mergeObservations: (remote: ObservationEntry[]) => void;
  /**
   * Marca como borradas (tombstone) las observaciones de árboles ya guardados y, si se pide, las
   * generales. Sin tombstone, un trabajador que no recibió el guardado las devolvía al reconectar.
   */
  pruneObservations: (queueIds: string[], includeGeneral: boolean) => void;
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
  /** Id que tendrá en la cola el árbol que el georreferencial está llenando (para etiquetar observaciones). */
  draftQueueId: string;

  setPipelineMode: (active: boolean) => void;
  pushToQueue: (item: TreeQueueItem) => void;
  updateQueueItem: (queueId: string, updates: Partial<TreeQueueItem>) => void;
  updateQueueItemForm: (queueId: string, formUpdates: Partial<RegisterTreeForm>) => void;
  setActiveQueueId: (queueId: string | null) => void;
  markSectionComplete: (queueId: string, role: AssignedRole) => void;
  getNextForMyRole: () => TreeQueueItem | null;
  syncQueue: (remoteQueue: TreeQueueItem[]) => void;
  removeQueueItems: (queueIds: string[]) => void;
  incrementTreeCounter: () => number;
  renewDraftQueueId: () => string;
  clearQueue: () => void;

  resetSession: () => void;
}

const isWaitingFor = (item: TreeQueueItem, role: SpecializedRole): boolean => {
  if (item.stage === 'geo_pending' || item.stage === 'completed') return false;
  if (role === 'dasometrico') return !item.completedSections.dasometrico;
  if (role === 'fitosanitario') return !item.completedSections.fitosanitario;
  return false;
};

/** Árboles que esperan la sección de `role`, en orden de llegada. */
export const getPendingForRole = (queue: TreeQueueItem[], role: SpecializedRole): TreeQueueItem[] =>
  queue.filter((item) => isWaitingFor(item, role));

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
  draftQueueId: generateCollabId(),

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

  setPeers: (peers) => set({ peers: Array.isArray(peers) ? peers : [] }),

  applyRoleLocks: (assignments) => {
    // Llegan de la red: solo se aceptan candados `step-N` con dueño.
    const locks: Record<string, RoleLock> = {};
    if (assignments && typeof assignments === 'object' && !Array.isArray(assignments)) {
      Object.entries(assignments).forEach(([key, lock]) => {
        if (/^step-\d+$/.test(key) && typeof lock?.lockedBy === 'string' && lock.lockedBy) locks[key] = lock;
      });
    }
    set({
      roleLocks: locks,
      // Un JOIN_ACK antes de asignar roles trae {}: no debe marcar los roles como asignados.
      rolesAssigned: Object.keys(locks).length > 0,
    });
  },

  addObservation: (entry) => set(state => ({
    observations: [...state.observations, { ...entry, updatedAt: entry.updatedAt ?? entry.timestamp }],
    stateVersion: state.stateVersion + 1
  })),
  removeObservation: (id) => set(state => ({
    observations: state.observations.map(o => o.id === id
      ? { ...o, text: '', deleted: true, updatedAt: Math.max(Date.now(), (o.updatedAt ?? o.timestamp) + 1) }
      : o),
    stateVersion: state.stateVersion + 1
  })),
  updateObservation: (id, newText) => set(state => ({
    observations: state.observations.map(o => o.id === id && !o.deleted
      ? { ...o, text: newText, updatedAt: Math.max(Date.now(), (o.updatedAt ?? o.timestamp) + 1) }
      : o),
    stateVersion: state.stateVersion + 1
  })),
  mergeObservations: (remote) => set(state => {
    const { list, changed } = mergeObservationLists(state.observations, remote);
    return changed ? { observations: list } : state;
  }),
  pruneObservations: (queueIds, includeGeneral) => set(state => {
    const ids = new Set(queueIds);
    const now = Date.now();
    return {
      observations: state.observations.map(o =>
        !o.deleted && (o.queueId ? ids.has(o.queueId) : includeGeneral)
          ? { ...o, text: '', deleted: true, updatedAt: Math.max(now, (o.updatedAt ?? o.timestamp) + 1) }
          : o
      ),
    };
  }),

  clearObservations: () => set({ observations: [] }),

  incrementVersion: () => set((state) => ({ stateVersion: state.stateVersion + 1 })),

  canEditStep: (stepIndex) => {
    const { specializedRole, sessionActive, rolesAssigned } = get();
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

  pushToQueue: (item) => set((state) => {
    const existingIndex = state.treeQueue.findIndex(i => i.queueId === item.queueId);
    if (existingIndex === -1) return { treeQueue: [...state.treeQueue, item] };
    // Reenvío del mismo árbol (p. ej. tras reconexión): se mezcla en vez de duplicar.
    const next = [...state.treeQueue];
    const current = next[existingIndex];
    const completedSections = mergeSections(current.completedSections, item.completedSections);
    next[existingIndex] = {
      ...current,
      form: deepMergeForm(current.form, item.form),
      completedSections,
      stage: stageFromSections(completedSections),
    };
    return { treeQueue: next };
  }),

  updateQueueItem: (queueId, updates) => set((state) => ({
    treeQueue: state.treeQueue.map(item => item.queueId === queueId ? { ...item, ...updates } : item)
  })),

  updateQueueItemForm: (queueId, formUpdates) => set((state) => ({
    treeQueue: state.treeQueue.map(item => item.queueId === queueId
      ? { ...item, form: deepMergeForm(item.form, formUpdates as Record<string, any>) }
      : item)
  })),

  setActiveQueueId: (queueId) => set({ activeQueueId: queueId }),

  markSectionComplete: (queueId, role) => set((state) => ({
    treeQueue: state.treeQueue.map(item => {
      if (item.queueId !== queueId) return item;
      const completedSections = { ...item.completedSections, [role]: true };
      return { ...item, completedSections, stage: stageFromSections(completedSections) };
    })
  })),

  getNextForMyRole: () => {
    const state = get();
    if (!state.pipelineMode || !state.specializedRole) return null;
    if (state.specializedRole === 'georreferencial') return null; // Geo always creates new
    return getPendingForRole(state.treeQueue, state.specializedRole)[0] || null;
  },

  syncQueue: (remoteQueue) => set((state) => {
    if (!Array.isArray(remoteQueue) || remoteQueue.length === 0) return state;

    const newQueue = [...state.treeQueue];
    remoteQueue.forEach(remoteItem => {
      if (!remoteItem?.queueId) return;
      const localIdx = newQueue.findIndex(i => i.queueId === remoteItem.queueId);
      if (localIdx === -1) {
        newQueue.push(remoteItem);
        return;
      }
      const localItem = newQueue[localIdx];
      const completedSections = mergeSections(localItem.completedSections, remoteItem.completedSections);
      newQueue[localIdx] = {
        ...localItem,
        ...remoteItem,
        form: deepMergeForm(localItem.form, remoteItem.form || {}),
        completedSections,
        stage: stageFromSections(completedSections),
        activeEditors: Array.from(new Set([...(localItem.activeEditors || []), ...(remoteItem.activeEditors || [])])),
      };
    });

    return { treeQueue: newQueue };
  }),

  removeQueueItems: (queueIds) => set((state) => {
    const ids = new Set(queueIds);
    return {
      treeQueue: state.treeQueue.filter(item => !ids.has(item.queueId)),
      activeQueueId: state.activeQueueId && ids.has(state.activeQueueId) ? null : state.activeQueueId,
    };
  }),

  incrementTreeCounter: () => {
    const next = get().treeCounter + 1;
    set({ treeCounter: next });
    return next;
  },

  renewDraftQueueId: () => {
    const next = generateCollabId();
    set({ draftQueueId: next });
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
    draftQueueId: generateCollabId(),
  }),
}));
