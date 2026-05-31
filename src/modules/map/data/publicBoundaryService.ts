import NetInfo from '@react-native-community/netinfo';

import { API_CONFIG } from '@config/apiConfig';

type GeoJsonLike = Record<string, any>;

interface BoundaryRequest {
  cantonSlug?: string | null;
  tenantSlug?: string | null;
}

const boundaryMemoryCache = new Map<string, GeoJsonLike | null>();

const isGeoJson = (value: unknown): value is GeoJsonLike =>
  Boolean(value) &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  typeof (value as any).type === 'string';

const fetchGeoJson = async (url: string): Promise<GeoJsonLike | null> => {
  let response: Response;

  try {
    response = await fetch(url);
  } catch (error: any) {
    throw new Error(
      `Network request failed. URL: ${url}. ` +
      `Si usa Android con backend local, confirme adb reverse tcp:4000 tcp:4000 o use la IP LAN/HTTPS. ` +
      `Detalle: ${error?.message ?? error}`
    );
  }

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`No se pudo cargar boundary: HTTP ${response.status}`);
  }

  const payload = await response.json();
  if ((payload as any)?.es_generico) return null;
  return isGeoJson(payload) ? payload : null;
};

const getCachedBoundary = async (
  cacheKey: string,
  url: string,
): Promise<GeoJsonLike | null> => {
  if (boundaryMemoryCache.has(cacheKey)) {
    return boundaryMemoryCache.get(cacheKey) ?? null;
  }

  const geoJson = await fetchGeoJson(url);
  boundaryMemoryCache.set(cacheKey, geoJson);
  return geoJson;
};

export const PublicBoundaryService = {
  async fetchBoundary({ cantonSlug, tenantSlug }: BoundaryRequest): Promise<GeoJsonLike | null> {
    const state = await NetInfo.fetch();
    const online = Boolean(state.isConnected) && state.isInternetReachable !== false;

    if (!online) {
      throw new Error('Sin conexión para cargar el límite del mapa.');
    }

    if (tenantSlug) {
      const tenantBoundary = await getCachedBoundary(
        `tenant:${tenantSlug}`,
        API_CONFIG.TENANT.BOUNDARY(tenantSlug),
      );
      if (tenantBoundary) return tenantBoundary;
    }

    if (!cantonSlug) return null;

    return getCachedBoundary(
      `canton:${cantonSlug}`,
      API_CONFIG.GEO.CANTON_BOUNDARY(cantonSlug),
    );
  },

  clearCache(): void {
    boundaryMemoryCache.clear();
  },
};
