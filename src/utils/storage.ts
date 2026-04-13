import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEYS = {
  TOKEN: 'userToken',
  USER_DATA: 'userData',
  OFFLINE_MAP_VERSION: 'offlineMap_lastDownloaded',
  SELECTED_TENANT_ID: 'selectedTenantId',
  SELECTED_TENANT: 'selectedTenant',
  SELECTED_COUNTRY: 'selectedCountry',
  SELECTED_CANTON: 'selectedCanton',
  SELECTED_TENANT_FILTER: 'selectedTenantFilter',
  TENANT_PREPARATION_META: 'tenantPreparationMeta',
};

export interface UserData {
  nombre: string;
  apellido: string;
  email: string;
  celular: string | null;
  estado_solicitud: string;
  foto: string | null;
  idTipoSolicitado: string;
}

export interface SelectedTenant {
  tenantId: number;
  tenantSlug: string;
  tenantName: string;
  cantonName?: string | null;
  isPrimary?: boolean;
  center?: [number | null, number | null] | null;
  zoom?: number | null;
  bounds?: [[number | null, number | null], [number | null, number | null]] | null;
  boundaryGeoJson?: string | Record<string, any> | null;
  mapVersion?: string | null;
}

export interface TenantPreparationMeta {
  tenantId: number;
  preparedAt: string;
  mapPackVersion?: string | null;
  locationsCacheVersion?: string | null;
}

export interface InicioTenantSelection {
  countryId: number | null;
  cantonSlug: string | null;
  tenantSlug: string | null;
}

const sanitizeTenantForStorage = (tenant: SelectedTenant): SelectedTenant => {
  // AsyncStorage puede lanzar SQLITE_FULL cuando guardamos payloads grandes.
  // El boundary completo se resuelve desde la BD local cuando hace falta.
  return {
    ...tenant,
    boundaryGeoJson: null,
  };
};

const MAP_CACHE_PREFIXES = ['dashboard_data_cache_', 'locations_data_cache_'];

const clearMapCaches = async (): Promise<void> => {
  const keys = await AsyncStorage.getAllKeys();
  const mapCacheKeys = keys.filter((key) =>
    MAP_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))
  );
  if (mapCacheKeys.length > 0) {
    await AsyncStorage.multiRemove(mapCacheKeys);
  }
};

const isStorageFullError = (error: unknown): boolean => {
  const message = String((error as any)?.message || error || '');
  return message.includes('SQLITE_FULL') || message.includes('database or disk is full');
};

export const StorageService = {
  // Token
  async saveToken(token: string): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, token);
  },

  async getToken(): Promise<string | null> {
    return await AsyncStorage.getItem(STORAGE_KEYS.TOKEN);
  },

  async removeToken(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.TOKEN);
  },

  // User Data
  async saveUserData(userData: UserData): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(userData));
  },

  async getUserData(): Promise<UserData | null> {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.USER_DATA);
    return data ? JSON.parse(data) : null;
  },

  async removeUserData(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.USER_DATA);
  },

  // Offline map version
  async getOfflineMapVersion(): Promise<string | null> {
    return await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_MAP_VERSION);
  },

  async saveOfflineMapVersion(version: string): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.OFFLINE_MAP_VERSION, version);
  },

  // Selected Tenant
  async saveSelectedTenantId(id: number): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.SELECTED_TENANT_ID, String(id));
  },

  async getSelectedTenantId(): Promise<number | null> {
    const val = await AsyncStorage.getItem(STORAGE_KEYS.SELECTED_TENANT_ID);
    return val !== null ? parseInt(val, 10) : null;
  },

  async removeSelectedTenantId(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.SELECTED_TENANT_ID);
  },

  async saveSelectedTenant(tenant: SelectedTenant): Promise<void> {
    const safeTenant = sanitizeTenantForStorage(tenant);
    const values: [string, string][] = [
      [STORAGE_KEYS.SELECTED_TENANT, JSON.stringify(safeTenant)],
      [STORAGE_KEYS.SELECTED_TENANT_ID, String(safeTenant.tenantId)],
    ];
    try {
      await AsyncStorage.multiSet(values);
    } catch (error) {
      if (!isStorageFullError(error)) throw error;
      await clearMapCaches();
      await AsyncStorage.multiSet(values);
    }
  },

  async clearMapDataCaches(): Promise<void> {
    await clearMapCaches();
  },

  async getSelectedTenant(): Promise<SelectedTenant | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.SELECTED_TENANT);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SelectedTenant;
    } catch {
      return null;
    }
  },

  async removeSelectedTenant(): Promise<void> {
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.SELECTED_TENANT,
      STORAGE_KEYS.SELECTED_TENANT_ID,
      STORAGE_KEYS.TENANT_PREPARATION_META,
    ]);
  },

  async saveTenantPreparationMeta(meta: TenantPreparationMeta): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.TENANT_PREPARATION_META, JSON.stringify(meta));
  },

  async getTenantPreparationMeta(): Promise<TenantPreparationMeta | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.TENANT_PREPARATION_META);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as TenantPreparationMeta;
    } catch {
      return null;
    }
  },

  async removeTenantPreparationMeta(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.TENANT_PREPARATION_META);
  },

  // Inicio selector (país/cantón/tenant)
  async saveSelectedCountry(countryId: number | null): Promise<void> {
    if (countryId === null || countryId === undefined) {
      await AsyncStorage.removeItem(STORAGE_KEYS.SELECTED_COUNTRY);
      return;
    }
    await AsyncStorage.setItem(STORAGE_KEYS.SELECTED_COUNTRY, String(countryId));
  },

  async getSelectedCountry(): Promise<number | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.SELECTED_COUNTRY);
    if (raw == null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  },

  async saveSelectedCanton(cantonSlug: string | null): Promise<void> {
    if (!cantonSlug) {
      await AsyncStorage.removeItem(STORAGE_KEYS.SELECTED_CANTON);
      return;
    }
    await AsyncStorage.setItem(STORAGE_KEYS.SELECTED_CANTON, cantonSlug);
  },

  async getSelectedCanton(): Promise<string | null> {
    return AsyncStorage.getItem(STORAGE_KEYS.SELECTED_CANTON);
  },

  async saveSelectedTenantFilter(tenantSlug: string | null): Promise<void> {
    if (!tenantSlug) {
      await AsyncStorage.removeItem(STORAGE_KEYS.SELECTED_TENANT_FILTER);
      return;
    }
    await AsyncStorage.setItem(STORAGE_KEYS.SELECTED_TENANT_FILTER, tenantSlug);
  },

  async getSelectedTenantFilter(): Promise<string | null> {
    return AsyncStorage.getItem(STORAGE_KEYS.SELECTED_TENANT_FILTER);
  },

  async saveInicioTenantSelection(selection: InicioTenantSelection): Promise<void> {
    await Promise.all([
      this.saveSelectedCountry(selection.countryId),
      this.saveSelectedCanton(selection.cantonSlug),
      this.saveSelectedTenantFilter(selection.tenantSlug),
    ]);
  },

  async getInicioTenantSelection(): Promise<InicioTenantSelection> {
    const [countryId, cantonSlug, tenantSlug] = await Promise.all([
      this.getSelectedCountry(),
      this.getSelectedCanton(),
      this.getSelectedTenantFilter(),
    ]);
    return { countryId, cantonSlug, tenantSlug };
  },

  // Clear all
  async clearAll(): Promise<void> {
    await clearMapCaches();
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.TOKEN,
      STORAGE_KEYS.USER_DATA,
      STORAGE_KEYS.SELECTED_TENANT_ID,
      STORAGE_KEYS.SELECTED_TENANT,
      STORAGE_KEYS.SELECTED_COUNTRY,
      STORAGE_KEYS.SELECTED_CANTON,
      STORAGE_KEYS.SELECTED_TENANT_FILTER,
      STORAGE_KEYS.TENANT_PREPARATION_META,
      STORAGE_KEYS.OFFLINE_MAP_VERSION,
    ]);
  },
};
