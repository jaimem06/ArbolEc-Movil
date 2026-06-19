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
  lat: number;
  lng: number;
  // Estado de revisión del árbol (espejo tb_arbol o tb_arbol_local). Pinta verificado/no
  // verificado/por corregir (en_revision)/corrección aplicada, igual que la web.
  estadoRegistro?: string | null;
  correccionAplicada?: boolean;
  // Borrador incompleto (gris) y único registro nuevo más reciente resaltado (verde).
  isRegisterDraft?: boolean;
  isLastFinished?: boolean;
  remoteTreeId?: string | null;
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
    carbonStored: string;
    health: {
      disease: number;
      pest: number;
      physicalProblem: number;
      risks: string;
    };
    // Correcciones pendientes (observaciones de revisión) del árbol. Solo se llena para usuarios
    // logueados y árboles 'en_revision'; vacío/ausente en modo público o sin correcciones.
    corrections?: { id?: string; texto: string }[];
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
  lng: number | null;
  lat: number | null;
}

const isEnabledBool = (value: unknown): boolean => value === true || value === 1;

const buildTreeWhereClause = (tenantId: number | null) => {
  const activeFilter = and(
    eq(tb_arbol.habilitado, true),
    sql`${tb_arbol.deleted_at} IS NULL`,
  );

  return tenantId
    ? and(activeFilter, eq(tb_arbol.tenantId, tenantId))
    : activeFilter;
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
      lng: sql<number | null>`MAX(CASE WHEN ${tb_caracteristica.idMetaCaracteristica} = 2 THEN CAST(${tb_caracteristica.valor} AS REAL) ELSE NULL END)`,
      lat: sql<number | null>`MAX(CASE WHEN ${tb_caracteristica.idMetaCaracteristica} = 3 THEN CAST(${tb_caracteristica.valor} AS REAL) ELSE NULL END)`,
    })
    .from(tb_arbol)
    .leftJoin(
      tb_caracteristica,
      and(
        eq(tb_arbol.id_a, tb_caracteristica.idArbol),
        inArray(tb_caracteristica.idMetaCaracteristica, LOCATION_META_IDS),
        eq(tb_caracteristica.habilitado, true)
      )
    )
    .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
    .where(buildTreeWhereClause(tenantId))
    .groupBy(
      tb_arbol.id_a,
      tb_arbol.codigo,
      tb_arbol.arbolVerificado,
      tb_arbol.estadoRegistro,
      tb_arbol.correccionAplicadaAt,
      tb_arbol.vivo,
      tb_arbol.biomasaCalculada,
      tb_arbol.biomasaValida,
      tb_especie.nombre_cientifico,
    );

  return rows;
};

const countLocalActiveTrees = async (tenantId: number | null): Promise<number> => {
  const rows = await getDb()
    .select({ total: sql<number>`COUNT(*)` })
    .from(tb_arbol)
    .where(buildTreeWhereClause(tenantId));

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
      lat: Number(row.lat),
      lng: Number(row.lng),
    }));

const buildDashboardMeta = (rows: LocalTreeRow[]): DashboardMeta => {
  const validRows = rows.filter(row => row.lat != null && row.lng != null && isValidCoordinate(row.lat, row.lng));
  const speciesCounts = validRows.reduce<Record<string, number>>((acc, row) => {
    const key = row.speciesName || 'Sin especie';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const aliveTrees = validRows.filter(row => isEnabledBool(row.vivo)).length;
  const verifiedTrees = validRows.filter(row => isEnabledBool(row.arbolVerificado)).length;
  const treesWithBiomass = validRows.filter(row => isEnabledBool(row.biomasaValida) && Number(row.biomasaCalculada) > 0);
  const totalBiomass = treesWithBiomass.reduce((sum, row) => sum + Number(row.biomasaCalculada || 0), 0);

  return {
    generatedAt: new Date().toISOString(),
    totalTrees: validRows.length,
    totalSpecies: Object.keys(speciesCounts).length,
    aliveTrees,
    deadTrees: validRows.length - aliveTrees,
    verifiedTrees,
    unverifiedTrees: validRows.length - verifiedTrees,
    totalBiomass: totalBiomass.toFixed(2),
    averageBiomass: treesWithBiomass.length > 0
      ? (totalBiomass / treesWithBiomass.length).toFixed(2)
      : '0.00',
    treesWithBiomass: treesWithBiomass.length,
    speciesCounts,
  };
};

/**
 * Obtiene todas las ubicaciones de árboles.
 * Usa SQLite como fuente offline-first. El sync mantiene esta tabla actualizada.
 */
export async function fetchTrees(filters?: DashboardFilters): Promise<TreeLocation[]> {
  const dashboardData = await fetchDashboardData(filters);
  const [tenantId, publicMode] = await Promise.all([
    resolveTenantIdForCache(filters),
    StorageService.getPublicMode(),
  ]);

  if (!tenantId || publicMode) {
    return dashboardData.locations;
  }

  const localMarkers = await fetchLocalTreeMarkers(tenantId);
  return mergeTreeLocationsWithLocalMarkers(dashboardData.locations, localMarkers);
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
  // Es global: puede incluir violaciones de otro tenant o tablas ajenas al tenant activo.
  // El bloqueo real está en las queries tenant-scoped de la sección C.
  const fkIssues = expoDb.getAllSync('PRAGMA foreign_key_check');
  if (fkIssues.length > 0) {
    console.warn(
      `[validateTenantOfflineSync] PRAGMA foreign_key_check: ${fkIssues.length} violaciones en la DB (pueden ser ajenas al tenant ${safeTenantId})`
    );
  }

  // ── C) Huérfanos semánticos — deben retornar 0 ──
  const treesNoSpecies = expoDb.getFirstSync<{ c: number }>(
    `SELECT COUNT(*) as c FROM tb_arbol
     WHERE tenantId = ${safeTenantId} AND habilitado = 1 AND deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM tb_especie WHERE id_e = tb_arbol.idEspecie)`
  );
  const treesNoSection = expoDb.getFirstSync<{ c: number }>(
    `SELECT COUNT(*) as c FROM tb_arbol
     WHERE tenantId = ${safeTenantId} AND habilitado = 1 AND deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM tb_sitio_seccion WHERE id_ss = tb_arbol.idSitioSeccion)`
  );
  const stNoSite = expoDb.getFirstSync<{ c: number }>(
    `SELECT COUNT(*) as c FROM tb_sitio_tenant
     WHERE tenantId = ${safeTenantId} AND habilitado = 1
       AND NOT EXISTS (SELECT 1 FROM tb_sitio WHERE id_s = tb_sitio_tenant.idSitio)`
  );
  const treesInvalidSectionTenant = expoDb.getFirstSync<{ c: number }>(
    `SELECT COUNT(*) as c FROM tb_arbol a
     INNER JOIN tb_sitio_seccion ss ON ss.id_ss = a.idSitioSeccion
     LEFT JOIN tb_sitio_tenant st ON st.id_st = ss.idSitioTenant
     WHERE a.tenantId = ${safeTenantId}
       AND a.habilitado = 1
       AND a.deleted_at IS NULL
       AND (
         ss.habilitado != 1
         OR st.id_st IS NULL
         OR st.tenantId != ${safeTenantId}
         OR st.habilitado != 1
       )`
  );
  const integrityErrs: string[] = [];
  if ((treesNoSpecies?.c           ?? 0) > 0) integrityErrs.push(`${treesNoSpecies!.c} árboles sin especie`);
  if ((treesNoSection?.c           ?? 0) > 0) integrityErrs.push(`${treesNoSection!.c} árboles sin sección`);
  if ((stNoSite?.c                 ?? 0) > 0) integrityErrs.push(`${stNoSite!.c} site_tenants sin sitio`);
  if ((treesInvalidSectionTenant?.c ?? 0) > 0) integrityErrs.push(`${treesInvalidSectionTenant!.c} árboles con sección de tenant incorrecto o deshabilitado`);
  if (integrityErrs.length > 0) {
    throw new Error(`Integridad FK incompleta: ${integrityErrs.join(', ')}`);
  }

  // ── D) Counts locales coherentes con la cantidad de árboles ──
  // Un tenant sin árboles activos (recién creado / en re-levantamiento) puede
  // legítimamente no tener site_tenants ni site_sections todavía: no es un error.
  // Solo si hay árboles activos exigimos sitios/secciones presentes; en ese caso
  // la sección C ya garantiza la consistencia árbol→sección→site_tenant.
  // NOTA: manifest.count es GLOBAL (todos los tenants). Cuando el backend confirme
  // manifest per-tenant, reemplazar > 0 por comparación exacta con versión.count.
  const activeTreeCount = await countLocalActiveTrees(safeTenantId);
  if (activeTreeCount > 0) {
    const stCount = expoDb.getFirstSync<{ c: number }>(
      `SELECT COUNT(*) as c FROM tb_sitio_tenant WHERE tenantId = ${safeTenantId} AND habilitado = 1`
    );
    const ssCount = expoDb.getFirstSync<{ c: number }>(
      `SELECT COUNT(*) as c FROM tb_sitio_seccion ss
       INNER JOIN tb_sitio_tenant st ON ss.idSitioTenant = st.id_st
       WHERE st.tenantId = ${safeTenantId} AND ss.habilitado = 1`
    );
    if ((stCount?.c   ?? 0) === 0) throw new Error('No hay site_tenants locales para este tenant');
    if ((ssCount?.c   ?? 0) === 0) throw new Error('No hay site_sections locales para este tenant');
  }
}

export async function preloadTenantLocationsForOffline(
  tenantId: number,
  options: TenantLocationsPreloadOptions = {},
): Promise<number> {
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
        carbonStored: 'Sin estimar',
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
    if (charRows.length > 0) {
      try {
        const features = JSON.parse(charRows[0].contenido) as Record<string, unknown>;
        dap = typeof features.dap === 'string' && features.dap.trim() ? features.dap : null;
        ht = typeof features.ht === 'string' && features.ht.trim() ? features.ht : null;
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
        carbonStored: 'Sin estimar',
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
  if (id.startsWith('local:')) {
    return fetchLocalDraftDetailById(id.slice(6));
  }

  const [netState, publicMode] = await Promise.all([
    NetInfo.fetch(),
    StorageService.getPublicMode(),
  ]);

  // Correcciones por aplicar: solo para usuarios logueados. getServerTreeRegistrationById ya filtra a
  // árboles 'en_revision' (devuelve [] en otro caso) leyendo del espejo local tb_arbol (offline-first).
  const registration = publicMode ? null : await getServerTreeRegistrationById(id);
  const corrections = (registration?.observacionesRevision ?? []).map(o => ({ id: o.id, texto: o.texto }));

  if (netState.isConnected) {
    try {
      const response = await fetch(API_CONFIG.TREE.FEATURE_GET(id));
      if (response.ok) {
        const rawData: RawTreeDetailResponse = await response.json();
        const properties = rawData.properties;

        if (!properties?.code) {
          throw new Error('tree_not_found_on_server');
        }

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

        return {
          properties: {
            id: properties.id || id,
            code: properties.code,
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
            carbonStored: 'Sin estimar',
            health: {
              disease: diseaseCount,
              pest: pestCount,
              physicalProblem: physicalProblemCount,
              risks: risksValue,
            },
            corrections,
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

const DRAFT_SYNC_STATUS = 'pending_draft';

// Estados que representan un REGISTRO NUEVO finalizado (no edición/adopción). `null` cubre filas
// legacy sin syncStatus (mismo criterio que normalizeSyncStatus en myRecordsCount.ts).
const NEW_FINALIZED_STATUSES = new Set<string>(['pending_full', 'pending_photos', 'synced']);

const isNewFinalizedRegistration = (
  syncStatus: string | null,
  adoptionOff: number,
): boolean =>
  (syncStatus == null || NEW_FINALIZED_STATUSES.has(syncStatus)) && adoptionOff === 1;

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

  // Base inventory first (bottom layer), local markers last so the green "Último registro"
  // always wins visually when the same tree also exists in the synced mirror.
  return [...filteredBaseLocations, ...localMarkers];
};

/**
 * Marcadores locales del tenant para el mapa (Inicio y registro). Modelo unificado:
 * - El ÚNICO registro nuevo más reciente (pending_full/pending_photos/synced o legacy null, sin
 *   adopción), por fechaRegistro → verde resaltado (isLastFinished). Solo uno; gana sobre el estado.
 * - Borrador incompleto (syncStatus = pending_draft) → gris (isRegisterDraft).
 * - El resto de filas PENDIENTES de sincronizar (ediciones, adopciones, pending_update, nuevos no
 *   más recientes) → se colorean por su `estadoRegistro` (verificado/no verificado/por corregir/
 *   corrección aplicada). `correccionAplicada` se infiere de `correccionGuardadaAt`.
 * - Las filas YA sincronizadas que NO son el último registro se OMITEN: el espejo tb_arbol es la
 *   fuente autoritativa de su estado (la fila local podría tener un estadoRegistro desactualizado).
 */
export async function fetchLocalTreeMarkers(
  tenantId: number | null,
): Promise<TreeLocation[]> {
  if (!tenantId) return [];

  try {
    const rows = await getDb()
      .select({
        id_a: tb_arbol_local.id_a,
        codigo: tb_arbol_local.codigo,
        arbolVerificado: tb_arbol_local.arbolVerificado,
        estadoRegistro: tb_arbol_local.estadoRegistro,
        correccionGuardadaAt: tb_arbol_local.correccionGuardadaAt,
        fechaRegistro: tb_arbol_local.fechaRegistro,
        syncStatus: tb_arbol_local.syncStatus,
        remoteTreeId: tb_arbol_local.remoteTreeId,
        // CAST por afinidad TEXT/INTEGER de columnas creadas en runtime (igual que adoptionFlagsOffSql).
        adoptionOff: sql<number>`CASE WHEN CAST(COALESCE(${tb_arbol_local.fromCorrection}, 0) AS INTEGER) = 0 AND CAST(COALESCE(${tb_arbol_local.adoptedForEdit}, 0) AS INTEGER) = 0 THEN 1 ELSE 0 END`,
        // ¿Existe ya el espejo (tb_arbol) de esta fila? Mismo patrón correlacionado que getLocalTrees.
        // Una fila 'synced' solo se cede al espejo cuando éste realmente la contiene; mientras tanto
        // el marcador local es la única fuente y debe pintarse (si no, el árbol desaparece del mapa).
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
          // CAST por afinidad TEXT/INTEGER de columnas creadas en runtime.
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

        // Dedupe DESPUÉS de validar coords: una fila duplicada con JSON malo no bloquea una válida.
        if (seen.has(row.id_a)) continue;
        seen.add(row.id_a);

        const base: TreeLocation = {
          id: `local:${row.id_a}`,
          code: row.codigo || '',
          treeVerified: isEnabledBool(row.arbolVerificado),
          estadoRegistro: row.estadoRegistro,
          correccionAplicada: row.correccionGuardadaAt != null,
          remoteTreeId: row.remoteTreeId ?? null,
          lat,
          lng,
        };

        if (row.syncStatus === DRAFT_SYNC_STATUS) {
          // Borrador incompleto: gris, sin importar el estado.
          locations.push({ ...base, isRegisterDraft: true });
        } else if (
          !lastFinishedAssigned &&
          isNewFinalizedRegistration(row.syncStatus, row.adoptionOff)
        ) {
          // Único registro nuevo más reciente (sync o pendiente): verde resaltado.
          locations.push({ ...base, isLastFinished: true });
          lastFinishedAssigned = true;
        } else if (row.syncStatus !== 'synced' || Number(row.mirrorExists) === 0) {
          // Pendientes (no el último), o sincronizadas cuyo espejo (tb_arbol) aún no llegó: se
          // colorean por su estado. El espejo solo se llena en el full sync del tenant; hasta
          // entonces el marcador local es la única fuente del árbol recién registrado.
          locations.push(base);
        }
        // Sincronizadas con espejo ya presente (y que no son el último registro): se omiten porque
        // el espejo tb_arbol es la fuente autoritativa de su estado.
      } catch {
        // fila con JSON malformado, se ignora
      }
    }

    return locations;
  } catch {
    return [];
  }
}
