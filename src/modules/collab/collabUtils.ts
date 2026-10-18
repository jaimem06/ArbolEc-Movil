import * as Crypto from 'expo-crypto';
import {
  ALL_ROLES,
  AssignedRole,
  SpecializedRole,
  ROLE_DISPLAY_NAMES,
  ROLE_FIELDS,
  ROLE_STEP_MAP,
} from './collabConstants';

export function generateCollabId(): string {
  return Crypto.randomUUID();
}

export function roleDisplayName(role: SpecializedRole): string {
  if (!role) return 'Sin rol';
  return ROLE_DISPLAY_NAMES[role] || role;
}

export function formatUserWithRole(name: string, role: SpecializedRole): string {
  if (!role) return name;
  return `${name} (${roleDisplayName(role)})`;
}

export type RoleLocks = Record<string, { lockedBy: string; role: SpecializedRole }>;

const stepFromLockKey = (key: string): number => parseInt(key.replace('step-', ''), 10);

/** Rol lógico dueño de un paso según ROLE_STEP_MAP (no según quién lo tenga asignado). */
export const roleForStep = (step: number): AssignedRole | null =>
  ALL_ROLES.find((role) => ROLE_STEP_MAP[role].includes(step)) ?? null;

/** Pasos cuyo candado pertenece a `name`. */
export const getOwnedSteps = (locks: RoleLocks, name: string): number[] =>
  Object.keys(locks)
    .filter((key) => name && locks[key]?.lockedBy === name)
    .map(stepFromLockKey)
    .filter((step) => Number.isFinite(step))
    .sort((a, b) => a - b);

/**
 * Roles lógicos que `name` ejerce por sus candados: incluye los heredados de un rol ausente
 * (p. ej. el georreferencial que además cubre las pantallas del dasométrico).
 */
export const getOwnedRoles = (locks: RoleLocks, name: string): AssignedRole[] => {
  const roles = new Set<AssignedRole>();
  getOwnedSteps(locks, name).forEach((step) => {
    const role = roleForStep(step);
    if (role) roles.add(role);
  });
  return ALL_ROLES.filter((role) => roles.has(role));
};

/**
 * Campos que `name` puede enviar o que se le aceptan al recibir. Si no tiene candados (sesión sin
 * roles todavía o par antiguo), se usa el rol declarado como respaldo.
 */
export const getAllowedFields = (locks: RoleLocks, name: string, fallbackRole?: SpecializedRole): string[] => {
  const fields = new Set<string>();
  getOwnedRoles(locks, name).forEach((role) => ROLE_FIELDS[role].forEach((field) => fields.add(field)));
  if (fields.size === 0 && fallbackRole && ROLE_FIELDS[fallbackRole]) {
    ROLE_FIELDS[fallbackRole].forEach((field) => fields.add(field));
  }
  return Array.from(fields);
};

export const getByPath = (source: any, path: string): any =>
  path.split('.').reduce((current, key) => (current == null ? undefined : current[key]), source);

const isPlainObject = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Extrae solo `fields` (rutas con puntos) de `source`, como objeto anidado. Omite los indefinidos. */
export const pickFields = (source: any, fields: string[]): Record<string, any> => {
  const result: Record<string, any> = {};
  fields.forEach((path) => {
    const value = getByPath(source, path);
    if (value === undefined) return;
    const keys = path.split('.');
    let target = result;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!isPlainObject(target[keys[i]])) target[keys[i]] = {};
      target = target[keys[i]];
    }
    target[keys[keys.length - 1]] = value;
  });
  return result;
};

/** Rutas hoja de un delta anidado (`{ fitosanitario: { copa } }` → `['fitosanitario.copa']`). */
export const leafPaths = (delta: Record<string, any>, prefix = ''): string[] =>
  Object.keys(delta).flatMap((key) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return isPlainObject(delta[key]) ? leafPaths(delta[key], path) : [path];
  });

/**
 * Mezcla profunda inmutable: los objetos se combinan clave a clave; arrays y primitivos se reemplazan.
 * Evita que `{ fitosanitario: { copa } }` del dasométrico borre `fitosanitario.raiz` del fitosanitario.
 */
export const deepMergeForm = <T extends Record<string, any>>(base: T, delta: Record<string, any>): T => {
  const result: Record<string, any> = { ...base };
  Object.keys(delta).forEach((key) => {
    const value = delta[key];
    result[key] = isPlainObject(value) && isPlainObject(result[key]) ? deepMergeForm(result[key], value) : value;
  });
  return result as T;
};

// ---- Observaciones (CRDT LWW con tombstones) ---------------------------------------------------

export interface ObservationEntry {
  id: string;
  author: string;
  authorRole: SpecializedRole;
  text: string;
  /** Creación: define el orden de la bitácora. */
  timestamp: number;
  /** Última edición o borrado: gana la versión más reciente al mezclar. */
  updatedAt?: number;
  /** Tombstone: se conserva para que el borrado se propague y no reaparezca. */
  deleted?: boolean;
  /** Árbol de la cola al que pertenece (modo pipeline). null = observación general. */
  queueId?: string | null;
}

const observationVersion = (entry: ObservationEntry): number => entry.updatedAt ?? entry.timestamp ?? 0;

const pickObservation = (local: ObservationEntry, remote: ObservationEntry): ObservationEntry => {
  const localVersion = observationVersion(local);
  const remoteVersion = observationVersion(remote);
  if (remoteVersion > localVersion) return remote;
  if (remoteVersion < localVersion) return local;
  // Empate: el borrado gana, para que todos converjan al mismo estado.
  if (remote.deleted && !local.deleted) return remote;
  return local;
};

const sortObservations = (list: ObservationEntry[]): ObservationEntry[] =>
  list.sort((a, b) => (a.timestamp - b.timestamp) || a.id.localeCompare(b.id));

/** Mezcla dos bitácoras. `changed` indica si el resultado difiere de `local`. */
export const mergeObservationLists = (
  local: ObservationEntry[],
  remote: ObservationEntry[] | null | undefined,
): { list: ObservationEntry[]; changed: boolean } => {
  if (!Array.isArray(remote) || remote.length === 0) return { list: local, changed: false };
  const byId = new Map(local.map((entry) => [entry.id, entry]));
  let changed = false;
  remote.forEach((incoming) => {
    // Llega de otro dispositivo: sin id, texto o fecha válidos rompería el orden y la UI.
    if (!incoming || typeof incoming.id !== 'string' || !incoming.id
      || typeof incoming.text !== 'string' || !Number.isFinite(incoming.timestamp)) return;
    const current = byId.get(incoming.id);
    const winner = current ? pickObservation(current, incoming) : incoming;
    if (winner !== current) {
      byId.set(incoming.id, winner);
      changed = true;
    }
  });
  return changed ? { list: sortObservations(Array.from(byId.values())), changed } : { list: local, changed };
};

export const visibleObservations = (list: ObservationEntry[]): ObservationEntry[] =>
  list.filter((entry) => !entry.deleted);

/** Texto de las observaciones que corresponden a un árbol: las suyas y las generales. */
export const observationsTextFor = (list: ObservationEntry[], queueId: string | null): string =>
  visibleObservations(list)
    .filter((entry) => !entry.queueId || entry.queueId === queueId)
    .map((entry) => entry.text.trim())
    .filter(Boolean)
    .join(', ');

export const appendObservations = (comentario: string | undefined, observationsText: string): string => {
  const base = (comentario || '').trim();
  if (!observationsText) return base;
  return base ? `${base}, ${observationsText}` : observationsText;
};

// ---- Nombres -----------------------------------------------------------------------------------

/**
 * Nombre único dentro de la sesión. Los candados se identifican por nombre: dos teléfonos con la
 * misma cuenta ("Ana" y "Ana") se pisaban las secciones. El segundo pasa a ser "Ana (2)".
 */
export const makeUniqueName = (desired: string | undefined | null, taken: (string | undefined | null)[]): string => {
  const base = (desired || '').trim() || 'Colaborador';
  const used = new Set(taken.filter(Boolean).map((name) => String(name).trim().toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  let index = 2;
  while (used.has(`${base} (${index})`.toLowerCase())) index++;
  return `${base} (${index})`;
};

export const initialsOf = (name: string): string => {
  const parts = (name || '').replace(/\(\d+\)/g, '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
};

// ---- Cola del pipeline ---------------------------------------------------------------------------

export type CompletedSections = { georreferencial: boolean; dasometrico: boolean; fitosanitario: boolean };

export const stageFromSections = (sections: CompletedSections): 'geo_pending' | 'queued' | 'in_progress' | 'completed' => {
  if (sections.dasometrico && sections.fitosanitario) return 'completed';
  if (sections.dasometrico || sections.fitosanitario) return 'in_progress';
  if (sections.georreferencial) return 'queued';
  return 'geo_pending';
};

export const mergeSections = (a: CompletedSections, b: Partial<CompletedSections> | undefined): CompletedSections => ({
  georreferencial: Boolean(a.georreferencial || b?.georreferencial),
  dasometrico: Boolean(a.dasometrico || b?.dasometrico),
  fitosanitario: Boolean(a.fitosanitario || b?.fitosanitario),
});

// ---- Asignación automática (herencia de pantallas de un rol ausente) ------------------------------

export function autoAssignMissingRoles(
  peers: any[],
  masterId: string,
  masterName: string,
  masterBaseRole: SpecializedRole,
  explicitDraftRoles?: Record<string, string | null>
): { roleLocks: Record<string, any>; updatedPeers: any[]; masterNewRole: SpecializedRole } {
  const allMembers = [{ id: masterId, name: masterName }, ...peers];

  let draftRoles: Record<string, string | null> = {
    georreferencial: null,
    dasometrico: null,
    fitosanitario: null,
  };

  if (explicitDraftRoles) {
    draftRoles = { ...draftRoles, ...explicitDraftRoles };
  } else {
    peers.forEach(p => {
      if (p.specializedRole) draftRoles[p.specializedRole] = p.id;
    });
    if (masterBaseRole) {
      draftRoles[masterBaseRole] = masterId;
    }
  }

  const memberSteps: Record<string, { role: SpecializedRole, steps: number[] }> = {};

  Object.entries(draftRoles).forEach(([role, memberId]) => {
    if (!memberId) return;
    const r = role as AssignedRole;
    if (!memberSteps[memberId]) {
      memberSteps[memberId] = { role: r, steps: [] };
    }
    memberSteps[memberId].steps.push(...ROLE_STEP_MAP[r]);
  });

  const allAssignedRoles = Object.keys(draftRoles).filter(k => draftRoles[k as AssignedRole] !== null) as AssignedRole[];
  const missingRoles = ALL_ROLES.filter(r => !allAssignedRoles.includes(r));

  missingRoles.forEach(missingRole => {
    let targetMemberId: string | null = null;
    if (missingRole === 'dasometrico') {
      targetMemberId = draftRoles['georreferencial'] || draftRoles['fitosanitario'];
    } else if (missingRole === 'fitosanitario') {
      targetMemberId = draftRoles['dasometrico'] || draftRoles['georreferencial'];
    } else if (missingRole === 'georreferencial') {
      targetMemberId = draftRoles['dasometrico'] || draftRoles['fitosanitario'];
    }

    if (targetMemberId && memberSteps[targetMemberId]) {
      memberSteps[targetMemberId].steps.push(...ROLE_STEP_MAP[missingRole]);
    }
  });

  const roleLocks: Record<string, any> = {};
  const updatedPeers = peers.map(p => ({ ...p, specializedRole: null as SpecializedRole }));
  let myNewRole: SpecializedRole = null;

  Object.entries(memberSteps).forEach(([memberId, data]) => {
    const memberName = allMembers.find(m => m.id === memberId)?.name || memberId;
    data.steps.forEach(stepIdx => {
      roleLocks[`step-${stepIdx}`] = { lockedBy: memberName, role: data.role };
    });

    if (memberId === masterId) {
      myNewRole = data.role;
    } else {
      const peerToUpdate = updatedPeers.find(p => p.id === memberId);
      if (peerToUpdate) peerToUpdate.specializedRole = data.role;
    }
  });

  return { roleLocks, updatedPeers, masterNewRole: myNewRole };
}
