import { SelectedTenant, StorageService } from '@utils/storage';
import {
  LOJA_BOUNDARY_LAYER_STYLES,
  LOJA_GEOJSON,
  getGeoJsonBounds,
  getGeoJsonCenter,
} from '@utils/lojaGeoConfig';

export { LOJA_BOUNDARY_LAYER_STYLES as TENANT_BOUNDARY_LAYER_STYLES };

type GeoJsonLike = Record<string, any>;

export interface TenantMapConfig {
  tenantId: number | null;
  tenantSlug: string;
  tenantName: string;
  center: [number, number];
  bounds: [[number, number], [number, number]]; // [sw, ne]
  boundaryGeoJson: GeoJsonLike | null;
  mapVersion: string;
  packName: string;
}

const FALLBACK_CENTER = getGeoJsonCenter(LOJA_GEOJSON);
const [fallbackNE, fallbackSW] = getGeoJsonBounds(LOJA_GEOJSON, 0);
const FALLBACK_BOUNDS: [[number, number], [number, number]] = [fallbackSW, fallbackNE];

const toFiniteNumber = (value: unknown): number | null => {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const isLngLatPair = (value: unknown): value is [number, number] => {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    Number.isFinite(value[0]) &&
    typeof value[1] === 'number' &&
    Number.isFinite(value[1])
  );
};

const parseBoundaryGeoJson = (boundary: SelectedTenant['boundaryGeoJson']): GeoJsonLike | null => {
  if (!boundary) return null;
  if (typeof boundary === 'object') return boundary as GeoJsonLike;
  if (typeof boundary !== 'string') return null;
  try {
    const parsed = JSON.parse(boundary);
    return parsed && typeof parsed === 'object' ? (parsed as GeoJsonLike) : null;
  } catch {
    return null;
  }
};

const getBoundsFromBoundary = (boundary: GeoJsonLike | null): [[number, number], [number, number]] | null => {
  if (!boundary) return null;
  try {
    const [ne, sw] = getGeoJsonBounds(boundary as any, 0);
    if (isLngLatPair(sw) && isLngLatPair(ne)) {
      return [sw, ne];
    }
  } catch {
  }
  return null;
};

const getCenterFromBoundary = (boundary: GeoJsonLike | null): [number, number] | null => {
  if (!boundary) return null;
  try {
    const center = getGeoJsonCenter(boundary as any);
    return isLngLatPair(center) ? center : null;
  } catch {
    return null;
  }
};

const normalizeBounds = (
  rawBounds: SelectedTenant['bounds'],
  boundary: GeoJsonLike | null
): [[number, number], [number, number]] => {
  const firstRaw = rawBounds?.[0];
  const secondRaw = rawBounds?.[1];
  const first: [number, number] | null = firstRaw
    ? [toFiniteNumber(firstRaw[0]) ?? NaN, toFiniteNumber(firstRaw[1]) ?? NaN]
    : null;
  const second: [number, number] | null = secondRaw
    ? [toFiniteNumber(secondRaw[0]) ?? NaN, toFiniteNumber(secondRaw[1]) ?? NaN]
    : null;

  if (first && second && isLngLatPair(first) && isLngLatPair(second)) {
    // Normaliza el orden aunque el backend envíe [ne, sw] o coordenadas invertidas.
    const sw: [number, number] = [
      Math.min(first[0], second[0]),
      Math.min(first[1], second[1]),
    ];
    const ne: [number, number] = [
      Math.max(first[0], second[0]),
      Math.max(first[1], second[1]),
    ];
    return [sw, ne];
  }

  return getBoundsFromBoundary(boundary) || FALLBACK_BOUNDS;
};

const normalizeCenter = (
  rawCenter: SelectedTenant['center'],
  boundary: GeoJsonLike | null
): [number, number] => {
  if (rawCenter && rawCenter.length === 2) {
    const lng = toFiniteNumber(rawCenter[0]);
    const lat = toFiniteNumber(rawCenter[1]);
    if (lng !== null && lat !== null) {
      return [lng, lat];
    }
  }
  return getCenterFromBoundary(boundary) || FALLBACK_CENTER;
};

export const getTenantOfflinePackName = (tenantSlug?: string | null, tenantId?: number | null): string => {
  if (tenantSlug && tenantSlug.trim()) {
    const sanitizedSlug = tenantSlug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    return `tenant_${sanitizedSlug}_offline`;
  }
  if (tenantId) return `tenant_${tenantId}_offline`;
  return 'tenant_default_offline';
};

export const getDefaultTenantMapConfig = (): TenantMapConfig => ({
  tenantId: null,
  tenantSlug: 'loja',
  tenantName: 'Loja',
  center: FALLBACK_CENTER,
  bounds: FALLBACK_BOUNDS,
  boundaryGeoJson: LOJA_GEOJSON as unknown as GeoJsonLike,
  mapVersion: 'default-loja',
  packName: getTenantOfflinePackName('loja'),
});

const getLocalBoundaryForTenant = async (tenantId: number): Promise<{
  boundaryGeoJson: GeoJsonLike | null;
  bounds: [[number, number], [number, number]] | null;
} | null> => {
  try {
    const { db } = await import('@modules/database/config');
    const { tb_tenant } = await import('../db/schema/usuario');
    const { tb_canton, tb_canton_tenant } = await import('../db/schema/geografia');
    const { eq, and, desc, asc } = await import('drizzle-orm');

    const tenantRows = await db
      .select({
        boundary_geojson: tb_tenant.boundary_geojson,
        bounds_sw_lng: tb_tenant.bounds_sw_lng,
        bounds_sw_lat: tb_tenant.bounds_sw_lat,
        bounds_ne_lng: tb_tenant.bounds_ne_lng,
        bounds_ne_lat: tb_tenant.bounds_ne_lat,
      })
      .from(tb_tenant)
      .where(and(
        eq(tb_tenant.id_t, tenantId),
        eq(tb_tenant.habilitado, true),
      ))
      .limit(1);

    const tenantRow = tenantRows[0];
    if (tenantRow) {
      const boundaryGeoJson = parseBoundaryGeoJson(tenantRow.boundary_geojson ?? null);
      const bounds =
        tenantRow.bounds_sw_lng != null && tenantRow.bounds_sw_lat != null &&
        tenantRow.bounds_ne_lng != null && tenantRow.bounds_ne_lat != null
          ? [[tenantRow.bounds_sw_lng, tenantRow.bounds_sw_lat], [tenantRow.bounds_ne_lng, tenantRow.bounds_ne_lat]] as [[number, number], [number, number]]
          : null;

      if (boundaryGeoJson || bounds) {
        return { boundaryGeoJson, bounds };
      }
    }

    const rows = await db
      .select({
        boundary_geojson: tb_canton.boundary_geojson,
        bounds_sw_lng: tb_canton.bounds_sw_lng,
        bounds_sw_lat: tb_canton.bounds_sw_lat,
        bounds_ne_lng: tb_canton.bounds_ne_lng,
        bounds_ne_lat: tb_canton.bounds_ne_lat,
      })
      .from(tb_canton_tenant)
      .innerJoin(tb_canton, eq(tb_canton_tenant.id_canton, tb_canton.id_ca))
      .where(and(
        eq(tb_canton_tenant.id_tenant, tenantId),
        eq(tb_canton_tenant.habilitado, true),
      ))
      .orderBy(desc(tb_canton_tenant.es_principal), asc(tb_canton_tenant.orden))
      .limit(1);

    if (!rows[0]) return null;
    const row = rows[0];

    const boundaryGeoJson = parseBoundaryGeoJson(row.boundary_geojson ?? null);
    const { bounds_sw_lng, bounds_sw_lat, bounds_ne_lng, bounds_ne_lat } = row;
    const bounds =
      bounds_sw_lng != null && bounds_sw_lat != null &&
      bounds_ne_lng != null && bounds_ne_lat != null
        ? [[bounds_sw_lng, bounds_sw_lat], [bounds_ne_lng, bounds_ne_lat]] as [[number, number], [number, number]]
        : null;

    return { boundaryGeoJson, bounds };
  } catch {
    return null;
  }
};

export const getCurrentTenantMapConfig = async (): Promise<TenantMapConfig> => {
  const selected = await StorageService.getSelectedTenant();
  if (!selected) {
    return getDefaultTenantMapConfig();
  }

  let boundaryGeoJson = parseBoundaryGeoJson(selected.boundaryGeoJson);

  // Detectar si el tenant tiene bounds válidos almacenados
  const rawBounds = selected.bounds;
  const hasTenantBounds =
    Array.isArray(rawBounds) &&
    rawBounds.length === 2 &&
    isLngLatPair(rawBounds[0] as any) &&
    isLngLatPair(rawBounds[1] as any);

  let bounds = normalizeBounds(selected.bounds, boundaryGeoJson);

  // Fallback local cuando no hay boundary persistido en storage.
  if (!boundaryGeoJson && selected.tenantId) {
    const localBoundary = await getLocalBoundaryForTenant(selected.tenantId);
    if (localBoundary) {
      if (localBoundary.boundaryGeoJson) boundaryGeoJson = localBoundary.boundaryGeoJson;
      if (!hasTenantBounds && localBoundary.bounds) bounds = localBoundary.bounds;
    }
  }

  const center = normalizeCenter(selected.center, boundaryGeoJson);
  const mapVersion = selected.mapVersion || `tenant-${selected.tenantId}`;

  return {
    tenantId: selected.tenantId,
    tenantSlug: selected.tenantSlug,
    tenantName: selected.tenantName,
    center,
    bounds,
    boundaryGeoJson,
    mapVersion,
    packName: getTenantOfflinePackName(selected.tenantSlug, selected.tenantId),
  };
};
