import { API_CONFIG } from '../config/apiConfig';
import { getDb, expoDb } from '../modules/database/config';
import { tb_arbol, tb_especie, tb_sitio, tb_sitio_seccion, tb_sitio_tenant, tb_caracteristica, tb_inconveniente, tb_tipo_categoria, tb_familia, tb_pseudonimo } from '../db/schema';
import { tb_arbol_local, tb_caracteristica_local, tb_sitio_local, tb_inconveniente_local } from '../db/schema/local_drafts';
import { eq, and, inArray, sql, desc } from 'drizzle-orm';
import NetInfo from '@react-native-community/netinfo';
import { StorageService } from './storage';
import { SyncCoordinator, SyncCoordinatorProgress } from '@sync/SyncCoordinator';
import { PublicTreeLocationService } from '@modules/map/data/publicTreeLocationService';
import { TenantTreeDashboardService } from '@modules/map/data/tenantTreeDashboardService';
import { LocalVersionStore } from '@sync/LocalVersionStore';
import { getServerTreeRegistrationById } from '@modules/drawer/presentation/screens/RegisterTree/data/serverTreeService';
import { handleAccountDisabledResponse } from '@services/sessionGuard';
import { getInventoryTenantIds } from '@sync/inventoryScope';
import { estimateCarbon, formatKg } from './carbonEstimate';

export interface DashboardFilters {
  countryId?: number | null;
  cantonSlug?: string | null;
  tenantSlug?: string | null;
  tenantId?: number | null;
}

const hasOwn = (obj: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(obj, key);

const resolveTenantIdForCache = async (filters?: DashboardFilters): Promise<number | null> => {
  if (filters && hasOwn(filters, 'tenantId')) {
    const explicitTenantId = Number(filters.tenantId);
    return Number.isFinite(explicitTenantId) && explicitTenantId > 0 ? explicitTenantId : null;
  }

  const selectedTenant = await StorageService.getSelectedTenant();
  if (selectedTenant?.tenantId) return selectedTenant.tenantId;
  return StorageService.getSelectedTenantId();
};

const resolvePublicLocationParams = async (filters?: DashboardFilters) => {
  const [selectedTenant, selection] = await Promise.all([
    StorageService.getSelectedTenant(),
    StorageService.getInicioTenantSelection(),
  ]);

  return {
    tenantSlug: filters?.tenantSlug ?? selectedTenant?.tenantSlug ?? selection.tenantSlug,
    cantonSlug: filters?.cantonSlug ?? selection.cantonSlug,
  };
};

// Interface para la ubicación de un árbol
export type TreeLocation = {
  id: string;
  code: string;
  treeVerified: boolean;
  /** Tenant dueño del árbol (espejo local). El mapa muestra el cantón; solo se edita el tenant activo. */
  tenantId?: number | null;
  // Estado de revisión para colorear el marcador: verificado / no_verificado / en_revision (por
  // corregir). `correccionAplicada` se infiere de `correccionAplicadaAt != null`. Ausente en el mapa
  // público (backend) → el marcador cae al color por `treeVerified`.
  estadoRegistro?: string | null;
  correccionAplicada?: boolean;
  lat: number;
  lng: number;
  isNewRegistration?: boolean;
  isLocalDraft?: boolean;
  // id remoto de una adopción local (pending_update): alimenta el dedupe contra los marcadores
  // del inventario del servidor (mergeTreeLocationsWithLocalMarkers).
  remoteTreeId?: string | null;
  // Evento público al que pertenece el árbol (null/undefined = real o permanente). En modo prueba el
  // mapa solo permite editar/eliminar los árboles cuyo eventId coincide con el de la sesión.
  eventId?: number | null;
};

/**
 * Mezcla el inventario del servidor con los marcadores locales SIN duplicar: un árbol adoptado
 * para edición (pending_update) existe en ambos lados — como fila local (`local:<id_a>` con
 * remoteTreeId) y como marcador del espejo. El guard `mirrorExists` solo cubre filas synced;
 * este filtro cubre las adopciones. Los locales van al final para que "Último registro" gane
 * visualmente cuando el mismo árbol también está en el espejo.
 */
export const mergeTreeLocationsWithLocalMarkers = (
  baseLocations: TreeLocation[],
  localMarkers: TreeLocation[],
): TreeLocation[] => {
  if (localMarkers.length === 0) return baseLocations;

  const localRawIds = new Set<string>();
  const localRemoteIds = new Set<string>();

  localMarkers.forEach(marker => {
    const rawId = marker.id.startsWith('local:') ? marker.id.slice(6) : marker.id;
    if (rawId) localRawIds.add(rawId);
    if (marker.remoteTreeId) localRemoteIds.add(marker.remoteTreeId);
  });

  const filteredBaseLocations = baseLocations.filter(location => {
    const rawId = location.id.startsWith('local:') ? location.id.slice(6) : location.id;
    return !localRawIds.has(rawId) && !localRemoteIds.has(rawId);
  });

  return [...filteredBaseLocations, ...localMarkers];
};

// Interface para la metadata del dashboard
export interface DashboardMeta {
  generatedAt: string;
  totalTrees: number;
  totalSpecies: number;
  aliveTrees: number;
  deadTrees: number;
  verifiedTrees: number;
  unverifiedTrees: number;
  totalBiomass: string;
  averageBiomass: string;
  treesWithBiomass: number;
  speciesCounts: Record<string, number>;
}

export interface DashboardData {
  locations: TreeLocation[];
  meta: DashboardMeta | null;
}

interface DashboardFetchOptions {
  forceRefresh?: boolean;
}

// Interface para la respuesta del backend
interface RawTreeDetailResponse {
  properties: {
    id: string | null;
    code: string | null;
    /** true en la proyección pública (sin token): la ficha completa queda restringida a cuentas autorizadas. */
    _accessRestricted?: boolean;
    recorded: string;
    specie: {
      id: number;
      name: string;
      family: {
        id: number;
        name: string;
      };
      pseudonym: Array<{
        id: number;
        name: string;
      }> | null;
      classifier: string | null;
    } | null;
    site: {
      id: number;
      name: string;
      type: string;
      siteAcronym: string;
      section: string;
      parish: any;
    } | null;
    dateLog: string;
    treeVerified: "Y" | "N";
    alive: boolean;
    commit: string;
    photo: any;
    attributes: Array<{
      metaFid: number;
      value: string;
      verified: any;
      metaFeature: {
        key: string; // "dap", "ht", "cap", etc.
        nombre: string;
        tipo_dato: string;
        u_medida: string;
      };
    }> | null;
    /** Biomasa válida (kg/árbol) de las ecuaciones alométricas; null si no se pudo calcular. */
    carbon?: { value: number | string | null; unit?: string | null } | null;
    inconveniences: Array<{
      id: number;
      name: string; // "Presencia de enfermedades", "Presencia de plagas", "Problemas físicos", "Riesgos potenciales"
      type: {
        id: number;
        key: string;
        description: string;
        value: string | null;
      };
      dateLog: string;
    }> | null;
  } | null;
}

// Interfaz para el detalle del árbol, adaptada para el componente TreeDetailBottomSheet
interface TransformedTreeDetail {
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
    /** Carbono almacenado ya formateado ("12,3 kg") o "Sin estimar". */
    carbonStored: string;
    /** Biomasa y carbono numéricos (kg/árbol) cuando el backend calculó la biomasa. */
    carbon?: { biomassKg: number; carbonKg: number } | null;
    /** Posición del árbol (atributos latY/longX o espejo): "Ver en el mapa" centra la cámara aquí. */
    location?: { lat: number; lng: number } | null;
    health: {
      disease: number;
      pest: number;
      physicalProblem: number;
      risks: string;
    };
    // Correcciones pendientes (observaciones de revisión) del árbol. Solo se llena para usuarios
    // logueados y árboles 'en_revision'; vacío/ausente en modo público o sin correcciones.
    corrections?: { id?: string; texto: string }[];
    // true cuando el servidor devolvió solo la proyección pública del árbol (sin asignación activa al
    // tenant del árbol): la pantalla muestra el aviso "Detalle solo para cuentas autorizadas".
    accessRestricted?: boolean;
  };
}

const META_IDS = {
  DAP: 5,
  HT: 6,
};

const TENANT_PRELOAD_SYNC_RESOURCES = [
  'families',
  'species',
  'pseudonyms',
  'sites',
  'zone_types',
  'site_types',
  'categories',
  'category_types',
  'trees',
];

const LOCATION_META_IDS = [2, 3];
const DASHBOARD_CACHE_TTL_MS = 5 * 60 * 1000;

const dashboardCache = new Map<string, {
  data?: DashboardData;
  promise?: Promise<DashboardData>;
  updatedAt: number;
}>();

const getDashboardCacheKey = (tenantId: number | null): string =>
  tenantId ? `tenant:${tenantId}` : 'all';

const getTenantTreeVersionKey = (tenantId: number): string =>
  `trees:tenant:${tenantId}`;

export const isTenantDashboardLocalReady = async (tenantId: number): Promise<boolean> => {
  const [preparationMeta, treeVersion] = await Promise.all([
    StorageService.getTenantPreparationMeta(tenantId),
    LocalVersionStore.get(getTenantTreeVersionKey(tenantId)),
  ]);

  return Boolean(preparationMeta && treeVersion);
};

export const invalidateDashboardCache = (tenantId?: number | null): void => {
  if (tenantId === undefined) {
    dashboardCache.clear();
    return;
  }
  dashboardCache.delete(getDashboardCacheKey(tenantId));
};

export const getCachedDashboardData = (tenantId: number | null): DashboardData | null => {
  const cached = dashboardCache.get(getDashboardCacheKey(tenantId));
  if (!cached?.data || Date.now() - cached.updatedAt >= DASHBOARD_CACHE_TTL_MS) {
    return null;
  }
  return cached.data;
};

interface LocalTreeRow {
  id_a: string;
  codigo: string | null;
  arbolVerificado: boolean | number | null;
  estadoRegistro: string | null;
  correccionAplicadaAt: Date | number | null;
  vivo: boolean | number | null;
  biomasaCalculada: number | null;
  biomasaValida: boolean | number | null;
  speciesName: string | null;
  eventId: number | null;
  tenantId: number | null;
  lng: number | null;
  lat: number | null;
}

const isEnabledBool = (value: unknown): boolean => value === true || value === 1;

// Alcance del inventario: el tenant activo y los tenants que comparten cantón con él (misma base que
// la web). Lo decide el servidor en la sincronización; sin dato guardado, solo el tenant activo.
const buildTreeWhereClause = async (tenantId: number | null) => {
  const activeFilter = and(
    eq(tb_arbol.habilitado, true),
    sql`${tb_arbol.deleted_at} IS NULL`,
  );
  if (!tenantId) return activeFilter;
  const scopeTenantIds = await getInventoryTenantIds(tenantId);
  return and(activeFilter, inArray(tb_arbol.tenantId, scopeTenantIds));
};

const isValidCoordinate = (lat: unknown, lng: unknown): lat is number => {
  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  return (
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180
  );
};

/**
 * Coordenada del árbol como subconsulta escalar sobre el índice (idArbol, meta, habilitado). Antes
 * la consulta hacía JOIN con tb_caracteristica y GROUP BY de 11 columnas: SQLite construía un árbol
 * temporal para agrupar decenas de miles de filas y el dashboard tardaba el doble en abrir.
 */
const coordinateSql = (metaId: number) =>
  sql<number | null>`(SELECT CAST(c.valor AS REAL) FROM tb_caracteristica c
    WHERE c.idArbol = ${tb_arbol.id_a} AND c.idMetaCaracteristica = ${metaId}
      AND COALESCE(c.habilitado, 1) = 1 LIMIT 1)`;

const fetchLocalTreeRows = async (tenantId: number | null): Promise<LocalTreeRow[]> => {
  const rows = await getDb()
    .select({
      id_a: tb_arbol.id_a,
      codigo: tb_arbol.codigo,
      arbolVerificado: tb_arbol.arbolVerificado,
      estadoRegistro: tb_arbol.estadoRegistro,
      correccionAplicadaAt: tb_arbol.correccionAplicadaAt,
      vivo: tb_arbol.vivo,
      biomasaCalculada: tb_arbol.biomasaCalculada,
      biomasaValida: tb_arbol.biomasaValida,
      speciesName: tb_especie.nombre_cientifico,
      eventId: tb_arbol.eventId,
      tenantId: sql<number | null>`CAST(${tb_arbol.tenantId} AS INTEGER)`,
      lng: coordinateSql(LOCATION_META_IDS[0]),
      lat: coordinateSql(LOCATION_META_IDS[1]),
    })
    .from(tb_arbol)
    .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
    .where(await buildTreeWhereClause(tenantId));

  return rows;
};

const countLocalActiveTrees = async (tenantId: number | null): Promise<number> => {
  const rows = await getDb()
    .select({ total: sql<number>`COUNT(*)` })
    .from(tb_arbol)
    .where(await buildTreeWhereClause(tenantId));

  return Number(rows[0]?.total ?? 0);
};

const mapRowsToLocations = (rows: LocalTreeRow[]): TreeLocation[] =>
  rows
    .filter(row => row.lat != null && row.lng != null && isValidCoordinate(row.lat, row.lng))
    .map(row => ({
      id: row.id_a,
      code: row.codigo || '',
      treeVerified: isEnabledBool(row.arbolVerificado),
      estadoRegistro: row.estadoRegistro,
      correccionAplicada: row.correccionAplicadaAt != null,
      eventId: row.eventId ?? null,
      tenantId: row.tenantId ?? null,
      lat: Number(row.lat),
      lng: Number(row.lng),
    }));

const buildDashboardMeta = (rows: LocalTreeRow[]): DashboardMeta => {
  const speciesCounts: Record<string, number> = {};
  let totalTrees = 0;
  let aliveTrees = 0;
  let verifiedTrees = 0;
  let treesWithBiomass = 0;
  let totalBiomass = 0;

  for (const row of rows) {
    if (row.lat == null || row.lng == null || !isValidCoordinate(row.lat, row.lng)) continue;

    totalTrees++;
    const key = row.speciesName || 'Sin especie';
    speciesCounts[key] = (speciesCounts[key] || 0) + 1;
    if (isEnabledBool(row.vivo)) aliveTrees++;
    if (isEnabledBool(row.arbolVerificado)) verifiedTrees++;
    if (isEnabledBool(row.biomasaValida) && Number(row.biomasaCalculada) > 0) {
      treesWithBiomass++;
      totalBiomass += Number(row.biomasaCalculada || 0);
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    totalTrees,
    totalSpecies: Object.keys(speciesCounts).length,
    aliveTrees,
    deadTrees: totalTrees - aliveTrees,
    verifiedTrees,
    unverifiedTrees: totalTrees - verifiedTrees,
    totalBiomass: totalBiomass.toFixed(2),
    averageBiomass: treesWithBiomass > 0
      ? (totalBiomass / treesWithBiomass).toFixed(2)
      : '0.00',
    treesWithBiomass,
    speciesCounts,
  };
};

/**
 * Obtiene todas las ubicaciones de árboles.
 * Usa SQLite como fuente offline-first. El sync mantiene esta tabla actualizada.
 */
export async function fetchTrees(filters?: DashboardFilters): Promise<TreeLocation[]> {
  const dashboardData = await fetchDashboardData(filters);
  return dashboardData.locations;
}

/**
 * Obtiene datos completos para el Dashboard (Home).
 * Incluye Meta + Locations.
 */
export async function fetchDashboardData(
  filters?: DashboardFilters,
  options: DashboardFetchOptions = {}
): Promise<DashboardData> {
  const [tenantId, publicMode] = await Promise.all([
    resolveTenantIdForCache(filters),
    StorageService.getPublicMode(),
  ]);

  if (tenantId !== null) {
    const canUseLocalData = await isTenantDashboardLocalReady(tenantId);
    if (canUseLocalData) {
      return getDashboardDataForTenant(tenantId, options);
    }
    if (!publicMode) {
      return getOnlineDashboardDataForTenant(tenantId, options);
    }
  }

  const publicParams = await resolvePublicLocationParams(filters);
  return PublicTreeLocationService.fetchDashboardData(publicParams, options);
}

const getOnlineDashboardDataForTenant = async (
  tenantId: number,
  options: DashboardFetchOptions = {},
): Promise<DashboardData> => {
  const cacheKey = getDashboardCacheKey(tenantId);
  const cached = dashboardCache.get(cacheKey);
  const now = Date.now();

  if (!options.forceRefresh && cached?.data && now - cached.updatedAt < DASHBOARD_CACHE_TTL_MS) {
    return cached.data;
  }

  if (!options.forceRefresh && cached?.promise) {
    return cached.promise;
  }

  const promise = (async () => {
    const data = await TenantTreeDashboardService.fetchDashboardData(options);
    dashboardCache.set(cacheKey, { data, updatedAt: Date.now() });
    return data;
  })();

  dashboardCache.set(cacheKey, {
    data: cached?.data,
    promise,
    updatedAt: cached?.updatedAt ?? now,
  });

  try {
    return await promise;
  } catch (error) {
    dashboardCache.delete(cacheKey);
    throw error;
  }
};

const getDashboardDataForTenant = async (
  tenantId: number | null,
  options: DashboardFetchOptions = {}
): Promise<DashboardData> => {
  const cacheKey = getDashboardCacheKey(tenantId);
  const cached = dashboardCache.get(cacheKey);
  const now = Date.now();

  if (!options.forceRefresh && cached?.data && now - cached.updatedAt < DASHBOARD_CACHE_TTL_MS) {
    return cached.data;
  }

  if (!options.forceRefresh && cached?.promise) {
    return cached.promise;
  }

  const promise = (async () => {
    const rows = await fetchLocalTreeRows(tenantId);
    const data = {
      locations: mapRowsToLocations(rows),
      meta: buildDashboardMeta(rows),
    };
    dashboardCache.set(cacheKey, { data, updatedAt: Date.now() });
    return data;
  })();

  dashboardCache.set(cacheKey, {
    data: cached?.data,
    promise,
    updatedAt: cached?.updatedAt ?? now,
  });

  try {
    return await promise;
  } catch (error) {
    dashboardCache.delete(cacheKey);
    throw error;
  }
};

/**
 * Obtiene ubicaciones de árboles desde la base de datos local.
 */
export async function fetchLocalTreeLocations(tenantId: number | null): Promise<TreeLocation[]> {
  try {
    const dashboardData = await getDashboardDataForTenant(tenantId);
    return dashboardData.locations;
  } catch (error) {
    console.error('Error fetching local tree locations:', error);
    return [];
  }
}

interface TenantLocationsPreloadOptions {
  onSyncProgress?: (progress: SyncCoordinatorProgress) => void;
  failOnSyncError?: boolean;
}

// Validación FK-chain post-sync del dataset offline del tenant. Confirma versiones locales, la salud
// global de la DB (PRAGMA foreign_key_check, informativo) y huérfanos semánticos tenant-scoped. Los
// flags booleanos se comparan con CAST(COALESCE(col,0) AS INTEGER) por la afinidad TEXT/INTEGER de
// columnas creadas en runtime. Un tenant sin árboles activos (recién creado / en re-levantamiento)
// puede legítimamente no tener site_tenants/site_sections: solo se exigen si hay árboles activos.
async function validateTenantOfflineSync(tenantId: number): Promise<void> {
  const safeTenantId = Number(tenantId);
  if (!Number.isFinite(safeTenantId) || safeTenantId <= 0) {
    throw new Error('Tenant inválido para validación offline');
  }

  // ── A) Versiones locales obligatorias ──
  const [treeVersion, siteTenantVersion, siteSectionVersion] = await Promise.all([
    LocalVersionStore.get(`trees:tenant:${safeTenantId}`),
    LocalVersionStore.get(`site_tenants:tenant:${safeTenantId}`),
    LocalVersionStore.get(`site_sections:tenant:${safeTenantId}`),
  ]);
  const missing: string[] = [];
  if (!treeVersion)        missing.push('trees');
  if (!siteTenantVersion)  missing.push('site_tenants');
  if (!siteSectionVersion) missing.push('site_sections');
  if (missing.length > 0) {
    throw new Error(`Preparación incompleta: sin versión local para [${missing.join(', ')}]`);
  }

  // ── B) PRAGMA foreign_key_check — salud global de la DB, no bloquea ──
  // Es global: puede incluir violaciones de otro tenant o tablas ajenas al tenant activo. El bloqueo
  // real está en las queries tenant-scoped de la sección C.
  const fkIssues = expoDb.getAllSync('PRAGMA foreign_key_check');
  if (fkIssues.length > 0) {
    console.warn(
      `[validateTenantOfflineSync] PRAGMA foreign_key_check: ${fkIssues.length} violaciones en la DB (pueden ser ajenas al tenant ${safeTenantId})`
    );
  }

  // ── C) Huérfanos semánticos tenant-scoped — deben retornar 0 ──
  const treesNoSpecies = expoDb.getFirstSync<{ c: number }>(
    `SELECT COUNT(*) as c FROM tb_arbol
     WHERE tenantId = ${safeTenantId} AND CAST(COALESCE(habilitado, 0) AS INTEGER) = 1 AND deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM tb_especie WHERE id_e = tb_arbol.idEspecie)`
  );
  const treesNoSection = expoDb.getFirstSync<{ c: number }>(
    `SELECT COUNT(*) as c FROM tb_arbol
     WHERE tenantId = ${safeTenantId} AND CAST(COALESCE(habilitado, 0) AS INTEGER) = 1 AND deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM tb_sitio_seccion WHERE id_ss = tb_arbol.idSitioSeccion)`
  );
  const stNoSite = expoDb.getFirstSync<{ c: number }>(
    `SELECT COUNT(*) as c FROM tb_sitio_tenant
     WHERE tenantId = ${safeTenantId} AND CAST(COALESCE(habilitado, 0) AS INTEGER) = 1
       AND NOT EXISTS (SELECT 1 FROM tb_sitio WHERE id_s = tb_sitio_tenant.idSitio)`
  );
  const treesInvalidSectionTenant = expoDb.getFirstSync<{ c: number }>(
    `SELECT COUNT(*) as c FROM tb_arbol a
     INNER JOIN tb_sitio_seccion ss ON ss.id_ss = a.idSitioSeccion
     LEFT JOIN tb_sitio_tenant st ON st.id_st = ss.idSitioTenant
     WHERE a.tenantId = ${safeTenantId}
       AND CAST(COALESCE(a.habilitado, 0) AS INTEGER) = 1
       AND a.deleted_at IS NULL
       AND (
         CAST(COALESCE(ss.habilitado, 0) AS INTEGER) != 1
         OR st.id_st IS NULL
         OR st.tenantId != ${safeTenantId}
         OR CAST(COALESCE(st.habilitado, 0) AS INTEGER) != 1
       )`
  );
  const integrityErrs: string[] = [];
  if ((treesNoSpecies?.c            ?? 0) > 0) integrityErrs.push(`${treesNoSpecies!.c} árboles sin especie`);
  if ((treesNoSection?.c            ?? 0) > 0) integrityErrs.push(`${treesNoSection!.c} árboles sin sección`);
  if ((stNoSite?.c                  ?? 0) > 0) integrityErrs.push(`${stNoSite!.c} site_tenants sin sitio`);
  if ((treesInvalidSectionTenant?.c ?? 0) > 0) integrityErrs.push(`${treesInvalidSectionTenant!.c} árboles con sección de tenant incorrecto o deshabilitado`);
  if (integrityErrs.length > 0) {
    throw new Error(`Integridad FK incompleta: ${integrityErrs.join(', ')}`);
  }

  // ── D) Counts locales coherentes con la cantidad de árboles ──
  // Solo si hay árboles activos exigimos sitios/secciones (la sección C ya garantiza la consistencia
  // árbol→sección→site_tenant). Un tenant sin árboles activos puede no tener site_tenants todavía.
  const activeTreeCount = await countLocalActiveTrees(safeTenantId);
  if (activeTreeCount > 0) {
    const stCount = expoDb.getFirstSync<{ c: number }>(
      `SELECT COUNT(*) as c FROM tb_sitio_tenant WHERE tenantId = ${safeTenantId} AND CAST(COALESCE(habilitado, 0) AS INTEGER) = 1`
    );
    const ssCount = expoDb.getFirstSync<{ c: number }>(
      `SELECT COUNT(*) as c FROM tb_sitio_seccion ss
       INNER JOIN tb_sitio_tenant st ON ss.idSitioTenant = st.id_st
       WHERE st.tenantId = ${safeTenantId} AND CAST(COALESCE(ss.habilitado, 0) AS INTEGER) = 1`
    );
    if ((stCount?.c ?? 0) === 0) throw new Error('No hay site_tenants locales para este tenant');
    if ((ssCount?.c ?? 0) === 0) throw new Error('No hay site_sections locales para este tenant');
  }
}

export async function preloadTenantLocationsForOffline(
  tenantId: number,
  options: TenantLocationsPreloadOptions = {},
): Promise<number> {
  // "Preparar tenant para campo" vuelve a bajar los árboles completos (no solo los cambiados desde el
  // último pull): es la única acción del usuario que recupera fotos e inconvenientes de árboles ya
  // sincronizados cuando el backend empieza a enviarlos (p. ej. tras desplegar el contrato v14).
  await LocalVersionStore.invalidate('trees');
  const results = await SyncCoordinator.sync(TENANT_PRELOAD_SYNC_RESOURCES, {
    onProgress: options.onSyncProgress,
    throwOnUnavailable: options.failOnSyncError,
  });

  invalidateDashboardCache(tenantId);

  try {
    const failedResult = results.find(result => result.error);
    if (failedResult && options.failOnSyncError) {
      throw new Error(`No se pudo sincronizar ${failedResult.resource}: ${failedResult.error}`);
    }

    const treeVersion = await LocalVersionStore.get(getTenantTreeVersionKey(tenantId));
    if (!treeVersion) {
      throw new Error('No se pudo confirmar la versión local de árboles para este tenant.');
    }

    await validateTenantOfflineSync(tenantId);

    const activeTreeCount = await countLocalActiveTrees(tenantId);
    const dashboardData = await getDashboardDataForTenant(tenantId, { forceRefresh: true });
    const mappableTreeCount = dashboardData.locations.length;

    if (activeTreeCount >= 20 && mappableTreeCount < activeTreeCount * 0.5) {
      throw new Error(
        `La sincronización de árboles quedó incompleta: solo ${mappableTreeCount} de ${activeTreeCount} árboles tienen coordenadas válidas para el mapa offline.`
      );
    }

    return mappableTreeCount;
  } catch (error) {
    // Invalidar versiones del FK chain para forzar full re-sync en el siguiente intento.
    // No borra SQLite ni tablas _local; solo limpia claves en AsyncStorage.
    await LocalVersionStore.invalidateResources([
      'families', 'species', 'sites', 'site_tenants', 'site_sections', 'trees',
    ]);
    throw error;
  }
}

const toLocation = (lat: unknown, lng: unknown): { lat: number; lng: number } | null => {
  const latNum = Number(String(lat ?? '').replace(',', '.'));
  const lngNum = Number(String(lng ?? '').replace(',', '.'));
  // (0, 0) es el "sin dato" del backend (`parseFloat(...) || 0`), no una posición real.
  return isValidCoordinate(latNum, lngNum) && (latNum !== 0 || lngNum !== 0) ? { lat: latNum, lng: lngNum } : null;
};

/** Posición del árbol en el espejo (tb_caracteristica meta 2 = lng, 3 = lat). */
const getMirrorLocation = async (id: string): Promise<{ lat: number; lng: number } | null> => {
  try {
    const rows = await getDb()
      .select({ meta: tb_caracteristica.idMetaCaracteristica, valor: tb_caracteristica.valor })
      .from(tb_caracteristica)
      .where(and(
        eq(tb_caracteristica.idArbol, id),
        inArray(tb_caracteristica.idMetaCaracteristica, LOCATION_META_IDS),
        sql`COALESCE(${tb_caracteristica.habilitado}, 1) = 1`,
      ));
    const lat = rows.find(r => r.meta === 3)?.valor;
    const lng = rows.find(r => r.meta === 2)?.valor;
    return toLocation(lat, lng);
  } catch {
    return null;
  }
};

/**
 * Posición de un árbol conocida en el teléfono: espejo (tb_caracteristica) o borrador local
 * (`local:<id_a>`, JSON de características). Para centrar el mapa cuando el servidor no devolvió
 * coordenadas (la proyección pública de /feature no las incluye).
 */
export async function fetchTreeLocationById(id: string): Promise<{ lat: number; lng: number } | null> {
  if (id.startsWith('local:')) {
    try {
      const rows = await getDb()
        .select({ contenido: tb_caracteristica_local.contenido })
        .from(tb_caracteristica_local)
        .where(eq(tb_caracteristica_local.idArbol, id.slice(6)))
        .limit(1);
      const features = rows[0]?.contenido ? (JSON.parse(rows[0].contenido) as Record<string, unknown>) : null;
      return features ? toLocation(features.lat, features.lng) : null;
    } catch {
      return null;
    }
  }
  return getMirrorLocation(id);
}

/**
 * Obtiene el detalle de un árbol desde la base de datos local.
 */
export async function fetchLocalTreeDetailById(id: string): Promise<TransformedTreeDetail | null> {
  try {
    const treeResult = await getDb()
      .select({
        id: tb_arbol.id_a,
        code: tb_arbol.codigo,
        specieName: tb_especie.nombre_cientifico,
        familyName: tb_familia.nombre,
        siteName: tb_sitio.nombre,
        siteSection: tb_sitio_seccion.nombre,
        commonName: tb_pseudonimo.nombre_comun,
        biomasaCalculada: tb_arbol.biomasaCalculada,
        biomasaValida: tb_arbol.biomasaValida,
      })
      .from(tb_arbol)
      .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio_seccion, eq(tb_arbol.idSitioSeccion, tb_sitio_seccion.id_ss))
      .leftJoin(tb_sitio_tenant, eq(tb_sitio_seccion.idSitioTenant, tb_sitio_tenant.id_st))
      .leftJoin(tb_sitio, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
      .leftJoin(tb_pseudonimo, eq(tb_especie.id_e, tb_pseudonimo.idEspecie))
      .where(eq(tb_arbol.id_a, id));

    if (!treeResult || treeResult.length === 0) return null;

    const tree = treeResult[0];

    // Fetch characteristics
    const characteristics = await getDb()
      .select()
      .from(tb_caracteristica)
      .where(and(
        eq(tb_caracteristica.idArbol, id),
        eq(tb_caracteristica.habilitado, true)
      ));

    const getCharValue = (metaId: number) => {
      const char = characteristics.find(c => c.idMetaCaracteristica === metaId);
      return char ? char.valor : null;
    };

    const dap = getCharValue(META_IDS.DAP);
    const ht = getCharValue(META_IDS.HT);
    const carbon = estimateCarbon(tree.biomasaCalculada, tree.biomasaValida);

    // Fetch inconveniences
    const inconveniences = await getDb()
      .select({
        name: tb_tipo_categoria.descripcion
      })
      .from(tb_inconveniente)
      .innerJoin(tb_tipo_categoria, eq(tb_inconveniente.idTipoCategoria, tb_tipo_categoria.id_ctgT))
      .where(and(
        eq(tb_inconveniente.idArbol, id),
        eq(tb_inconveniente.habilitado, true)
      ));

    const diseaseCount = inconveniences.filter(i => i.name === 'Presencia de enfermedades').length;
    const pestCount = inconveniences.filter(i => i.name === 'Presencia de plagas').length;
    const physicalProblemCount = inconveniences.filter(i => i.name === 'Problemas físicos').length;
    const hasRisks = inconveniences.some(i => i.name === 'Riesgos potenciales');

    return {
      properties: {
        id: tree.id,
        code: tree.code || '',
        specie: {
          commonName: tree.commonName || 'N/A',
          scientificName: tree.specieName || '',
          family: tree.familyName || 'N/A',
        },
        site: {
          name: tree.siteName || 'N/A',
          section: tree.siteSection || 'N/A',
        },
        diameter: dap ? `${dap} cm` : 'Sin estimar',
        totalHeight: ht ? `${ht} m` : 'Sin estimar',
        carbonStored: formatKg(carbon?.carbonKg),
        carbon,
        location: toLocation(getCharValue(3), getCharValue(2)),
        health: {
          disease: diseaseCount,
          pest: pestCount,
          physicalProblem: physicalProblemCount,
          risks: hasRisks ? 'B' : '',
        },
      },
    };
  } catch (error) {
    console.error('Error fetching local tree detail:', error);
    return null;
  }
}

async function fetchLocalDraftDetailById(localId: string): Promise<TransformedTreeDetail | null> {
  try {
    const rows = await getDb()
      .select({
        id_a: tb_arbol_local.id_a,
        codigo: tb_arbol_local.codigo,
        nombre_comun: tb_arbol_local.nombre_comun,
        especie_nombre: tb_arbol_local.especie_nombre,
        familia_nombre: tb_arbol_local.familia_nombre,
        specieName: tb_especie.nombre_cientifico,
        familyName: tb_familia.nombre,
        siteName: tb_sitio_local.nombre,
        siteSection: tb_sitio_local.seccion,
      })
      .from(tb_arbol_local)
      .leftJoin(tb_especie, eq(tb_arbol_local.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
      .where(eq(tb_arbol_local.id_a, localId));

    if (!rows || rows.length === 0) return null;
    const tree = rows[0];

    const charRows = await getDb()
      .select({ contenido: tb_caracteristica_local.contenido })
      .from(tb_caracteristica_local)
      .where(and(
        eq(tb_caracteristica_local.idArbol, localId),
        eq(tb_caracteristica_local.habilitado, true)
      ));

    let dap: string | null = null;
    let ht: string | null = null;
    let draftLocation: { lat: number; lng: number } | null = null;
    if (charRows.length > 0) {
      try {
        const features = JSON.parse(charRows[0].contenido) as Record<string, unknown>;
        dap = typeof features.dap === 'string' && features.dap.trim() ? features.dap : null;
        ht = typeof features.ht === 'string' && features.ht.trim() ? features.ht : null;
        draftLocation = toLocation(features.lat, features.lng);
      } catch {
        // JSON local malformado: se conserva el resto del detalle.
      }
    }

    const inconvRows = await getDb()
      .select({ contenido: tb_inconveniente_local.contenido })
      .from(tb_inconveniente_local)
      .where(and(
        eq(tb_inconveniente_local.idArbol, localId),
        eq(tb_inconveniente_local.habilitado, true)
      ));

    let diseaseCount = 0;
    let pestCount = 0;
    let physicalProblemCount = 0;
    let hasRisks = false;
    if (inconvRows.length > 0) {
      try {
        const health = JSON.parse(inconvRows[0].contenido) as Record<string, unknown>;
        diseaseCount = health.enfermedades ? 1 : 0;
        pestCount = health.plagas ? 1 : 0;
        physicalProblemCount = health.problemasFisicos ? 1 : 0;
        hasRisks = Boolean(
          health.rsgoCaida ||
          health.rsgoAfeccionConstr ||
          health.rsgoInterfCirculacion ||
          health.rsgoRedesElectricas ||
          health.rsgoInfraestructura ||
          health.riesgoOtros
        );
      } catch {
        // JSON local malformado: se conserva el resto del detalle.
      }
    }

    return {
      properties: {
        id: `local:${tree.id_a}`,
        code: tree.codigo || '',
        specie: {
          commonName: tree.nombre_comun || 'N/A',
          scientificName: tree.specieName || tree.especie_nombre || '',
          family: tree.familyName || tree.familia_nombre || 'N/A',
        },
        site: {
          name: tree.siteName || 'N/A',
          section: tree.siteSection || 'N/A',
        },
        diameter: dap ? `${dap} cm` : 'Sin estimar',
        totalHeight: ht ? `${ht} m` : 'Sin estimar',
        // La biomasa la calcula el servidor al sincronizar: un borrador local aún no la tiene.
        carbonStored: 'Sin estimar',
        carbon: null,
        location: draftLocation,
        health: {
          disease: diseaseCount,
          pest: pestCount,
          physicalProblem: physicalProblemCount,
          risks: hasRisks ? 'B' : '',
        },
      },
    };
  } catch (error) {
    console.error('Error fetching local draft detail:', error);
    return null;
  }
}

/**
 * Obtiene la información detallada de un árbol por su ID y la transforma.
 * Devuelve un objeto con la respuesta transformada o null si falla.
 */
export async function fetchTreeDetailById(id: string): Promise<TransformedTreeDetail | null> {
  // Marcadores de borradores locales (`local:<id_a>`): resolver el detalle desde tb_arbol_local, antes
  // de intentar el servidor (un id con prefijo `local:` no existe en /feature y daría 404).
  if (id.startsWith('local:')) {
    return fetchLocalDraftDetailById(id.slice(6));
  }

  const [netState, publicMode, token] = await Promise.all([
    NetInfo.fetch(),
    StorageService.getPublicMode(),
    StorageService.getToken(),
  ]);

  // Correcciones por aplicar: solo para usuarios logueados. getServerTreeRegistrationById ya filtra a
  // árboles 'en_revision' (devuelve null en otro caso) leyendo del espejo local tb_arbol (offline-first).
  const registration = publicMode ? null : await getServerTreeRegistrationById(id);
  const corrections = (registration?.observacionesRevision ?? []).map(o => ({ id: o.id, texto: o.texto }));

  if (netState.isConnected) {
    try {
      // Con sesión se pide la ficha completa: las cuentas con asignación activa ven también los árboles
      // de tenants privados. Si la API responde 403 detailNotAllowed (sin asignación al tenant del
      // árbol) se vuelve a pedir sin token: llega la proyección pública (`_accessRestricted: true`) y
      // la ficha se muestra con el aviso en lugar de un error. En modo evento se pide siempre público.
      let accessRestricted = false;
      const sessionHeaders = token && !publicMode ? { Authorization: `Bearer ${token}` } : null;
      let response = await fetch(API_CONFIG.TREE.FEATURE_GET(id), sessionHeaders ? { headers: sessionHeaders } : undefined);
      if (!response.ok && sessionHeaders) {
        const errorBody = await response.json().catch(() => null);
        handleAccountDisabledResponse(response.status, errorBody);
        if (response.status === 403) {
          accessRestricted = true;
          response = await fetch(API_CONFIG.TREE.FEATURE_GET(id));
        }
      }
      if (response.ok) {
        const rawData: RawTreeDetailResponse = await response.json();
        const properties = rawData.properties;

        if (!properties?.id && !properties?.code) {
          throw new Error('tree_not_found_on_server');
        }
        if (properties._accessRestricted === true) accessRestricted = true;

        const attributes = properties.attributes ?? [];
        const inconveniences = properties.inconveniences ?? [];
        const pseudonyms = properties.specie?.pseudonym ?? [];

        // Extraer Diámetro y Altura total de 'attributes'
        const diameterAttr = attributes.find(attr => attr.metaFeature.key === 'dap');
        const totalHeightAttr = attributes.find(attr => attr.metaFeature.key === 'ht');

        // Contar ocurrencias para salud
        const diseaseCount = inconveniences.filter(inc => inc.name === 'Presencia de enfermedades').length;
        const pestCount = inconveniences.filter(inc => inc.name === 'Presencia de plagas').length;
        const physicalProblemCount = inconveniences.filter(inc => inc.name === 'Problemas físicos').length;

        const hasRisks = inconveniences.some(inc => inc.name === 'Riesgos potenciales');
        const risksValue = hasRisks ? 'B' : '';
        // `carbon.value` es la biomasa válida (kg/árbol); el carbono se deriva con el factor IPCC.
        const carbon = estimateCarbon(properties.carbon?.value);
        const attrValue = (...keys: string[]) => attributes.find(attr => keys.includes(attr.metaFeature?.key))?.value;
        const location = toLocation(attrValue('latY', 'latitud', 'lat'), attrValue('longX', 'longitud', 'lng'))
          ?? await getMirrorLocation(id);

        return {
          properties: {
            id: properties.id || id,
            code: properties.code || properties.id || id,
            specie: {
              commonName: pseudonyms.length > 0 ? pseudonyms[0].name : 'N/A',
              scientificName: `${properties.specie?.name || ''} ${properties.specie?.classifier || ''}`.trim(),
              family: properties.specie?.family?.name || 'N/A',
            },
            site: {
              name: properties.site?.name || 'N/A',
              section: properties.site?.section || 'N/A',
            },
            diameter: diameterAttr ? `${diameterAttr.value} ${diameterAttr.metaFeature.u_medida}` : 'Sin estimar',
            totalHeight: totalHeightAttr ? `${totalHeightAttr.value} ${totalHeightAttr.metaFeature.u_medida}` : 'Sin estimar',
            carbonStored: formatKg(carbon?.carbonKg),
            carbon,
            location,
            health: {
              disease: diseaseCount,
              pest: pestCount,
              physicalProblem: physicalProblemCount,
              risks: risksValue,
            },
            corrections,
            accessRestricted,
          },
        };
      }
    } catch (error) {
      console.warn('No se pudo obtener detalle desde API:', error);
    }
  }

  if (publicMode) return null;

  const local = await fetchLocalTreeDetailById(id);
  if (local) local.properties.corrections = corrections;
  return local;
}

export interface LocalDraftStats {
  totalTrees: number;
  aliveTrees: number;
  deadTrees: number;
  verifiedTrees: number;
  unverifiedTrees: number;
  speciesCounts: Record<string, number>;
}

const emptyLocalDraftStats = (): LocalDraftStats => ({
  totalTrees: 0,
  aliveTrees: 0,
  deadTrees: 0,
  verifiedTrees: 0,
  unverifiedTrees: 0,
  speciesCounts: {},
});

/**
 * Computa estadísticas de árboles en tb_arbol_local para augmentar el dashboard.
 * Incluye todos los árboles habilitados (sincronizados o no) para el tenant.
 */
export async function fetchLocalDraftStats(tenantId: number | null): Promise<LocalDraftStats> {
  if (!tenantId) return emptyLocalDraftStats();
  try {
    const rows = await getDb()
      .select({
        vivo: tb_arbol_local.vivo,
        arbolVerificado: tb_arbol_local.arbolVerificado,
        especie_nombre: tb_arbol_local.especie_nombre,
        speciesName: tb_especie.nombre_cientifico,
      })
      .from(tb_arbol_local)
      .leftJoin(tb_especie, eq(tb_arbol_local.idEspecie, tb_especie.id_e))
      .where(
        and(
          eq(tb_arbol_local.tenantId, tenantId),
          eq(tb_arbol_local.habilitado, true),
        )
      );

    const speciesCounts = rows.reduce<Record<string, number>>((acc, row) => {
      const key = row.speciesName || row.especie_nombre || 'Sin especie';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    const aliveTrees = rows.filter(r => isEnabledBool(r.vivo)).length;
    const verifiedTrees = rows.filter(r => isEnabledBool(r.arbolVerificado)).length;

    return {
      totalTrees: rows.length,
      aliveTrees,
      deadTrees: rows.length - aliveTrees,
      verifiedTrees,
      unverifiedTrees: rows.length - verifiedTrees,
      speciesCounts,
    };
  } catch {
    return emptyLocalDraftStats();
  }
}

/**
 * Obtiene ubicaciones de árboles registrados localmente (no sincronizados) para mostrar en el mapa.
 * Lee desde tb_arbol_local + tb_caracteristica_local (JSON con lat/lng).
 */
export async function fetchLocalDraftLocations(tenantId: number | null): Promise<TreeLocation[]> {
  if (!tenantId) return [];

  try {
    const todayKey = new Date().toLocaleDateString('en-CA');

    const rows = await getDb()
      .select({
        id_a: tb_arbol_local.id_a,
        codigo: tb_arbol_local.codigo,
        arbolVerificado: tb_arbol_local.arbolVerificado,
        fechaRegistro: tb_arbol_local.fechaRegistro,
        syncStatus: tb_arbol_local.syncStatus,
        remoteTreeId: tb_arbol_local.remoteTreeId,
        // ¿Existe ya el espejo (tb_arbol) de esta fila synced? Una fila 'synced' solo se cede al espejo
        // cuando éste realmente la contiene; mientras tanto el marcador local es la única fuente y debe
        // pintarse (si no, el árbol recién registrado desaparece del mapa hasta el próximo full sync).
        // CAST por afinidad TEXT/INTEGER de tenantId creado en runtime.
        mirrorExists: sql<number>`CASE WHEN EXISTS (SELECT 1 FROM tb_arbol a WHERE a.id_a = ${tb_arbol_local.remoteTreeId} AND CAST(a.tenantId AS INTEGER) = ${tenantId}) THEN 1 ELSE 0 END`,
        featuresJson: tb_caracteristica_local.contenido,
      })
      .from(tb_arbol_local)
      .leftJoin(
        tb_caracteristica_local,
        eq(tb_arbol_local.id_a, tb_caracteristica_local.idArbol)
      )
      .where(
        and(
          eq(tb_arbol_local.tenantId, tenantId),
          eq(tb_arbol_local.habilitado, true),
        )
      );

    return rows.reduce<TreeLocation[]>((acc, row) => {
      try {
        const features = row.featuresJson
          ? (JSON.parse(row.featuresJson) as { lat?: string; lng?: string })
          : null;
        const lat = Number(features?.lat);
        const lng = Number(features?.lng);
        if (!isValidCoordinate(lat, lng)) return acc;

        // Fila 'synced' cuyo espejo (tb_arbol) ya existe: se omite porque el mirror la pinta como
        // fuente autoritativa (evita marcador duplicado tras el full sync). Las pendientes y las
        // 'synced' sin espejo todavía sí las pinta el marcador local.
        if (row.syncStatus === 'synced' && Number(row.mirrorExists) === 1) return acc;

        acc.push({
          id: `local:${row.id_a}`,
          code: row.codigo || '',
          treeVerified: isEnabledBool(row.arbolVerificado),
          remoteTreeId: row.remoteTreeId ?? null,
          lat,
          lng,
          isLocalDraft: true,
          isNewRegistration: row.fechaRegistro
            ? String(row.fechaRegistro).slice(0, 10) === todayKey
            : true,
        });
      } catch {
        // fila con JSON malformado, se ignora
      }
      return acc;
    }, []);
  } catch {
    return [];
  }
}

// Estados que representan un REGISTRO NUEVO finalizado (no edición/adopción). `null` cubre filas
// legacy sin syncStatus. `pending_update` queda fuera a propósito (es edición, no registro nuevo).
const REGISTER_NEW_FINALIZED_STATUSES = new Set<string>(['pending_full', 'pending_photos', 'synced']);

/**
 * Ubicaciones locales del tenant para el mapa del REGISTRO. A diferencia de `fetchLocalDraftLocations`
 * (que usa el mapa de Inicio y resalta TODOS los de hoy), aquí se resalta en verde SOLO el ÚLTIMO
 * registro nuevo finalizado — para que el mapa coincida con la leyenda "Último registro" (singular).
 * El resto de filas locales se pintan como borrador (gris). Preserva el guard `mirrorExists`: una
 * fila 'synced' cuyo espejo (tb_arbol) ya existe se omite (la pinta el marcador autoritativo).
 *
 * "Último" = primera fila nueva-finalizada (pending_full/pending_photos/synced o legacy null, SIN
 * adopción/corrección) por `fechaRegistro` desc. Excluye ediciones, adopciones y `pending_update`.
 */
export async function fetchRegisterLocalTreeLocations(
  tenantId: number | null,
): Promise<TreeLocation[]> {
  if (!tenantId) return [];

  try {
    const rows = await getDb()
      .select({
        id_a: tb_arbol_local.id_a,
        codigo: tb_arbol_local.codigo,
        arbolVerificado: tb_arbol_local.arbolVerificado,
        fechaRegistro: tb_arbol_local.fechaRegistro,
        syncStatus: tb_arbol_local.syncStatus,
        remoteTreeId: tb_arbol_local.remoteTreeId,
        eventId: tb_arbol_local.eventId,
        // 1 si NO es edición/adopción. CAST por afinidad TEXT/INTEGER de columnas creadas en runtime.
        adoptionOff: sql<number>`CASE WHEN CAST(COALESCE(${tb_arbol_local.fromCorrection}, 0) AS INTEGER) = 0 AND CAST(COALESCE(${tb_arbol_local.adoptedForEdit}, 0) AS INTEGER) = 0 THEN 1 ELSE 0 END`,
        // ¿Ya existe el espejo (tb_arbol) de esta fila synced? (mismo guard que fetchLocalDraftLocations).
        mirrorExists: sql<number>`CASE WHEN EXISTS (SELECT 1 FROM tb_arbol a WHERE a.id_a = ${tb_arbol_local.remoteTreeId} AND CAST(a.tenantId AS INTEGER) = ${tenantId}) THEN 1 ELSE 0 END`,
        featuresJson: tb_caracteristica_local.contenido,
      })
      .from(tb_arbol_local)
      .leftJoin(
        tb_caracteristica_local,
        eq(tb_arbol_local.id_a, tb_caracteristica_local.idArbol)
      )
      .where(
        and(
          eq(tb_arbol_local.tenantId, tenantId),
          // CAST por afinidad TEXT/INTEGER de habilitado creado en runtime.
          sql`CAST(COALESCE(${tb_arbol_local.habilitado}, 1) AS INTEGER) = 1`,
        )
      )
      // Orden determinista: la primera fila nueva-finalizada en este orden es la "más reciente".
      .orderBy(desc(tb_arbol_local.fechaRegistro), desc(tb_arbol_local.idInterno));

    const locations: TreeLocation[] = [];
    const seen = new Set<string>();
    let lastFinishedAssigned = false;

    for (const row of rows) {
      try {
        const features = row.featuresJson
          ? (JSON.parse(row.featuresJson) as { lat?: string; lng?: string })
          : null;
        const lat = Number(features?.lat);
        const lng = Number(features?.lng);
        if (!isValidCoordinate(lat, lng)) continue;

        // Fila 'synced' con espejo existente: la pinta el marcador autoritativo (evita duplicado).
        if (row.syncStatus === 'synced' && Number(row.mirrorExists) === 1) continue;

        // Dedupe DESPUÉS de validar coords: una fila duplicada con JSON malo no bloquea una válida.
        if (seen.has(row.id_a)) continue;
        seen.add(row.id_a);

        const location: TreeLocation = {
          id: `local:${row.id_a}`,
          code: row.codigo || '',
          treeVerified: isEnabledBool(row.arbolVerificado),
          eventId: row.eventId ?? null,
          lat,
          lng,
          // Por defecto, marcador de borrador (gris). El único "último" se resalta abajo.
          isLocalDraft: true,
        };

        const isNewFinalized =
          (row.syncStatus == null || REGISTER_NEW_FINALIZED_STATUSES.has(row.syncStatus)) &&
          Number(row.adoptionOff) === 1;
        if (isNewFinalized && !lastFinishedAssigned) {
          location.isNewRegistration = true; // verde (resaltado): el registro nuevo más reciente
          lastFinishedAssigned = true;
        }

        locations.push(location);
      } catch {
        // fila con JSON malformado, se ignora
      }
    }

    return locations;
  } catch {
    return [];
  }
}
