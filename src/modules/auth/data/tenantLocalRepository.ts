import { and, asc, desc, eq, inArray, ne, notInArray, sql } from 'drizzle-orm';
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
  /** Permisos efectivos de la asignación; null = backend sin el dato (se trata como permitido). */
  canRegister: boolean | null;
  canUpdate: boolean | null;
}

/**
 * Convierte una opción del snapshot local (tb_user_tenant_local) al `Tenant` del backend.
 * Compartida por Settings (lista offline) y por el login (fallback cuando /user-tenants/me no responde).
 */
export const mapLocalSelectorOptionToTenant = (item: TenantSelectorOption): Tenant => ({
  tenantId: item.tenantId,
  tenantSlug: item.tenantSlug,
  tenantName: item.tenantName,
  cantonName: item.cantonName,
  isPrimary: item.isPrimary,
  center: item.center ?? null,
  zoom: item.zoom ?? null,
  bounds: item.bounds ?? null,
  boundaryGeoJson: item.boundaryGeoJson ?? null,
  mapVersion: item.mapVersion ?? null,
  ...(item.canRegister != null ? { canRegister: item.canRegister } : {}),
  ...(item.canUpdate != null ? { canUpdate: item.canUpdate } : {}),
});

/** Permiso de la API: ausente (backend sin el campo) = permitido; cualquier otro valor se lee como booleano. */
const toPermission = (value: unknown): boolean | null =>
  value === undefined || value === null ? null : Boolean(value);

interface TenantGeoInfo {
  cantonId: number | null;
  cantonSlug: string | null;
  cantonName: string | null;
  countryId: number | null;
}

const DEFAULT_TENANT_ZOOM = 12;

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
  canRegister: toPermission(row.canRegister),
  canUpdate: toPermission(row.canUpdate),
});

type TenantGeometry = Pick<
  typeof tb_tenant.$inferInsert,
  'center_lng' | 'center_lat' | 'bounds_sw_lng' | 'bounds_sw_lat' | 'bounds_ne_lng' | 'bounds_ne_lat'
>;

/** tb_tenant exige centro y límites: /user-tenants/me puede enviarlos null. */
const toTenantGeometry = (tenant: Tenant): TenantGeometry | null => {
  const center_lng = tenant.center?.[0];
  const center_lat = tenant.center?.[1];
  const bounds_sw_lng = tenant.bounds?.[0]?.[0];
  const bounds_sw_lat = tenant.bounds?.[0]?.[1];
  const bounds_ne_lng = tenant.bounds?.[1]?.[0];
  const bounds_ne_lat = tenant.bounds?.[1]?.[1];
  if (
    center_lng == null || center_lat == null ||
    bounds_sw_lng == null || bounds_sw_lat == null ||
    bounds_ne_lng == null || bounds_ne_lat == null
  ) {
    return null;
  }
  return { center_lng, center_lat, bounds_sw_lng, bounds_sw_lat, bounds_ne_lng, bounds_ne_lat };
};

const toTenantRow = (tenant: Tenant, geometry: TenantGeometry, syncedAt: string) => ({
  ...geometry,
  id_t: tenant.tenantId,
  slug: tenant.tenantSlug,
  nombre: tenant.tenantName,
  zoom: tenant.zoom ?? DEFAULT_TENANT_ZOOM,
  orden: 0,
  habilitado: true,
  // Explícita: el tb_tenant antiguo la declara NOT NULL y Drizzle insertaría NULL.
  fecha_registro: syncedAt,
  fecha_actualizo: tenant.mapVersion ?? null,
});

export const TenantLocalRepository = {
  async refreshCurrentUserAssignments(): Promise<number> {
    const tenants = await fetchMyTenants();
    return this.saveCurrentUserAssignments(tenants);
  },

  async saveCurrentUserAssignments(tenants: Tenant[]): Promise<number> {
    const userId = await resolveCurrentUserId();
    if (!userId) return 0;

    if (!Array.isArray(tenants) || tenants.length === 0) return 0;

    const syncedAt = new Date().toISOString();
    // El límite es pesado y se descarga aparte: un refresco no puede dejar al teléfono sin él.
    const previousRows = await getDb()
      .select({
        tenantId: tb_user_tenant_local.tenantId,
        boundary_geojson: tb_user_tenant_local.boundary_geojson,
        boundaryVersion: tb_user_tenant_local.boundaryVersion,
      })
      .from(tb_user_tenant_local)
      .where(eq(tb_user_tenant_local.userId, userId));
    const previousByTenant = new Map(previousRows.map((row) => [row.tenantId, row]));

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
        boundary_geojson: previousByTenant.get(tenant.tenantId)?.boundary_geojson ?? null,
        boundaryVersion: previousByTenant.get(tenant.tenantId)?.boundaryVersion ?? null,
        mapVersion: tenant.mapVersion ?? null,
        canRegister: toPermission(tenant.canRegister),
        canUpdate: toPermission(tenant.canUpdate),
        lastSyncedAt: syncedAt,
      });
    }

    const selectedTenantId = await StorageService.getSelectedTenantId();

    await getDb().transaction(async (tx) => {
      await tx.delete(tb_user_tenant_local).where(eq(tb_user_tenant_local.userId, userId));
      if (values.length > 0) {
        await tx.insert(tb_user_tenant_local).values(values);
      }

      for (const tenant of tenants) {
        const geometry = toTenantGeometry(tenant);
        if (!geometry) continue;
        const { id_t, fecha_registro, ...updatableFields } = toTenantRow(tenant, geometry, syncedAt);
        await tx
          .insert(tb_tenant)
          .values({ id_t, fecha_registro, ...updatableFields })
          .onConflictDoUpdate({ target: tb_tenant.id_t, set: updatableFields });
      }

      // Tenants del seed o de cuentas anteriores: su fila no debe seguir en este teléfono.
      await tx.delete(tb_tenant).where(and(
        notInArray(tb_tenant.id_t, sql`(SELECT ${tb_user_tenant_local.tenantId} FROM ${tb_user_tenant_local})`),
        selectedTenantId == null ? undefined : ne(tb_tenant.id_t, selectedTenantId),
      ));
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

      return rows.map(toTenantSelectorOption);
    }

    return [];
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

  /**
   * Permisos efectivos del usuario actual en un tenant, desde el snapshot local de asignaciones.
   * Sin fila o sin dato (backend sin permisos por asignación) se asume permitido: la API decide
   * igualmente en cada petición y la app solo oculta lo que ya sabe que será rechazado.
   */
  async getAssignmentPermissions(tenantId: number): Promise<{ canRegister: boolean; canUpdate: boolean }> {
    const userId = await resolveCurrentUserId();
    if (!userId) return { canRegister: true, canUpdate: true };
    const [row] = await getDb()
      .select({ canRegister: tb_user_tenant_local.canRegister, canUpdate: tb_user_tenant_local.canUpdate })
      .from(tb_user_tenant_local)
      .where(and(eq(tb_user_tenant_local.userId, userId), eq(tb_user_tenant_local.tenantId, tenantId)))
      .limit(1);
    return {
      canRegister: toPermission(row?.canRegister) ?? true,
      canUpdate: toPermission(row?.canUpdate) ?? true,
    };
  },
};
