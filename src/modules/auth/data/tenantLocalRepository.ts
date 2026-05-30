import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { getDb } from '@modules/database/config';
import { tb_user_tenant_local, tb_tenant } from '../../../db/schema/usuario';
import { tb_canton, tb_canton_tenant, tb_provincia } from '../../../db/schema/geografia';
import { decodeJWT, fetchMyTenants, Tenant } from './authService';
import { StorageService } from '@utils/storage';

export interface CountryOption {
  id: number;
  iso2: string;
  name: string;
}

export interface CantonOption {
  id: number;
  slug: string;
  name: string;
  countryId: number;
}

export interface TenantSelectorOption {
  tenantId: number;
  tenantSlug: string;
  tenantName: string;
  cantonId: number | null;
  cantonSlug: string | null;
  cantonName: string | null;
  countryId: number | null;
  isPrimary: boolean;
  center: [number | null, number | null] | null;
  zoom: number | null;
  bounds: [[number | null, number | null], [number | null, number | null]] | null;
  boundaryGeoJson: string | null;
  mapVersion: string | null;
}

interface TenantGeoInfo {
  cantonId: number | null;
  cantonSlug: string | null;
  cantonName: string | null;
  countryId: number | null;
}

const COUNTRY_MAP: Record<number, CountryOption> = {
  1: { id: 1, iso2: 'EC', name: 'Ecuador' },
  2: { id: 2, iso2: 'CO', name: 'Colombia' },
};

const normalizeName = (value: string | null | undefined): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const asNullableNumber = (value: unknown): number | null => {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const resolveCurrentUserId = async (): Promise<string | null> => {
  const token = await StorageService.getToken();
  if (!token) return null;
  const decoded = decodeJWT(token);
  const userId = decoded?.user?.id;
  return typeof userId === 'string' && userId.trim().length > 0 ? userId.trim() : null;
};

const getGeoInfoByTenantId = async (tenantId: number): Promise<TenantGeoInfo> => {
  const [relation] = await getDb()
    .select({
      cantonId: tb_canton.id_ca,
      cantonSlug: tb_canton.slug,
      cantonName: tb_canton.nombre,
      countryId: tb_provincia.idPais,
    })
    .from(tb_canton_tenant)
    .innerJoin(tb_canton, eq(tb_canton_tenant.id_canton, tb_canton.id_ca))
    .innerJoin(tb_provincia, eq(tb_canton.idProvincia, tb_provincia.id_pv))
    .where(
      and(
        eq(tb_canton_tenant.id_tenant, tenantId),
        eq(tb_canton_tenant.habilitado, true),
      )
    )
    .orderBy(desc(tb_canton_tenant.es_principal), asc(tb_canton_tenant.orden))
    .limit(1);

  if (!relation) {
    return { cantonId: null, cantonSlug: null, cantonName: null, countryId: null };
  }

  return {
    cantonId: relation.cantonId,
    cantonSlug: relation.cantonSlug ?? null,
    cantonName: relation.cantonName ?? null,
    countryId: relation.countryId ?? null,
  };
};

const getGeoInfoByCantonName = async (cantonName?: string | null): Promise<TenantGeoInfo> => {
  const normalized = normalizeName(cantonName);
  if (!normalized) {
    return { cantonId: null, cantonSlug: null, cantonName: null, countryId: null };
  }

  const rows = await getDb()
    .select({
      cantonId: tb_canton.id_ca,
      cantonSlug: tb_canton.slug,
      cantonName: tb_canton.nombre,
      countryId: tb_provincia.idPais,
    })
    .from(tb_canton)
    .innerJoin(tb_provincia, eq(tb_canton.idProvincia, tb_provincia.id_pv))
    .where(eq(tb_canton.habilitado, true));

  const match = rows.find((row) => normalizeName(row.cantonName) === normalized);
  if (!match) {
    return { cantonId: null, cantonSlug: null, cantonName: null, countryId: null };
  }

  return {
    cantonId: match.cantonId,
    cantonSlug: match.cantonSlug ?? null,
    cantonName: match.cantonName ?? null,
    countryId: match.countryId ?? null,
  };
};

const toTenantSelectorOption = (row: any): TenantSelectorOption => ({
  tenantId: Number(row.tenantId),
  tenantSlug: String(row.tenantSlug),
  tenantName: String(row.tenantName),
  cantonId: row.cantonId ?? null,
  cantonSlug: row.cantonSlug ?? null,
  cantonName: row.cantonName ?? null,
  countryId: row.countryId ?? null,
  isPrimary: Boolean(row.isPrimary),
  center: [asNullableNumber(row.center_lng), asNullableNumber(row.center_lat)],
  zoom: asNullableNumber(row.zoom),
  bounds: [
    [asNullableNumber(row.bounds_sw_lng), asNullableNumber(row.bounds_sw_lat)],
    [asNullableNumber(row.bounds_ne_lng), asNullableNumber(row.bounds_ne_lat)],
  ],
  boundaryGeoJson: row.boundary_geojson ?? null,
  mapVersion: row.mapVersion ?? null,
});

const listFallbackTenantsFromSeed = async (): Promise<TenantSelectorOption[]> => {
  const rows = await getDb()
    .select({
      tenantId: tb_tenant.id_t,
      tenantSlug: tb_tenant.slug,
      tenantName: tb_tenant.nombre,
      center_lng: tb_tenant.center_lng,
      center_lat: tb_tenant.center_lat,
      zoom: tb_tenant.zoom,
      bounds_sw_lng: tb_tenant.bounds_sw_lng,
      bounds_sw_lat: tb_tenant.bounds_sw_lat,
      bounds_ne_lng: tb_tenant.bounds_ne_lng,
      bounds_ne_lat: tb_tenant.bounds_ne_lat,
      boundary_geojson: tb_tenant.boundary_geojson,
      mapVersion: tb_tenant.fecha_actualizo,
      cantonId: tb_canton.id_ca,
      cantonSlug: tb_canton.slug,
      cantonName: tb_canton.nombre,
      countryId: tb_provincia.idPais,
      isPrimary: tb_canton_tenant.es_principal,
    })
    .from(tb_tenant)
    .leftJoin(tb_canton_tenant, eq(tb_canton_tenant.id_tenant, tb_tenant.id_t))
    .leftJoin(tb_canton, eq(tb_canton_tenant.id_canton, tb_canton.id_ca))
    .leftJoin(tb_provincia, eq(tb_canton.idProvincia, tb_provincia.id_pv))
    .where(eq(tb_tenant.habilitado, true))
    .orderBy(desc(tb_canton_tenant.es_principal), asc(tb_tenant.nombre));

  return rows.map(toTenantSelectorOption);
};

export const TenantLocalRepository = {
  async refreshCurrentUserAssignments(): Promise<number> {
    const tenants = await fetchMyTenants();
    return this.saveCurrentUserAssignments(tenants);
  },

  async saveCurrentUserAssignments(tenants: Tenant[]): Promise<number> {
    const userId = await resolveCurrentUserId();
    if (!userId) return 0;

    if (!Array.isArray(tenants) || tenants.length === 0) return 0;

    const values = [] as Array<typeof tb_user_tenant_local.$inferInsert>;
    for (const tenant of tenants) {
      let geoInfo = await getGeoInfoByTenantId(tenant.tenantId);
      if (!geoInfo.cantonId) {
        geoInfo = await getGeoInfoByCantonName(tenant.cantonName);
      }

      values.push({
        userId,
        tenantId: tenant.tenantId,
        tenantSlug: tenant.tenantSlug,
        tenantName: tenant.tenantName,
        cantonId: geoInfo.cantonId,
        cantonSlug: geoInfo.cantonSlug,
        cantonName: geoInfo.cantonName ?? tenant.cantonName ?? null,
        countryId: geoInfo.countryId,
        isPrimary: Boolean(tenant.isPrimary),
        center_lng: tenant.center?.[0] ?? null,
        center_lat: tenant.center?.[1] ?? null,
        zoom: tenant.zoom ?? null,
        bounds_sw_lng: tenant.bounds?.[0]?.[0] ?? null,
        bounds_sw_lat: tenant.bounds?.[0]?.[1] ?? null,
        bounds_ne_lng: tenant.bounds?.[1]?.[0] ?? null,
        bounds_ne_lat: tenant.bounds?.[1]?.[1] ?? null,
        // Evita guardar payloads muy grandes en snapshots locales.
        boundary_geojson: null,
        mapVersion: tenant.mapVersion ?? null,
        lastSyncedAt: new Date().toISOString(),
      });
    }

    await getDb().transaction(async (tx) => {
      await tx.delete(tb_user_tenant_local).where(eq(tb_user_tenant_local.userId, userId));
      if (values.length > 0) {
        await tx.insert(tb_user_tenant_local).values(values);
      }
    });

    return values.length;
  },

  async listSelectorTenants(): Promise<TenantSelectorOption[]> {
    const userId = await resolveCurrentUserId();
    if (userId) {
      const rows = await getDb()
        .select()
        .from(tb_user_tenant_local)
        .where(eq(tb_user_tenant_local.userId, userId))
        .orderBy(desc(tb_user_tenant_local.isPrimary), asc(tb_user_tenant_local.tenantName));

      if (rows.length > 0) {
        return rows.map(toTenantSelectorOption);
      }
    }

    return listFallbackTenantsFromSeed();
  },

  async getCountries(tenants?: TenantSelectorOption[]): Promise<CountryOption[]> {
    const source = tenants ?? (await this.listSelectorTenants());
    const countryIds = Array.from(
      new Set(
        source
          .map((item) => item.countryId)
          .filter((id): id is number => typeof id === 'number' && Number.isFinite(id))
      )
    );

    const options = countryIds.map((id) => COUNTRY_MAP[id] ?? { id, iso2: `C${id}`, name: `País ${id}` });
    return options.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  },

  async getCantons(countryId?: number | null, tenants?: TenantSelectorOption[]): Promise<CantonOption[]> {
    const source = tenants ?? (await this.listSelectorTenants());
    const filtered = source.filter((item) => {
      if (!item.cantonSlug || !item.cantonName) return false;
      if (countryId == null) return true;
      return item.countryId === countryId;
    });

    const map = new Map<string, CantonOption>();
    for (const item of filtered) {
      if (!item.cantonSlug || !item.cantonName || !item.cantonId) continue;
      map.set(item.cantonSlug, {
        id: item.cantonId,
        slug: item.cantonSlug,
        name: item.cantonName,
        countryId: item.countryId ?? 0,
      });
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  },

  async getTenantsByCanton(cantonSlug?: string | null, tenants?: TenantSelectorOption[]): Promise<TenantSelectorOption[]> {
    const source = tenants ?? (await this.listSelectorTenants());
    if (!cantonSlug) return [];
    return source
      .filter((item) => item.cantonSlug === cantonSlug)
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.tenantName.localeCompare(b.tenantName, 'es'));
  },

  async getTenantBySlug(slug: string): Promise<TenantSelectorOption | null> {
    if (!slug) return null;
    const rows = await this.listSelectorTenants();
    return rows.find((item) => item.tenantSlug === slug) ?? null;
  },

  async listSeedTenantsByIds(tenantIds: number[]): Promise<Tenant[]> {
    if (!tenantIds.length) return [];
    const rows = await getDb()
      .select()
      .from(tb_tenant)
      .where(inArray(tb_tenant.id_t, tenantIds));

    return rows.map((row) => ({
      tenantId: row.id_t,
      tenantSlug: row.slug,
      tenantName: row.nombre,
      cantonName: null,
      isPrimary: false,
      center: [row.center_lng, row.center_lat],
      zoom: row.zoom ?? 12,
      bounds: [
        [row.bounds_sw_lng, row.bounds_sw_lat],
        [row.bounds_ne_lng, row.bounds_ne_lat],
      ],
      boundaryGeoJson: row.boundary_geojson || null,
      mapVersion: row.fecha_actualizo || null,
    }));
  },

  async saveCurrentUserAssignments(tenants: Tenant[]): Promise<void> {
    const userId = await resolveCurrentUserId();
    if (!userId || !Array.isArray(tenants) || tenants.length === 0) return;

    const values = [] as Array<typeof tb_user_tenant_local.$inferInsert>;
    for (const tenant of tenants) {
      let geoInfo = await getGeoInfoByTenantId(tenant.tenantId);
      if (!geoInfo.cantonId) {
        geoInfo = await getGeoInfoByCantonName(tenant.cantonName);
      }

      values.push({
        userId,
        tenantId: tenant.tenantId,
        tenantSlug: tenant.tenantSlug,
        tenantName: tenant.tenantName,
        cantonId: geoInfo.cantonId,
        cantonSlug: geoInfo.cantonSlug,
        cantonName: geoInfo.cantonName ?? tenant.cantonName ?? null,
        countryId: geoInfo.countryId,
        isPrimary: Boolean(tenant.isPrimary),
        center_lng: tenant.center?.[0] ?? null,
        center_lat: tenant.center?.[1] ?? null,
        zoom: tenant.zoom ?? null,
        bounds_sw_lng: tenant.bounds?.[0]?.[0] ?? null,
        bounds_sw_lat: tenant.bounds?.[0]?.[1] ?? null,
        bounds_ne_lng: tenant.bounds?.[1]?.[0] ?? null,
        bounds_ne_lat: tenant.bounds?.[1]?.[1] ?? null,
        boundary_geojson: null,
        mapVersion: tenant.mapVersion ?? null,
        lastSyncedAt: new Date().toISOString(),
      });
    }

    await db.transaction(async (tx) => {
      await tx.delete(tb_user_tenant_local).where(eq(tb_user_tenant_local.userId, userId));
      if (values.length > 0) {
        await tx.insert(tb_user_tenant_local).values(values);
      }
    });
  },
};
