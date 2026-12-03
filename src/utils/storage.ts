import AsyncStorage from '@react-native-async-storage/async-storage';
import SecureStorage from '@modules/auth/data/secureStorage';

const STORAGE_KEYS = {
  USER_DATA: 'userData',
  OFFLINE_MAP_VERSION: 'offlineMap_lastDownloaded',
  SELECTED_TENANT_ID: 'selectedTenantId',
  SELECTED_TENANT: 'selectedTenant',
  SELECTED_COUNTRY: 'selectedCountry',
  SELECTED_CANTON: 'selectedCanton',
  SELECTED_TENANT_FILTER: 'selectedTenantFilter',
  TENANT_PREPARATION_META: 'tenantPreparationMeta',
  TENANT_PREPARATION_META_PREFIX: 'tenantPreparationMeta:',
  INVENTORY_TENANTS_PREFIX: 'inventoryTenants:',
  PUBLIC_MODE: 'isPublicMode',
  EVENT_ID: 'eventId',
  EVENT_END_DATE: 'eventEndDate',
  EVENT_START_DATE: 'eventStartDate',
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
  /** Permisos efectivos de la asignación en este tenant; ausentes = permitido (backend sin el campo). */
  canRegister?: boolean;
  canUpdate?: boolean;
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
  // Token de sesión: en el almacén cifrado del sistema (expo-secure-store), nunca en AsyncStorage.
  async saveToken(token: string): Promise<void> {
    await SecureStorage.setToken(token);
  },

  async getToken(): Promise<string | null> {
    return await SecureStorage.getToken();
  },

  async removeToken(): Promise<void> {
    await SecureStorage.removeToken();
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

  // Resolver canónico del tenant activo. El tenant activo se guarda en DOS claves:
  // `selectedTenantId` (escalar, escrito en login/splash/drawer/activate) y el objeto
  // `selectedTenant` (escrito solo al preparar el tenant). Si divergen, una pantalla puede
  // mostrar datos de un tenant y otra de otro (p. ej. el mapa muestra borradores que "Mis
  // Registros" no encuentra). Este resolver lee ambas, loguea el mismatch (no lo esconde) y
  // entrega un único `tenantId`. Canon: preferir el escalar (lo usan guardado y sync).
  async getSelectedTenantContext(): Promise<{
    scalarId: number | null;
    objectId: number | null;
    tenantId: number | null;
    mismatch: boolean;
  }> {
    const [scalarRaw, objectRaw] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.SELECTED_TENANT_ID),
      AsyncStorage.getItem(STORAGE_KEYS.SELECTED_TENANT),
    ]);

    const toValidId = (value: unknown): number | null =>
      typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

    const scalarId = scalarRaw !== null ? toValidId(parseInt(scalarRaw, 10)) : null;

    let objectId: number | null = null;
    if (objectRaw) {
      try {
        objectId = toValidId((JSON.parse(objectRaw) as SelectedTenant)?.tenantId);
      } catch {
        objectId = null;
      }
    }

    const mismatch = scalarId !== null && objectId !== null && scalarId !== objectId;
    if (mismatch) {
      console.error(
        '[tenant] mismatch entre selectedTenantId y selectedTenant.tenantId',
        { scalarId, objectId }
      );
    }

    return { scalarId, objectId, tenantId: scalarId ?? objectId, mismatch };
  },

  async removeSelectedTenantId(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.SELECTED_TENANT_ID);
  },

  // Tenants cuyo inventario se descarga y lista junto al activo (alcance por cantón; lo decide el servidor).
  async saveInventoryTenantIds(activeTenantId: number, tenantIds: number[]): Promise<void> {
    await AsyncStorage.setItem(`${STORAGE_KEYS.INVENTORY_TENANTS_PREFIX}${activeTenantId}`, JSON.stringify(tenantIds));
  },

  async getInventoryTenantIds(activeTenantId: number): Promise<number[]> {
    try {
      const raw = await AsyncStorage.getItem(`${STORAGE_KEYS.INVENTORY_TENANTS_PREFIX}${activeTenantId}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0) : [];
    } catch {
      return [];
    }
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

  async clearAllCachesExceptAuth(): Promise<void> {
    await clearMapCaches();
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.OFFLINE_MAP_VERSION,
      STORAGE_KEYS.TENANT_PREPARATION_META,
    ]);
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
    const serialized = JSON.stringify(meta);
    await AsyncStorage.multiSet([
      [STORAGE_KEYS.TENANT_PREPARATION_META, serialized],
      [`${STORAGE_KEYS.TENANT_PREPARATION_META_PREFIX}${meta.tenantId}`, serialized],
    ]);
  },

  async getTenantPreparationMeta(tenantId?: number | null): Promise<TenantPreparationMeta | null> {
    const tenantKey = tenantId
      ? `${STORAGE_KEYS.TENANT_PREPARATION_META_PREFIX}${tenantId}`
      : STORAGE_KEYS.TENANT_PREPARATION_META;
    const raw = await AsyncStorage.getItem(tenantKey);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as TenantPreparationMeta;
      if (tenantId && parsed.tenantId !== tenantId) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  async removeTenantPreparationMeta(tenantId?: number | null): Promise<void> {
    if (tenantId) {
      await AsyncStorage.removeItem(`${STORAGE_KEYS.TENANT_PREPARATION_META_PREFIX}${tenantId}`);
      return;
    }
    const keys = await AsyncStorage.getAllKeys();
    const preparationKeys = keys.filter((key) =>
      key === STORAGE_KEYS.TENANT_PREPARATION_META ||
      key.startsWith(STORAGE_KEYS.TENANT_PREPARATION_META_PREFIX)
    );
    if (preparationKeys.length > 0) {
      await AsyncStorage.multiRemove(preparationKeys);
    }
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

  // Test session ID (compat: eventId)
  async saveEventId(eventId: number): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.EVENT_ID, String(eventId));
  },

  async getEventId(): Promise<number | null> {
    const val = await AsyncStorage.getItem(STORAGE_KEYS.EVENT_ID);
    return val !== null ? parseInt(val, 10) : null;
  },

  async removeEventId(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.EVENT_ID);
  },

  // Test session end date (compat: eventEndDate)
  async saveEventEndDate(isoDate: string): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.EVENT_END_DATE, isoDate);
  },

  async getEventEndDate(): Promise<string | null> {
    return await AsyncStorage.getItem(STORAGE_KEYS.EVENT_END_DATE);
  },

  // Test session start date (compat: eventStartDate)
  async saveEventStartDate(isoDate: string): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.EVENT_START_DATE, isoDate);
  },

  async getEventStartDate(): Promise<string | null> {
    return await AsyncStorage.getItem(STORAGE_KEYS.EVENT_START_DATE);
  },

  // Aliases for test mode semantics
  async saveTestSessionId(testSessionId: number): Promise<void> {
    await this.saveEventId(testSessionId);
  },

  async getTestSessionId(): Promise<number | null> {
    return await this.getEventId();
  },

  async removeTestSessionId(): Promise<void> {
    await this.removeEventId();
  },

  async saveTestModeEndDate(isoDate: string): Promise<void> {
    await this.saveEventEndDate(isoDate);
  },

  async getTestModeEndDate(): Promise<string | null> {
    return await this.getEventEndDate();
  },

  async saveTestModeStartDate(isoDate: string): Promise<void> {
    await this.saveEventStartDate(isoDate);
  },

  async getTestModeStartDate(): Promise<string | null> {
    return await this.getEventStartDate();
  },

  // Public Mode
  async savePublicMode(value: boolean): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.PUBLIC_MODE, value ? 'true' : 'false');
  },

  async getPublicMode(): Promise<boolean> {
    const val = await AsyncStorage.getItem(STORAGE_KEYS.PUBLIC_MODE);
    return val === 'true';
  },

  async removePublicMode(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.PUBLIC_MODE);
  },

  // Clear all
  async clearAll(): Promise<void> {
    await clearMapCaches();
    await this.removeTenantPreparationMeta();
    await SecureStorage.removeToken();
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.USER_DATA,
      STORAGE_KEYS.SELECTED_TENANT_ID,
      STORAGE_KEYS.SELECTED_TENANT,
      STORAGE_KEYS.SELECTED_COUNTRY,
      STORAGE_KEYS.SELECTED_CANTON,
      STORAGE_KEYS.SELECTED_TENANT_FILTER,
      STORAGE_KEYS.OFFLINE_MAP_VERSION,
      STORAGE_KEYS.PUBLIC_MODE,
      STORAGE_KEYS.EVENT_ID,
      STORAGE_KEYS.EVENT_END_DATE,
      STORAGE_KEYS.EVENT_START_DATE,
    ]);
  },
};
