import { API_CONFIG } from '../config/apiConfig';
import { db } from '../modules/database/config';
import { tb_arbol, tb_especie, tb_sitio, tb_sitio_seccion, tb_sitio_tenant, tb_caracteristica, tb_inconveniente, tb_tipo_categoria, tb_familia, tb_pseudonimo } from '../db/schema';
import { eq, and, sql } from 'drizzle-orm';
import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StorageService } from './storage';

// Keys for AsyncStorage
const STORAGE_KEYS = {
  DASHBOARD_DATA: 'dashboard_data_cache',
  LOCATIONS_DATA: 'locations_data_cache',
};

const getLocationsCacheKey = (scope: string) =>
  `${STORAGE_KEYS.LOCATIONS_DATA}_${scope}`;

const getDashboardCacheKey = (scope: string) =>
  `${STORAGE_KEYS.DASHBOARD_DATA}_${scope}`;

const resolveActiveTenantId = async (): Promise<number | null> => {
  const selectedTenant = await StorageService.getSelectedTenant();
  if (selectedTenant?.tenantId) return selectedTenant.tenantId;
  return StorageService.getSelectedTenantId();
};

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

const buildLocationsUrl = async (filters?: DashboardFilters): Promise<string> => {
  const selectedTenant = await StorageService.getSelectedTenant();
  const url = new URL(API_CONFIG.TREE.LOCATIONS);

  const hasExplicitTenantFilter = Boolean(filters && hasOwn(filters, 'tenantSlug'));
  const tenantSlug = hasExplicitTenantFilter ? filters?.tenantSlug : selectedTenant?.tenantSlug;
  if (tenantSlug) {
    url.searchParams.set('tenant', tenantSlug);
  }

  if (filters?.cantonSlug) {
    url.searchParams.set('canton', filters.cantonSlug);
  }

  return url.toString();
};

// Interface para la ubicación de un árbol
type TreeLocation = {
  id: string;
  code: string;
  treeVerified: boolean;
  lat: number;
  lng: number;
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
  speciesCounts: Record<string, number>;
}

export interface DashboardData {
  locations: TreeLocation[];
  meta: DashboardMeta | null;
}

// Interface para la respuesta del backend
interface RawTreeDetailResponse {
  properties: {
    id: string;
    code: string;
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
      }>;
      classifier: string;
    };
    site: {
      id: number;
      name: string;
      type: string;
      siteAcronym: string;
      section: string;
      parish: any;
    };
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
    }>;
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
    }>;
  };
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
  };
}

const META_IDS = {
  DAP: 5,
  HT: 6,
};

/**
 * Obtiene todas las ubicaciones de árboles.
 * Prioriza SERVER si hay internet, sino LOCAL.
 */
export async function fetchTrees(filters?: DashboardFilters): Promise<TreeLocation[]> {
  const [netState, token, tenantIdForCache] = await Promise.all([
    NetInfo.fetch(),
    StorageService.getToken(),
    resolveTenantIdForCache(filters),
  ]);
  const cacheKey = getLocationsCacheKey(`tenant_${tenantIdForCache ?? 'none'}`);

  if (netState.isConnected) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    try {
      const endpoint = await buildLocationsUrl(filters);
      const response = await fetch(endpoint, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Error al obtener ubicaciones: ${response.statusText}`);
      }

      const data = await response.json();
      const features = data?.locations?.features;

      if (Array.isArray(features)) {
        const mappedData = mapFeaturesToLocations(features);
        // Cache for offline use
        await AsyncStorage.setItem(cacheKey, JSON.stringify(mappedData));
        return mappedData;
      }
    } catch (error) {
      clearTimeout(timeoutId);
      console.warn('No se pudo obtener árboles desde API, usando fallback local/cache:', error);
    }
  }

  // Fallback: Local DB
  const localTrees = await fetchLocalTreeLocations(tenantIdForCache);
  if (localTrees.length > 0) return localTrees;

  // Fallback: Cache
  const cached = await AsyncStorage.getItem(cacheKey);
  if (cached) return JSON.parse(cached);

  return [];
}

/**
 * Obtiene datos completos para el Dashboard (Home).
 * Incluye Meta + Locations.
 */
export async function fetchDashboardData(filters?: DashboardFilters): Promise<DashboardData> {
  const [netState, token, tenantIdForCache] = await Promise.all([
    NetInfo.fetch(),
    StorageService.getToken(),
    resolveTenantIdForCache(filters),
  ]);
  const cacheKey = getDashboardCacheKey(`tenant_${tenantIdForCache ?? 'none'}`);
  let dashboardData: DashboardData = { locations: [], meta: null };

  if (netState.isConnected) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    try {
      const endpoint = await buildLocationsUrl(filters);
      const response = await fetch(endpoint, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data = await response.json();
        const features = data?.locations?.features || [];
        const meta = data?.locations?.meta || null;

        const mappedLocations = mapFeaturesToLocations(features);

        dashboardData = {
          locations: mappedLocations,
          meta: meta
        };

        // Update Cache
        await AsyncStorage.setItem(cacheKey, JSON.stringify(dashboardData));
        return dashboardData;
      }
    } catch (error) {
      clearTimeout(timeoutId);
      console.warn('Dashboard API Error:', error);
    }
  }

  // Fallback: Load from Cache
  const cached = await AsyncStorage.getItem(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  // If no cache, try at least getting locations from DB
  const localLocations = await fetchLocalTreeLocations(tenantIdForCache);
  return {
    locations: localLocations,
    meta: null // Cannot generate meta from local DB easily without heavy query
  };
}

function mapFeaturesToLocations(features: any[]): TreeLocation[] {
  return features.map((feature: any) => {
    const { properties, geometry } = feature;
    return {
      id: properties.id,
      code: properties.code,
      treeVerified: properties.treeVerified === "Y",
      lat: geometry.coordinates[1],
      lng: geometry.coordinates[0],
    };
  });
}

/**
 * Obtiene ubicaciones de árboles desde la base de datos local.
 */
export async function fetchLocalTreeLocations(tenantId: number | null): Promise<TreeLocation[]> {
  try {
    const whereClause = tenantId
      ? and(
          eq(tb_arbol.habilitado, true),
          eq(tb_arbol.tenantId, tenantId),
        )
      : eq(tb_arbol.habilitado, true);

    const locations = await db
      .select({
        id_a: tb_arbol.id_a,
        codigo: tb_arbol.codigo,
        arbolVerificado: tb_arbol.arbolVerificado,
        lng: sql<number>`MAX(CASE WHEN ${tb_caracteristica.idMetaCaracteristica} = 2 THEN CAST(${tb_caracteristica.valor} AS REAL) ELSE NULL END)`,
        lat: sql<number>`MAX(CASE WHEN ${tb_caracteristica.idMetaCaracteristica} = 3 THEN CAST(${tb_caracteristica.valor} AS REAL) ELSE NULL END)`,
      })
      .from(tb_arbol)
      .leftJoin(tb_caracteristica, eq(tb_arbol.id_a, tb_caracteristica.idArbol))
      .where(whereClause)
      .groupBy(tb_arbol.id_a, tb_arbol.codigo, tb_arbol.arbolVerificado);

    return locations.map(loc => ({
      id: loc.id_a,
      code: loc.codigo || '',
      treeVerified: !!loc.arbolVerificado,
      lat: loc.lat || 0,
      lng: loc.lng || 0,
    }));
  } catch (error) {
    console.error('Error fetching local tree locations:', error);
    return [];
  }
}

export async function preloadTenantLocationsForOffline(tenantId: number): Promise<number> {
  const [token, selectedTenant] = await Promise.all([
    StorageService.getToken(),
    StorageService.getSelectedTenant(),
  ]);

  if (!token) {
    throw new Error('No se encontró token de autenticación para precarga offline.');
  }

  const url = new URL(API_CONFIG.TREE.LOCATIONS);
  if (selectedTenant?.tenantSlug) {
    url.searchParams.set('tenant', selectedTenant.tenantSlug);
  }

  const response = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const errorBody = await response.text();
    let detailMessage = '';

    if (errorBody) {
      try {
        const parsed = JSON.parse(errorBody);
        detailMessage = parsed?.message || parsed?.error || errorBody;
      } catch {
        detailMessage = errorBody;
      }
    }

    const message = detailMessage
      ? `No se pudo precargar ubicaciones (${response.status}): ${detailMessage}`
      : `No se pudo precargar ubicaciones (${response.status}).`;
    throw new Error(message);
  }

  const data = await response.json();
  const features = data?.locations?.features;
  const mapped = Array.isArray(features) ? mapFeaturesToLocations(features) : [];
  try {
    await AsyncStorage.setItem(getLocationsCacheKey(`tenant_${tenantId}`), JSON.stringify(mapped));
    await AsyncStorage.setItem(
      getDashboardCacheKey(`tenant_${tenantId}`),
      JSON.stringify({ locations: mapped, meta: data?.locations?.meta ?? null })
    );
  } catch (cacheError) {
    // No bloquea la activación/preparación del tenant si el caché local se saturó.
    console.warn('No se pudo guardar caché offline de ubicaciones:', cacheError);
  }

  return mapped.length;
}

/**
 * Obtiene el detalle de un árbol desde la base de datos local.
 */
export async function fetchLocalTreeDetailById(id: string): Promise<TransformedTreeDetail | null> {
  try {
    const treeResult = await db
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
    const characteristics = await db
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
    const inconveniences = await db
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

/**
 * Obtiene la información detallada de un árbol por su ID y la transforma.
 * Devuelve un objeto con la respuesta transformada o null si falla.
 */
export async function fetchTreeDetailById(id: string): Promise<TransformedTreeDetail | null> {
  const netState = await NetInfo.fetch();

  if (netState.isConnected) {
    try {
      const response = await fetch(API_CONFIG.TREE.FEATURE_GET(id));
      if (response.ok) {
        const rawData: RawTreeDetailResponse = await response.json();
        const properties = rawData.properties;

        // Extraer Diámetro y Altura total de 'attributes'
        const diameterAttr = properties.attributes.find(attr => attr.metaFeature.key === 'dap');
        const totalHeightAttr = properties.attributes.find(attr => attr.metaFeature.key === 'ht');

        // Contar ocurrencias para salud
        const diseaseCount = properties.inconveniences.filter(inc => inc.name === 'Presencia de enfermedades').length;
        const pestCount = properties.inconveniences.filter(inc => inc.name === 'Presencia de plagas').length;
        const physicalProblemCount = properties.inconveniences.filter(inc => inc.name === 'Problemas físicos').length;

        const hasRisks = properties.inconveniences.some(inc => inc.name === 'Riesgos potenciales');
        const risksValue = hasRisks ? 'B' : '';

        return {
          properties: {
            id: properties.id,
            code: properties.code,
            specie: {
              commonName: properties.specie.pseudonym.length > 0 ? properties.specie.pseudonym[0].name : 'N/A',
              scientificName: `${properties.specie.name} ${properties.specie.classifier || ''}`.trim(),
              family: properties.specie.family?.name || 'N/A',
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
          },
        };
      }
    } catch (error) {
      console.warn('No se pudo obtener detalle desde API, usando fallback local:', error);
    }
  }

  return await fetchLocalTreeDetailById(id);
}
