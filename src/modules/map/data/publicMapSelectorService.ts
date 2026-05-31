import NetInfo from '@react-native-community/netinfo';

import { API_CONFIG } from '@config/apiConfig';

type RawObject = Record<string, any>;

export interface PublicCountryOption {
  id: number;
  iso2: string;
  name: string;
  labelN2?: string | null;
  iconSvg?: string | null;
  center?: [number, number] | null;
  zoom?: number | null;
}

export interface PublicTenantOption {
  id: number;
  slug: string;
  name: string;
  fullName?: string | null;
  isPrimary: boolean;
  isGeneric: boolean;
  order?: number | null;
  center?: [number, number] | null;
  zoom?: number | null;
  bounds?: unknown;
}

export interface PublicCantonOption {
  id: number;
  slug: string;
  name: string;
  countryId?: number | null;
  countryIso2?: string | null;
  countryName?: string | null;
  countryIcon?: string | null;
  countryLabelN2?: string | null;
  countryCenter?: [number, number] | null;
  countryZoom?: number | null;
  center?: [number, number] | null;
  zoom?: number | null;
  bounds?: unknown;
  enabled?: boolean;
  tenants: PublicTenantOption[];
}

export interface PublicMapSelectorData {
  countries: PublicCountryOption[];
  cantons: PublicCantonOption[];
}

const DEFAULT_COUNTRY_ISO2 = 'EC';
const DEFAULT_CANTON_SLUG = 'loja';

const isObject = (value: unknown): value is RawObject =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const toNumberOrNull = (value: unknown): number | null => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const toTextOrNull = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
};

const toBoolean = (value: unknown, fallback = false): boolean => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (typeof value === 'string') {
    return ['true', '1', 'yes', 'y', 'si'].includes(value.trim().toLowerCase());
  }
  return fallback;
};

const toLngLat = (value: unknown): [number, number] | null => {
  if (Array.isArray(value) && value.length >= 2) {
    const lng = toNumberOrNull(value[0]);
    const lat = toNumberOrNull(value[1]);
    return lng !== null && lat !== null ? [lng, lat] : null;
  }

  if (isObject(value)) {
    const lng = toNumberOrNull(value.lng ?? value.longitude ?? value.lon ?? value[0]);
    const lat = toNumberOrNull(value.lat ?? value.latitude ?? value[1]);
    return lng !== null && lat !== null ? [lng, lat] : null;
  }

  return null;
};

const unwrapArray = (payload: unknown, keys: string[]): unknown[] => {
  if (Array.isArray(payload)) return payload;
  if (!isObject(payload)) return [];

  for (const key of keys) {
    const value = payload[key];
    if (Array.isArray(value)) return value;
  }

  if (isObject(payload.data)) {
    for (const key of keys) {
      const value = payload.data[key];
      if (Array.isArray(value)) return value;
    }
  }

  return [];
};

const mapCountry = (raw: unknown, index: number): PublicCountryOption | null => {
  if (!isObject(raw)) return null;

  const id = toNumberOrNull(raw.id ?? raw.idPais ?? raw.id_pais ?? raw.countryId) ?? index + 1;
  const iso2 = (toTextOrNull(raw.codigo_iso2 ?? raw.iso2 ?? raw.countryIso2 ?? raw.code) ?? DEFAULT_COUNTRY_ISO2)
    .toUpperCase();
  const name = toTextOrNull(raw.nombre ?? raw.name ?? raw.countryName) ?? iso2;

  return {
    id,
    iso2,
    name,
    labelN2: toTextOrNull(raw.labelN2 ?? raw.label_n2 ?? raw.countryLabelN2),
    iconSvg: toTextOrNull(raw.icono_svg ?? raw.iconSvg ?? raw.countryIcon),
    center: toLngLat(raw.center ?? raw.centro ?? raw.countryCenter),
    zoom: toNumberOrNull(raw.zoom ?? raw.countryZoom),
  };
};

const mapTenant = (raw: unknown, index: number): PublicTenantOption | null => {
  if (!isObject(raw)) return null;

  const slug = toTextOrNull(raw.slug ?? raw.tenantSlug);
  const name = toTextOrNull(raw.name ?? raw.tenantName ?? raw.nombre);
  if (!slug || !name) return null;

  return {
    id: toNumberOrNull(raw.id ?? raw.tenantId ?? raw.idTenant) ?? index + 1,
    slug,
    name,
    fullName: toTextOrNull(raw.fullName ?? raw.full_name),
    isPrimary: toBoolean(raw.isPrimary ?? raw.is_primary),
    isGeneric: toBoolean(raw.isGeneric ?? raw.is_generic),
    order: toNumberOrNull(raw.orden ?? raw.order),
    center: toLngLat(raw.center ?? raw.centro),
    zoom: toNumberOrNull(raw.zoom),
    bounds: raw.bounds ?? null,
  };
};

const mapCanton = (raw: unknown, index: number): PublicCantonOption | null => {
  if (!isObject(raw)) return null;

  const slug = toTextOrNull(raw.slug ?? raw.cantonSlug);
  const name = toTextOrNull(raw.name ?? raw.nombre ?? raw.cantonName);
  if (!slug || !name) return null;

  const tenants = unwrapArray(raw.tenants, ['tenants', 'items'])
    .map(mapTenant)
    .filter((tenant): tenant is PublicTenantOption => Boolean(tenant));

  return {
    id: toNumberOrNull(raw.id ?? raw.idCanton ?? raw.id_canton) ?? index + 1,
    slug,
    name,
    countryId: toNumberOrNull(raw.countryId ?? raw.idPais ?? raw.id_pais),
    countryIso2: toTextOrNull(raw.countryIso2 ?? raw.country_iso2 ?? raw.codigo_iso2)?.toUpperCase() ?? null,
    countryName: toTextOrNull(raw.countryName ?? raw.country_name ?? raw.paisNombre),
    countryIcon: toTextOrNull(raw.countryIcon ?? raw.icono_svg ?? raw.country_icon),
    countryLabelN2: toTextOrNull(raw.countryLabelN2 ?? raw.country_label_n2),
    countryCenter: toLngLat(raw.countryCenter ?? raw.country_center),
    countryZoom: toNumberOrNull(raw.countryZoom ?? raw.country_zoom),
    center: toLngLat(raw.center ?? raw.centro),
    zoom: toNumberOrNull(raw.zoom),
    bounds: raw.bounds ?? null,
    enabled: raw.enabled === undefined ? true : toBoolean(raw.enabled, true),
    tenants,
  };
};

const buildCountriesFromCantons = (
  cantons: PublicCantonOption[],
  metadataCountries: PublicCountryOption[],
): PublicCountryOption[] => {
  const countryMap = new Map<string, PublicCountryOption>();
  const metadataByIso2 = new Map(metadataCountries.map(country => [country.iso2, country]));

  cantons.forEach((canton) => {
    const iso2 = canton.countryIso2 ?? DEFAULT_COUNTRY_ISO2;
    if (countryMap.has(iso2)) return;
    const metadata = metadataByIso2.get(iso2);

    countryMap.set(iso2, {
      id: metadata?.id ?? canton.countryId ?? countryMap.size + 1,
      iso2,
      name: metadata?.name ?? canton.countryName ?? iso2,
      labelN2: canton.countryLabelN2 ?? metadata?.labelN2 ?? null,
      iconSvg: metadata?.iconSvg ?? canton.countryIcon ?? null,
      center: canton.countryCenter ?? metadata?.center ?? null,
      zoom: canton.countryZoom ?? metadata?.zoom ?? null,
    });
  });

  return [...countryMap.values()];
};

const fetchJson = async (url: string): Promise<unknown> => {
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

  if (!response.ok) {
    throw new Error(`No se pudo cargar ${url}: HTTP ${response.status}`);
  }

  return response.json();
};

export const PublicMapSelectorService = {
  async fetchSelectorData(): Promise<PublicMapSelectorData> {
    const state = await NetInfo.fetch();
    const online = Boolean(state.isConnected) && state.isInternetReachable !== false;

    if (!online) {
      throw new Error('Sin conexión para cargar filtros del mapa.');
    }

    const [countriesPayload, cantonsPayload] = await Promise.all([
      fetchJson(`${API_CONFIG.GEO.COUNTRIES}?habilitado=true`),
      fetchJson(API_CONFIG.GEO.CANTONS_WITH_TENANTS),
    ]);

    const countries = unwrapArray(countriesPayload, ['countries', 'paises', 'res', 'items'])
      .map(mapCountry)
      .filter((country): country is PublicCountryOption => Boolean(country));

    const cantons = unwrapArray(cantonsPayload, ['cantones', 'cantons', 'res', 'items'])
      .map(mapCanton)
      .filter((canton): canton is PublicCantonOption => Boolean(canton));

    const countriesWithCantons = buildCountriesFromCantons(cantons, countries);

    return {
      countries: countriesWithCantons.length > 0 ? countriesWithCantons : countries,
      cantons,
    };
  },

  findDefaultCanton(cantons: PublicCantonOption[]): PublicCantonOption | null {
    return (
      cantons.find(canton => canton.slug === DEFAULT_CANTON_SLUG && canton.enabled !== false) ??
      cantons.find(canton => canton.enabled !== false) ??
      null
    );
  },

  findCantonBySlug(cantons: PublicCantonOption[], slug?: string | null): PublicCantonOption | null {
    if (!slug) return null;
    return cantons.find(canton => canton.slug === slug) ?? null;
  },

  findCountryByIso2(countries: PublicCountryOption[], iso2?: string | null): PublicCountryOption | null {
    if (!iso2) return null;
    return countries.find(country => country.iso2 === iso2.toUpperCase()) ?? null;
  },

  getCountryForCanton(
    countries: PublicCountryOption[],
    canton?: PublicCantonOption | null,
  ): PublicCountryOption | null {
    if (!canton) return this.findCountryByIso2(countries, DEFAULT_COUNTRY_ISO2) ?? countries[0] ?? null;
    return (
      this.findCountryByIso2(countries, canton.countryIso2) ??
      countries.find(country => canton.countryId !== null && country.id === canton.countryId) ??
      this.findCountryByIso2(countries, DEFAULT_COUNTRY_ISO2) ??
      countries[0] ??
      null
    );
  },

  getCantonsByCountry(
    cantons: PublicCantonOption[],
    countryIso2?: string | null,
  ): PublicCantonOption[] {
    const enabledCantons = cantons.filter(canton => canton.enabled !== false);
    if (!countryIso2) return enabledCantons;
    const normalizedIso2 = countryIso2.toUpperCase();
    const matchingCantons = enabledCantons.filter(canton => canton.countryIso2 === normalizedIso2);
    return matchingCantons.length > 0
      ? matchingCantons
      : enabledCantons.filter(canton => !canton.countryIso2);
  },

  getTenantsForCanton(
    cantons: PublicCantonOption[],
    cantonSlug?: string | null,
  ): PublicTenantOption[] {
    const canton = this.findCantonBySlug(cantons, cantonSlug);
    if (!canton) return [];

    return [...canton.tenants]
      .filter(tenant => !tenant.isGeneric)
      .sort((a, b) => {
        if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
        const orderA = a.order ?? Number.MAX_SAFE_INTEGER;
        const orderB = b.order ?? Number.MAX_SAFE_INTEGER;
        if (orderA !== orderB) return orderA - orderB;
        return a.name.localeCompare(b.name);
      });
  },
};
