// Core entity types for the offline-first system

export interface Tree {
  id: string;
  code: string;
  lat: number;
  lng: number;
  treeVerified: boolean;
  updatedAt: number;
  deleted: boolean;
}

export interface TreeDetail {
  id: string;
  species?: string;
  height?: number;
  notes?: string;
  updatedAt: number;
  deleted: boolean;
}

export interface Catalog {
  key: string;
  payload: string; // JSON string
  updatedAt: number;
}

export interface MutationQueueItem {
  id?: number;
  entity: string;
  op: 'create' | 'update' | 'delete';
  payload: string; // JSON string
  createdAt: number;
  attempts: number;
}

export interface Migration {
  id: number;
  name: string;
  appliedAt: number;
}

export interface KeyValue {
  k: string;
  v: string;
}

// Sync-related types
export interface SyncStatus {
  isOnline: boolean;
  lastPull: number | null;
  lastPush: number | null;
  pendingOperations: number;
  isActive: boolean;
}

export interface SyncConflict {
  entity: string;
  localData: any;
  serverData: any;
  field: string;
  resolved: boolean;
}

// Catalog data types (parsed from JSON)
export interface Family {
  id: number;
  name: string;
}

export interface Specie {
  id: number;
  scientificName: string;
  familyId: number;
}

export interface Parish {
  id: number;
  name: string;
}

export interface CommonName {
  id: number;
  name: string;
  specieId: number;
}

export interface Site {
  id: number;
  name: string;
  type: string;
  acronym: string;
  section: string;
  parishId: number;
}

// Tree location type for compatibility with existing MapComponent
export interface TreeLocation {
  id: string;
  code: string;
  treeVerified: boolean;
  lat: number;
  lng: number;
}

// Detailed tree information for TreeDetailBottomSheet compatibility
export interface TransformedTreeDetail {
  properties: {
    id: string;
    code: string;
    specie: {
      commonName: string;
      scientificName: string;
      family: string;
    };
    site: {
      name: string;
      section: string;
    };
    diameter: string;
    totalHeight: string;
    carbonStored: string;
    health: {
      disease: number;
      pest: number;
      physicalProblem: number;
      risks: string;
    };
  };
}

// Database row types (SQLite returns these)
export interface TreeRow {
  id: string;
  code: string;
  lat: number;
  lng: number;
  treeVerified: number; // SQLite integer
  updatedAt: number;
  deleted: number; // SQLite integer
}

export interface TreeDetailRow {
  id: string;
  species: string | null;
  height: number | null;
  notes: string | null;
  updatedAt: number;
  deleted: number;
}

export interface CatalogRow {
  key: string;
  payload: string;
  updatedAt: number;
}

export interface MutationQueueRow {
  id: number;
  entity: string;
  op: string;
  payload: string;
  createdAt: number;
  attempts: number;
}

// Conversion helpers
export function treeRowToEntity(row: TreeRow): Tree {
  return {
    id: row.id,
    code: row.code,
    lat: row.lat,
    lng: row.lng,
    treeVerified: row.treeVerified === 1,
    updatedAt: row.updatedAt,
    deleted: row.deleted === 1
  };
}

export function treeEntityToRow(tree: Tree): TreeRow {
  return {
    id: tree.id,
    code: tree.code,
    lat: tree.lat,
    lng: tree.lng,
    treeVerified: tree.treeVerified ? 1 : 0,
    updatedAt: tree.updatedAt,
    deleted: tree.deleted ? 1 : 0
  };
}

export function treeDetailRowToEntity(row: TreeDetailRow): TreeDetail {
  return {
    id: row.id,
    species: row.species || undefined,
    height: row.height || undefined,
    notes: row.notes || undefined,
    updatedAt: row.updatedAt,
    deleted: row.deleted === 1
  };
}

export function treeDetailEntityToRow(detail: TreeDetail): TreeDetailRow {
  return {
    id: detail.id,
    species: detail.species || null,
    height: detail.height || null,
    notes: detail.notes || null,
    updatedAt: detail.updatedAt,
    deleted: detail.deleted ? 1 : 0
  };
}

export function catalogRowToEntity(row: CatalogRow): Catalog {
  return {
    key: row.key,
    payload: row.payload,
    updatedAt: row.updatedAt
  };
}

export function mutationQueueRowToEntity(row: MutationQueueRow): MutationQueueItem {
  return {
    id: row.id,
    entity: row.entity,
    op: row.op as 'create' | 'update' | 'delete',
    payload: row.payload,
    createdAt: row.createdAt,
    attempts: row.attempts
  };
}

// TreeLocation compatibility helper
export function treeToTreeLocation(tree: Tree): TreeLocation {
  return {
    id: tree.id,
    code: tree.code,
    treeVerified: tree.treeVerified,
    lat: tree.lat,
    lng: tree.lng
  };
}