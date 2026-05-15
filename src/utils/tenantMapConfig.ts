import { SelectedTenant, StorageService } from '@utils/storage';
import {
  LOJA_BOUNDARY_LAYER_STYLES,
  LOJA_GEOJSON,
  getGeoJsonBounds,
  getGeoJsonCenter,
} from '@utils/lojaGeoConfig';
import { normalizeAreaBoundaryGeoJson } from '@utils/geoBoundaryUtils';

export { LOJA_BOUNDARY_LAYER_STYLES as TENANT_BOUNDARY_LAYER_STYLES };

type GeoJsonLike = Record<string, any>;

interface BoundaryResolutionOptions {
  allowCantonFallback?: boolean;
  requireAreaBoundary?: boolean;
}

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

const normalizeBoundaryForUse = (
  boundary: GeoJsonLike | null,
  requireAreaBoundary = false
): GeoJsonLike | null => {
  if (!boundary) return null;
  return requireAreaBoundary ? normalizeAreaBoundaryGeoJson(boundary) : boundary;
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

export const getUnresolvedTenantMapConfig = (tenantId: number | null = null): TenantMapConfig => ({
  tenantId,
  tenantSlug: tenantId ? `tenant-${tenantId}` : '',
  tenantName: tenantId ? `Tenant ${tenantId}` : '',
  center: FALLBACK_CENTER,
  bounds: FALLBACK_BOUNDS,
  boundaryGeoJson: null,
  mapVersion: tenantId ? `tenant-${tenantId}` : 'unresolved',
  packName: getTenantOfflinePackName(null, tenantId),
});

const getLocalBoundaryForTenant = async (
  tenantId: number,
  options: BoundaryResolutionOptions = {}
): Promise<{
  boundaryGeoJson: GeoJsonLike | null;
  bounds: [[number, number], [number, number]] | null;
} | null> => {
  const allowCantonFallback = options.allowCantonFallback !== false;
  const requireAreaBoundary = options.requireAreaBoundary === true;

  try {
    const { getDb } = await import('@modules/database/config');
    const { tb_tenant, tb_user_tenant_local } = await import('../db/schema/usuario');
    const { tb_canton, tb_canton_tenant } = await import('../db/schema/geografia');
    const { eq, and, desc, asc } = await import('drizzle-orm');
    const db = getDb();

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

    let boundaryGeoJson: GeoJsonLike | null = tenantRow
      ? normalizeBoundaryForUse(parseBoundaryGeoJson(tenantRow.boundary_geojson ?? null), requireAreaBoundary)
      : null;
    const bounds: [[number, number], [number, number]] | null =
      tenantRow &&
      tenantRow.bounds_sw_lng != null && tenantRow.bounds_sw_lat != null &&
      tenantRow.bounds_ne_lng != null && tenantRow.bounds_ne_lat != null
        ? [[tenantRow.bounds_sw_lng, tenantRow.bounds_sw_lat], [tenantRow.bounds_ne_lng, tenantRow.bounds_ne_lat]]
        : null;

    // Fallback a tb_user_tenant_local cuando tb_tenant no tiene boundary
    // (cubre tenants no presentes en seed; syncTenantBoundaryFromApi actualiza ambas tablas).
    if (!boundaryGeoJson) {
      const utlRows = await db
        .select({ boundary_geojson: tb_user_tenant_local.boundary_geojson })
        .from(tb_user_tenant_local)
        .where(eq(tb_user_tenant_local.tenantId, tenantId))
        .limit(1);
      boundaryGeoJson = normalizeBoundaryForUse(
        parseBoundaryGeoJson(utlRows[0]?.boundary_geojson ?? null),
        requireAreaBoundary
      );
    }

    if (tenantRow) {
      if (boundaryGeoJson || bounds || !allowCantonFallback) {
        return { boundaryGeoJson, bounds };
      }
    } else if (boundaryGeoJson) {
      return { boundaryGeoJson, bounds: null };
    }

    if (!allowCantonFallback) return null;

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

    const cantonBoundaryGeoJson = normalizeBoundaryForUse(
      parseBoundaryGeoJson(row.boundary_geojson ?? null),
      requireAreaBoundary
    );
    const { bounds_sw_lng, bounds_sw_lat, bounds_ne_lng, bounds_ne_lat } = row;
    const cantonBounds: [[number, number], [number, number]] | null =
      bounds_sw_lng != null && bounds_sw_lat != null &&
      bounds_ne_lng != null && bounds_ne_lat != null
        ? [[bounds_sw_lng, bounds_sw_lat], [bounds_ne_lng, bounds_ne_lat]]
        : null;

    return { boundaryGeoJson: cantonBoundaryGeoJson, bounds: cantonBounds };
  } catch {
    return null;
  }
};

const getTenantSlugById = async (tenantId: number): Promise<string | null> => {
  try {
    const selected = await StorageService.getSelectedTenant();
    if (selected?.tenantId === tenantId && selected.tenantSlug?.trim()) {
      return selected.tenantSlug.trim();
    }

    const { getDb } = await import('@modules/database/config');
    const { tb_tenant, tb_user_tenant_local } = await import('../db/schema/usuario');
    const { eq, and } = await import('drizzle-orm');
    const db = getDb();

    const rows = await db
      .select({ slug: tb_tenant.slug })
      .from(tb_tenant)
      .where(and(
        eq(tb_tenant.id_t, tenantId),
        eq(tb_tenant.habilitado, true),
      ))
      .limit(1);

    const slug = rows[0]?.slug?.trim();
    if (slug) return slug;

    const localRows = await db
      .select({ tenantSlug: tb_user_tenant_local.tenantSlug })
      .from(tb_user_tenant_local)
      .where(eq(tb_user_tenant_local.tenantId, tenantId))
      .limit(1);

    const localSlug = localRows[0]?.tenantSlug?.trim();
    return localSlug || null;
  } catch {
    return null;
  }
};

export const syncTenantBoundaryFromApi = async (
  tenantId: number,
  options: Pick<BoundaryResolutionOptions, 'requireAreaBoundary'> = {}
): Promise<GeoJsonLike | null> => {
  try {
    const tenantSlug = await getTenantSlugById(tenantId);
    if (!tenantSlug) return null;

    const { fetchTenantBoundary } = await import('@modules/auth/data/authService');
    const boundaryGeoJson = await fetchTenantBoundary(tenantSlug);
    if (!boundaryGeoJson) return null;

    const parsed = normalizeBoundaryForUse(
      parseBoundaryGeoJson(boundaryGeoJson as any),
      options.requireAreaBoundary === true
    );
    if (!parsed) return null;

    const { getDb } = await import('@modules/database/config');
    const { tb_tenant, tb_user_tenant_local } = await import('../db/schema/usuario');
    const { eq } = await import('drizzle-orm');
    const db = getDb();
    const boundaryJsonString = JSON.stringify(boundaryGeoJson);

    // Actualiza tb_tenant (tenants del seed) y tb_user_tenant_local en paralelo.
    // tb_user_tenant_local cubre tenants que no existen en tb_tenant (no están en el seed).
    await Promise.all([
      db.update(tb_tenant)
        .set({ boundary_geojson: boundaryJsonString })
        .where(eq(tb_tenant.id_t, tenantId)),
      db.update(tb_user_tenant_local)
        .set({ boundary_geojson: boundaryJsonString })
        .where(eq(tb_user_tenant_local.tenantId, tenantId)),
    ]);

    return parsed;
  } catch {
    return null;
  }
};

const getLocalTenantMapConfigById = async (
  tenantId: number,
  options: Pick<BoundaryResolutionOptions, 'requireAreaBoundary'> = {}
): Promise<TenantMapConfig | null> => {
  try {
    const { getDb } = await import('@modules/database/config');
    const { tb_tenant } = await import('../db/schema/usuario');
    const { eq, and } = await import('drizzle-orm');
    const db = getDb();

    const rows = await db
      .select({
        id_t: tb_tenant.id_t,
        slug: tb_tenant.slug,
        nombre: tb_tenant.nombre,
        center_lng: tb_tenant.center_lng,
        center_lat: tb_tenant.center_lat,
        bounds_sw_lng: tb_tenant.bounds_sw_lng,
        bounds_sw_lat: tb_tenant.bounds_sw_lat,
        bounds_ne_lng: tb_tenant.bounds_ne_lng,
        bounds_ne_lat: tb_tenant.bounds_ne_lat,
        boundary_geojson: tb_tenant.boundary_geojson,
        fecha_actualizo: tb_tenant.fecha_actualizo,
      })
      .from(tb_tenant)
      .where(and(
        eq(tb_tenant.id_t, tenantId),
        eq(tb_tenant.habilitado, true),
      ))
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    const boundaryGeoJson = normalizeBoundaryForUse(
      parseBoundaryGeoJson(row.boundary_geojson ?? null),
      options.requireAreaBoundary === true
    );
    const center = normalizeCenter(
      [row.center_lng ?? null, row.center_lat ?? null],
      boundaryGeoJson
    );
    const bounds = normalizeBounds(
      [
        [row.bounds_sw_lng ?? null, row.bounds_sw_lat ?? null],
        [row.bounds_ne_lng ?? null, row.bounds_ne_lat ?? null],
      ],
      boundaryGeoJson
    );

    return {
      tenantId: row.id_t,
      tenantSlug: row.slug || `tenant-${row.id_t}`,
      tenantName: row.nombre || `Tenant ${row.id_t}`,
      center,
      bounds,
      boundaryGeoJson,
      mapVersion: row.fecha_actualizo || `tenant-${row.id_t}`,
      packName: getTenantOfflinePackName(row.slug, row.id_t),
    };
  } catch {
    return null;
  }
};

interface CurrentTenantMapConfigOptions {
  allowDefaultFallback?: boolean;
}

export const getCurrentTenantMapConfig = async (
  options: CurrentTenantMapConfigOptions = {}
): Promise<TenantMapConfig> => {
  const allowDefaultFallback = options.allowDefaultFallback !== false;
  const strictTenantBoundary = !allowDefaultFallback;
  const [selected, selectedTenantId, publicMode] = await Promise.all([
    StorageService.getSelectedTenant(),
    StorageService.getSelectedTenantId(),
    StorageService.getPublicMode(),
  ]);

  if (selected && selectedTenantId && selected.tenantId !== selectedTenantId) {
    console.warn(
      `[tenantMapConfig] selectedTenant mismatch. selectedTenantId=${selectedTenantId}, selectedTenant.tenantId=${selected.tenantId}`
    );
    if (publicMode) {
      return allowDefaultFallback ? getDefaultTenantMapConfig() : getUnresolvedTenantMapConfig(selectedTenantId);
    }
    const localConfig = await getLocalTenantMapConfigById(selectedTenantId, {
      requireAreaBoundary: strictTenantBoundary,
    });
    if (localConfig) return localConfig;
    return allowDefaultFallback ? getDefaultTenantMapConfig() : getUnresolvedTenantMapConfig(selectedTenantId);
  }

  if (!selected) {
    if (publicMode) {
      return allowDefaultFallback ? getDefaultTenantMapConfig() : getUnresolvedTenantMapConfig(selectedTenantId);
    }
    if (selectedTenantId) {
      const localConfig = await getLocalTenantMapConfigById(selectedTenantId, {
        requireAreaBoundary: strictTenantBoundary,
      });
      if (localConfig) return localConfig;
    }
    return allowDefaultFallback ? getDefaultTenantMapConfig() : getUnresolvedTenantMapConfig(selectedTenantId);
  }

  let boundaryGeoJson = normalizeBoundaryForUse(
    parseBoundaryGeoJson(selected.boundaryGeoJson),
    strictTenantBoundary
  );

  // Detectar si el tenant tiene bounds válidos almacenados
  const rawBounds = selected.bounds;
  const hasTenantBounds =
    Array.isArray(rawBounds) &&
    rawBounds.length === 2 &&
    isLngLatPair(rawBounds[0] as any) &&
    isLngLatPair(rawBounds[1] as any);

  let bounds = normalizeBounds(selected.bounds, boundaryGeoJson);

  // Fallback local cuando no hay boundary persistido en storage.
  if (!publicMode && !boundaryGeoJson && selected.tenantId) {
    const localBoundary = await getLocalBoundaryForTenant(selected.tenantId, {
      allowCantonFallback: allowDefaultFallback,
      requireAreaBoundary: strictTenantBoundary,
    });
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
