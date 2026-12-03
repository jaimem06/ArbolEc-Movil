import NetInfo from '@react-native-community/netinfo';
import { InteractionManager } from 'react-native';

import { and, eq } from 'drizzle-orm';

import { API_CONFIG } from '@config/apiConfig';
import { getDb } from '@modules/database/config';
import { tb_public_tree_location_cache } from '@db/schema/publicCache';
import type { DashboardData, DashboardMeta, TreeLocation } from '@utils/mapService';

interface PublicLocationParams {
  tenantSlug?: string | null;
  cantonSlug?: string | null;
}

interface PublicLocationFetchOptions {
  forceRefresh?: boolean;
}

interface PublicLocationFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    id?: string;
    code?: string | null;
    treeVerified?: boolean | number | null;
    tenantSlug?: string | null;
  };
}

interface PublicLocationsResponse {
  locations?: {
    meta?: Partial<DashboardMeta>;
    features?: PublicLocationFeature[];
  };
}

const PUBLIC_CACHE_TTL_MS = 2 * 60 * 1000;
const INSERT_CHUNK_SIZE = 500;
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 700;
const RETRYABLE_HTTP_STATUS = new Set([408, 429]);

const memoryCache = new Map<string, {
  data: DashboardData;
  updatedAt: number;
}>();

const isValidCoordinate = (lat: unknown, lng: unknown): boolean => {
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

const buildScope = (params: PublicLocationParams): string => {
  if (params.tenantSlug) return `tenant:${params.tenantSlug}`;
  if (params.cantonSlug) return `canton:${params.cantonSlug}`;
  return 'public:all';
};

const buildUrl = (params: PublicLocationParams): string => {
  const query = new URLSearchParams();
  if (params.cantonSlug) query.set('canton', params.cantonSlug);
  if (params.tenantSlug) query.set('tenant', params.tenantSlug);

  const qs = query.toString();
  return qs ? `${API_CONFIG.TREE.LOCATIONS}?${qs}` : API_CONFIG.TREE.LOCATIONS;
};

const sleep = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));

const toTreeLocations = (features: PublicLocationFeature[] = []): TreeLocation[] =>
  features.reduce<TreeLocation[]>((acc, feature) => {
    const [lng, lat] = feature.geometry?.coordinates ?? [];
    if (!isValidCoordinate(lat, lng) || !feature.properties?.id) return acc;

    acc.push({
      id: String(feature.properties.id),
      code: feature.properties.code ?? '',
      treeVerified: feature.properties.treeVerified === true || feature.properties.treeVerified === 1,
      lat: Number(lat),
      lng: Number(lng),
    });

    return acc;
  }, []);

const buildMeta = (
  remoteMeta: Partial<DashboardMeta> | undefined,
  locations: TreeLocation[],
): DashboardMeta => ({
  generatedAt: remoteMeta?.generatedAt ?? new Date().toISOString(),
  totalTrees: Number(remoteMeta?.totalTrees ?? locations.length),
  totalSpecies: Number(remoteMeta?.totalSpecies ?? 0),
  aliveTrees: Number(remoteMeta?.aliveTrees ?? locations.length),
  deadTrees: Number(remoteMeta?.deadTrees ?? 0),
  verifiedTrees: Number(remoteMeta?.verifiedTrees ?? locations.filter(item => item.treeVerified).length),
  unverifiedTrees: Number(remoteMeta?.unverifiedTrees ?? locations.filter(item => !item.treeVerified).length),
  totalBiomass: String(remoteMeta?.totalBiomass ?? '0.00'),
  averageBiomass: String(remoteMeta?.averageBiomass ?? '0.00'),
  treesWithBiomass: Number(remoteMeta?.treesWithBiomass ?? 0),
  speciesCounts: remoteMeta?.speciesCounts ?? {},
});

const fetchJsonWithRetry = async <T>(
  url: string,
  headers: Record<string, string>,
): Promise<T> => {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      let response: Response;
      try {
        response = await fetch(url, { headers });
      } catch (error: any) {
        throw new Error(
          `Network request failed. URL: ${url}. ` +
          `Si usa Android con backend local, confirme adb reverse tcp:4000 tcp:4000 o use la IP LAN/HTTPS. ` +
          `Detalle: ${error?.message ?? error}`
        );
      }
      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        (error as any).retryable = response.status >= 500 || RETRYABLE_HTTP_STATUS.has(response.status);
        throw error;
      }
      return await response.json() as T;
    } catch (error: any) {
      lastError = error;
      if (error?.retryable === false || attempt === MAX_RETRIES) {
        throw error;
      }
      await sleep(RETRY_DELAY_MS * attempt);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('No se pudo cargar información pública.');
};

const fetchLegacyPublicLocations = async (
  params: PublicLocationParams,
): Promise<DashboardData> => {
  const data = await fetchJsonWithRetry<PublicLocationsResponse>(
    buildUrl(params),
    {},
  );
  const locations = toTreeLocations(data.locations?.features);

  return {
    locations,
    meta: buildMeta(data.locations?.meta, locations),
  };
};

const persistCacheInBackground = async (
  scope: string,
  locations: TreeLocation[],
  tenantSlug?: string | null,
): Promise<void> => {
  if (locations.length === 0) return;

  const fetchedAt = new Date().toISOString();

  await getDb().transaction(async (tx) => {
    await tx
      .delete(tb_public_tree_location_cache)
      .where(eq(tb_public_tree_location_cache.cacheScope, scope));

    for (let i = 0; i < locations.length; i += INSERT_CHUNK_SIZE) {
      const chunk = locations.slice(i, i + INSERT_CHUNK_SIZE);
      await tx.insert(tb_public_tree_location_cache).values(
        chunk.map(location => ({
          cacheKey: `${scope}:${location.id}`,
          cacheScope: scope,
          treeId: location.id,
          code: location.code,
          treeVerified: location.treeVerified,
          lat: location.lat,
          lng: location.lng,
          tenantSlug: tenantSlug ?? null,
          fetchedAt,
        }))
      );
    }
  });
};

const scheduleCachePersist = (
  scope: string,
  locations: TreeLocation[],
  tenantSlug?: string | null,
): void => {
  // Tras las interacciones + 500ms: el INSERT por chunks arrancaba en el siguiente tick, en pleno
  // montaje de Mapbox, y producía jank al abrir el mapa público. La persistencia es diferible.
  InteractionManager.runAfterInteractions(() => {
    setTimeout(() => {
      void persistCacheInBackground(scope, locations, tenantSlug).catch((error) => {
        console.warn('[PublicTreeLocationService] No se pudo guardar cache público:', error);
      });
    }, 500);
  });
};

export const PublicTreeLocationService = {
  async fetchDashboardData(
    params: PublicLocationParams,
    options: PublicLocationFetchOptions = {},
  ): Promise<DashboardData> {
    const scope = buildScope(params);
    const netState = await NetInfo.fetch();
    const online = Boolean(netState.isConnected) && netState.isInternetReachable !== false;

    if (!online) {
      memoryCache.delete(scope);
      throw new Error('Necesitas conexión a internet para cargar los árboles públicos.');
    }

    const cached = memoryCache.get(scope);
    if (!options.forceRefresh && cached && Date.now() - cached.updatedAt < PUBLIC_CACHE_TTL_MS) {
      return cached.data;
    }

    const dashboardData = await fetchLegacyPublicLocations(params);

    memoryCache.set(scope, { data: dashboardData, updatedAt: Date.now() });
    scheduleCachePersist(scope, dashboardData.locations, params.tenantSlug);

    return dashboardData;
  },

  async clearCache(params: PublicLocationParams = {}): Promise<void> {
    const scope = buildScope(params);
    memoryCache.delete(scope);
    await getDb()
      .delete(tb_public_tree_location_cache)
      .where(and(eq(tb_public_tree_location_cache.cacheScope, scope)));
  },
};
