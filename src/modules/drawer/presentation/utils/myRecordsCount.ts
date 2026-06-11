import { StorageService } from '@utils/storage';
import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '../../../database/config';
import { tb_arbol } from '@db/schema/arbol';
import { tb_arbol_local } from '@db/schema/local_drafts';
import { getCurrentUserId } from '../screens/RegisterTree/data/serverTreeService';

export const PENDING_STATUSES = ['pending_full', 'pending_photos', 'pending_update'] as const;
const DRAFT_STATUS = 'pending_draft';
const SYNCED_STATUS = 'synced';

export type MyRecordsCounts = {
  synced: number;
  pending: number;
  pendingFull: number;
  draft: number;
  total: number;
};

const normalizeSyncStatus = (record: any): string => {
  const syncStatus = record?.syncStatus;
  if (
    syncStatus === SYNCED_STATUS ||
    syncStatus === DRAFT_STATUS ||
    PENDING_STATUSES.includes(syncStatus)
  ) {
    return syncStatus;
  }
  return record?.sincronizado === true || record?.sincronizado === 1
    ? SYNCED_STATUS
    : 'pending_full';
};

const isPendingStatus = (syncStatus: unknown): boolean =>
  PENDING_STATUSES.includes(syncStatus as (typeof PENDING_STATUSES)[number]);

const recordKey = (
  record: any,
  fallback: string,
  preferRemoteTreeId = false,
): string => {
  const id = preferRemoteTreeId
    ? record?.remoteTreeId ?? record?.id_a
    : record?.id_a ?? record?.remoteTreeId;
  if (id) return String(id);
  if (record?.id != null) return `${fallback}:${record.id}`;
  return fallback;
};

export const getMyRecordsCounts = (
  localRecords: any[],
  serverRecords: any[],
): MyRecordsCounts => {
  const syncedKeys = new Set<string>();

  serverRecords.forEach((record, index) => {
    syncedKeys.add(recordKey(record, `server:${index}`));
  });

  localRecords
    .filter(record => normalizeSyncStatus(record) === SYNCED_STATUS)
    .forEach((record, index) => {
      if (record.remoteTreeId && syncedKeys.has(String(record.remoteTreeId))) return;
      syncedKeys.add(recordKey(record, `local-synced:${index}`, true));
    });

  const pending = localRecords.filter(record => isPendingStatus(normalizeSyncStatus(record))).length;
  const pendingFull = localRecords.filter(record => normalizeSyncStatus(record) === 'pending_full').length;
  const draft = localRecords.filter(record => normalizeSyncStatus(record) === DRAFT_STATUS).length;
  const synced = syncedKeys.size;

  return {
    synced,
    pending,
    pendingFull,
    draft,
    total: synced + pending + draft,
  };
};

const adoptionFlagsOffSql = () =>
  sql`CAST(COALESCE(${tb_arbol_local.fromCorrection}, 0) AS INTEGER) = 0 AND CAST(COALESCE(${tb_arbol_local.adoptedForEdit}, 0) AS INTEGER) = 0`;

const getVisibleLocalRecordIdentities = async (tenantId: number) =>
  getDb()
    .select({
      id: tb_arbol_local.idInterno,
      id_a: tb_arbol_local.id_a,
      remoteTreeId: tb_arbol_local.remoteTreeId,
      syncStatus: tb_arbol_local.syncStatus,
      sincronizado: tb_arbol_local.sincronizado,
    })
    .from(tb_arbol_local)
    .where(and(
      eq(tb_arbol_local.tenantId, tenantId),
      // Mismo criterio de visibilidad que getLocalTrees (incluye filas synced adoptadas para edición).
      sql`((${adoptionFlagsOffSql()}) OR ${tb_arbol_local.correccionGuardadaAt} IS NOT NULL OR ${tb_arbol_local.syncStatus} = 'synced')`,
      // Excluir sincronizadas-deshabilitadas: cuentan en "Deshabilitados", no en el total. CAST por afinidad.
      sql`CAST(COALESCE(${tb_arbol_local.habilitado}, 1) AS INTEGER) = 1`,
      // Excluir adopciones cruzadas (remoto de otro tenant), igual que getLocalTrees.
      sql`NOT EXISTS (SELECT 1 FROM tb_arbol a WHERE a.id_a = ${tb_arbol_local.remoteTreeId} AND CAST(a.tenantId AS INTEGER) <> ${tenantId})`,
    ));

const getVisibleServerRecordIdentities = async (tenantId: number, userId: string | null) => {
  if (!userId) return [];

  return getDb()
    .select({
      id: tb_arbol.idInterno,
      id_a: tb_arbol.id_a,
      syncStatus: sql<string>`${SYNCED_STATUS}`,
    })
    .from(tb_arbol)
    .where(and(
      eq(tb_arbol.idUsuarioHabilito, userId),
      eq(tb_arbol.tenantId, tenantId),
      eq(tb_arbol.habilitado, true),
    ));
};

export const getMyRecordsTotalCount = async (tenantId?: number | null): Promise<number> => {
  const resolvedTenantId =
    typeof tenantId === 'number' && Number.isFinite(tenantId) && tenantId > 0
      ? tenantId
      : (await StorageService.getSelectedTenantContext()).tenantId;

  if (!resolvedTenantId) return 0;

  try {
    const [localRecords, userId] = await Promise.all([
      getVisibleLocalRecordIdentities(resolvedTenantId),
      getCurrentUserId(),
    ]);
    const serverRecords = await getVisibleServerRecordIdentities(resolvedTenantId, userId);

    return getMyRecordsCounts(localRecords, serverRecords).total;
  } catch (error) {
    console.error('[getMyRecordsTotalCount] query failed, returning 0', error);
    return 0;
  }
};
