import AsyncStorage from '@react-native-async-storage/async-storage';
import { getInventoryTenantIds } from '@sync/inventoryScope';
import Mapbox from '@rnmapbox/maps';
import { expoDb } from '@modules/database/config';
import { StorageService, type SelectedTenant, type TenantPreparationMeta } from '@utils/storage';
import { getOfflineMapPackVersion, isPackUsable, isKnownOfflinePackState, OFFLINE_MAP_CONFIG, OfflineMapService } from '@utils/offlineMapService';

export interface SettingsOfflineCounts {
  /** Árboles activos del espejo SQLite del tenant, no solo los registrados por la cuenta. */
  inventoryTrees: number | null;
  /** Cola del dispositivo para este tenant; incluye errores/backoff, excluye borradores. */
  localPending: number | null;
  drafts: number | null;
  /** Cantidad de árboles con fotos pendientes, no cantidad de fotos o archivos descargados. */
  pendingPhotos: number | null;
  families: number | null;
  species: number | null;
  commonNames: number | null;
  /** Sitios activos vinculados al tenant solicitado; el resto de catálogos es compartido. */
  sites: number | null;
  categoryTypes: number | null;
}

export interface SettingsOfflineMapOverview {
  available: boolean | null;
  packName: string | null;
  expectedVersion: string | null;
  status: 'ready' | 'missing' | 'incomplete' | 'outdated' | 'unknown';
  percentage: number | null;
  /** Bytes confirmados por Mapbox. No incluye SQLite ni fotografías del inventario. */
  sizeBytes: number | null;
}

export interface SettingsOfflineOverview {
  tenantId: number;
  checkedAt: string;
  preparation: TenantPreparationMeta | null;
  /** Preparación y versión local de ubicaciones comprobadas; no certifica fotos/detalles/mapa. */
  localReady: boolean | null;
  counts: SettingsOfflineCounts;
  localScope: 'tenant-device';
  /** Familias, especies, nombres comunes y tipos de categoría. Sitios sí se filtra por tenant. */
  catalogsScope: 'shared';
  map: SettingsOfflineMapOverview;
  issues: string[];
}

type ReadResult<T> = { ok: true; value: T } | { ok: false };
const inFlight = new Map<number, Promise<SettingsOfflineOverview>>();

// Lectura directa: LocalVersionStore.getAll puede invalidar/escribir contratos durante una consulta.
// Mantener estos contratos alineados con LocalVersionStore; la prueba usa sus constantes reales.
const TREE_CONTRACT_VERSION = 'tenant_locations_v16';
const FK_CHAIN_CONTRACT_VERSION = 'v2';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const nonNegativeNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

const queryCount = async (sql: string, ...params: number[]): Promise<number> => {
  const row = params.length === 0
    ? await expoDb.getFirstAsync<{ total: number }>(sql)
    : await expoDb.getFirstAsync<{ total: number }>(sql, ...params);
  if (row == null || !Number.isSafeInteger(row.total) || row.total < 0) {
    throw new Error('Conteo local inválido');
  }
  return row.total;
};

const LOCAL_SCOPE = `tenantId = ? AND CAST(COALESCE(habilitado, 1) AS INTEGER) = 1
  AND ((CAST(COALESCE(fromCorrection, 0) AS INTEGER) = 0
    AND CAST(COALESCE(adoptedForEdit, 0) AS INTEGER) = 0)
    OR correccionGuardadaAt IS NOT NULL OR syncStatus = 'synced')
  AND NOT EXISTS (SELECT 1 FROM tb_arbol a WHERE a.id_a = tb_arbol_local.remoteTreeId
    AND CAST(a.tenantId AS INTEGER) <> CAST(tb_arbol_local.tenantId AS INTEGER))`;

async function readOverview(tenantId: number): Promise<SettingsOfflineOverview> {
  const issues: string[] = [];
  const read = async <T>(message: string, operation: () => Promise<T>): Promise<ReadResult<T>> => {
    try { return { ok: true, value: await operation() }; }
    catch { issues.push(message); return { ok: false }; }
  };

  const [preparationResult, selectedResult, versionResult, ...countResults] = await Promise.all([
    read('No se pudo leer la preparación guardada.', async () => {
      const meta = await StorageService.getTenantPreparationMeta(tenantId);
      if (meta && (meta.tenantId !== tenantId || typeof meta.preparedAt !== 'string' || !Number.isFinite(Date.parse(meta.preparedAt)))) {
        throw new Error('Preparación inválida');
      }
      return meta;
    }),
    read('No se pudo leer la configuración del tenant.', () => StorageService.getSelectedTenant()),
    read('No se pudo comprobar la versión de los datos locales.', async () => {
      const entries = await AsyncStorage.multiGet([
        '@arbolec:sync_versions', '@arbolec:sync_contract:trees', '@arbolec:sync_contract:fk_chain',
      ]);
      const values = new Map(entries);
      const raw = values.get('@arbolec:sync_versions');
      const versions: unknown = raw ? JSON.parse(raw) : {};
      if (!isRecord(versions)) throw new Error('Versiones inválidas');
      const treeVersion = versions[`trees:tenant:${tenantId}`];
      return {
        hasTreeVersion: isRecord(treeVersion) && typeof treeVersion.version === 'string' && treeVersion.version.trim().length > 0,
        contractsCurrent: values.get('@arbolec:sync_contract:trees') === TREE_CONTRACT_VERSION
          && values.get('@arbolec:sync_contract:fk_chain') === FK_CHAIN_CONTRACT_VERSION,
      };
    }),
    read('No se pudo contar el inventario local.', async () => {
      // Inventario descargado: tenant activo + tenants del cantón (alcance que decide el servidor).
      const scopeTenantIds = await getInventoryTenantIds(tenantId);
      const placeholders = scopeTenantIds.map(() => '?').join(', ');
      return queryCount(
        `SELECT COUNT(*) AS total FROM tb_arbol WHERE tenantId IN (${placeholders}) AND habilitado = 1 AND deleted_at IS NULL`,
        ...scopeTenantIds,
      );
    }),
    read('No se pudo contar la cola pendiente del dispositivo.', () => queryCount(
      `SELECT COUNT(*) AS total FROM tb_arbol_local WHERE ${LOCAL_SCOPE}
        AND CAST(COALESCE(sincronizado, 0) AS INTEGER) = 0
        AND (syncStatus IS NULL OR syncStatus IN ('pending_full', 'pending_update', 'pending_photos'))`, tenantId)),
    read('No se pudo contar los borradores del dispositivo.', () => queryCount(
      `SELECT COUNT(*) AS total FROM tb_arbol_local WHERE ${LOCAL_SCOPE} AND syncStatus = 'pending_draft'`, tenantId)),
    read('No se pudo contar los árboles con fotos pendientes.', () => queryCount(
      `SELECT COUNT(*) AS total FROM tb_arbol_local WHERE ${LOCAL_SCOPE} AND syncStatus = 'pending_photos'`, tenantId)),
    read('No se pudo contar el catálogo de familias.', () => queryCount('SELECT COUNT(*) AS total FROM tb_familia WHERE habilitado = 1')),
    read('No se pudo contar el catálogo de especies.', () => queryCount('SELECT COUNT(*) AS total FROM tb_especie WHERE habilitado = 1')),
    read('No se pudo contar el catálogo de nombres comunes.', () => queryCount('SELECT COUNT(*) AS total FROM tb_pseudonimo WHERE habilitado = 1')),
    read('No se pudo contar los sitios del tenant.', () => queryCount(
      `SELECT COUNT(DISTINCT s.id_s) AS total FROM tb_sitio s
        INNER JOIN tb_sitio_tenant st ON st.idSitio = s.id_s
        WHERE st.tenantId = ? AND s.habilitado = 1 AND st.habilitado = 1`, tenantId)),
    read('No se pudo contar el catálogo de tipos de categoría.', () => queryCount('SELECT COUNT(*) AS total FROM tb_tipo_categoria WHERE habilitado = 1')),
  ]);

  const keys: (keyof SettingsOfflineCounts)[] = [
    'inventoryTrees', 'localPending', 'drafts', 'pendingPhotos', 'families', 'species', 'commonNames', 'sites', 'categoryTypes',
  ];
  const counts = {} as SettingsOfflineCounts;
  keys.forEach((key, index) => { const result = countResults[index]; counts[key] = result.ok ? result.value : null; });
  const preparation = preparationResult.ok ? preparationResult.value : null;
  const localReady = !preparationResult.ok || !versionResult.ok ? null
    : Boolean(preparation && versionResult.value.hasTreeVersion && versionResult.value.contractsCurrent);

  const map: SettingsOfflineMapOverview = {
    available: null, packName: null, expectedVersion: null, status: 'unknown', percentage: null, sizeBytes: null,
  };
  const selected: SelectedTenant | null = selectedResult.ok ? selectedResult.value : null;
  if (selected?.tenantId === tenantId && typeof selected.tenantSlug === 'string' && selected.tenantSlug.trim()) {
    map.packName = OfflineMapService.getTenantPackName(selected.tenantSlug, tenantId);
    map.expectedVersion = getOfflineMapPackVersion(selected.mapVersion || `tenant-${tenantId}`);
    const mapResult = await read('No se pudo comprobar el mapa descargado.', async () => {
      const pack = await Mapbox.offlineManager.getPack(map.packName!);
      if (!pack) return { available: false, status: 'missing' as const };
      if (Number(pack.metadata?.tenantId) !== tenantId) {
        throw new Error('El paquete no corresponde al tenant');
      }
      if (!isPackUsable(pack, map.expectedVersion, OFFLINE_MAP_CONFIG.STYLE_URL)) {
        return { available: false, status: 'outdated' as const };
      }
      const status = await pack.status();
      if (!status || !isKnownOfflinePackState(status.state)) {
        throw new Error('Estado del paquete desconocido');
      }
      const available = status.state === Mapbox.OfflinePackDownloadState.Complete;
      const percentage = nonNegativeNumber(status.percentage);
      const sizeBytes = nonNegativeNumber(status.completedResourceSize);
      return {
        available, status: available ? 'ready' as const : 'incomplete' as const,
        percentage: percentage !== null && percentage <= 100 ? percentage : null,
        sizeBytes: Number.isSafeInteger(sizeBytes) ? sizeBytes : null,
      };
    });
    if (mapResult.ok) Object.assign(map, mapResult.value);
  } else {
    issues.push('El mapa solo puede comprobarse con la configuración guardada del mismo tenant.');
  }

  return {
    tenantId, checkedAt: new Date().toISOString(), preparation, localReady, counts,
    localScope: 'tenant-device', catalogsScope: 'shared', map, issues,
  };
}

/** Snapshot de lecturas locales, sin red, descargas, limpieza ni migraciones. null = no comprobado. */
export function getSettingsOfflineOverview(tenantId: number): Promise<SettingsOfflineOverview> {
  if (!Number.isSafeInteger(tenantId) || tenantId <= 0) return Promise.reject(new RangeError('Tenant inválido'));
  const existing = inFlight.get(tenantId);
  if (existing) return existing;
  const request = readOverview(tenantId).finally(() => { inFlight.delete(tenantId); });
  inFlight.set(tenantId, request);
  return request;
}
