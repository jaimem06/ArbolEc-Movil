import { BASE_URL } from '@env';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

/**
 * Centralized API configuration.
 * All backend endpoints are defined here to ensure consistency and maintainability.
 */

const getDevHost = (): string | null => {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    Constants.manifest2?.extra?.expoClient?.hostUri;

  if (!hostUri) return null;
  return hostUri.split(':')[0] || null;
};

const resolveBaseUrl = (rawBaseUrl: string): string => {
  const trimmed = (rawBaseUrl || '').trim();
  if (!trimmed) return '';

  const isLocalhost = /:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(trimmed);
  if (!__DEV__ || !isLocalhost) return trimmed.replace(/\/+$/, '');

  // On Android, adb reverse tcp:4000 tcp:4000 tunnels localhost to the host machine.
  // Replacing localhost with the LAN IP bypasses the tunnel and fails if the backend
  // only listens on 127.0.0.1. Keep localhost for Android so adb reverse works.
  if (Platform.OS === 'android') return trimmed.replace(/\/+$/, '');

  const devHost = getDevHost();
  const replacementHost = devHost;

  if (!replacementHost) return trimmed.replace(/\/+$/, '');

  const resolved = trimmed.replace(
    /:\/\/(localhost|127\.0\.0\.1)/i,
    `://${replacementHost}`
  );

  console.warn(`[API] BASE_URL local detectado. Usando ${resolved} para desarrollo móvil.`);
  return resolved.replace(/\/+$/, '');
};

const API_BASE_URL = resolveBaseUrl(BASE_URL);

export const API_CONFIG = {
  BASE_URL: API_BASE_URL,
  // Authentication
  AUTH: {
    LOGIN: `${API_BASE_URL}/auth/login`,
    VERIFY: `${API_BASE_URL}/auth/is-verify`,
    USER: (id: string | number) => `${API_BASE_URL}/app-user/${id}`,
    ACTIVATE_TENANT: `${API_BASE_URL}/auth/activate-tenant`,
    MY_TENANTS: `${API_BASE_URL}/user-tenants/me`,
  },

  // Metadata & Catalogs
  METADATA: {
    FEATURES: `${API_BASE_URL}/meta-feature`,
    CATEGORIES: `${API_BASE_URL}/category`,
    CATEGORY_TYPES: `${API_BASE_URL}/category-type`,
    CATEGORY_TYPES_BY_CAT: (catId: number) => `${API_BASE_URL}/category-type/category/${catId}`,
  },

  // Taxonomy
  TAXONOMY: {
    FAMILY: `${API_BASE_URL}/family`,
    FAMILY_REGISTER: `${API_BASE_URL}/family/register-family`,
    SPECIE: `${API_BASE_URL}/specie`,
    SPECIE_REGISTER: `${API_BASE_URL}/specie/register-specie`,
    SPECIE_BY_FAMILY: (familyId: number) => `${API_BASE_URL}/specie/filter-family/${familyId}`,
    PSEUDONYM: `${API_BASE_URL}/pseudonym`,
    PSEUDONYM_REGISTER: `${API_BASE_URL}/pseudonym/register-pseudonym`,
    PSEUDONYM_REGISTER_BATCH: `${API_BASE_URL}/pseudonym/register-pseudonym-batch`,
  },

  // Geography
  GEO: {
    SITE: `${API_BASE_URL}/site`,
    // Used in selectService.ts createSite, verify if different from normal register
    SITE_REGISTER_GEO: `${API_BASE_URL}/geo/site/register-site`,
    SITE_REGISTER: `${API_BASE_URL}/site/register-site`,
    SITE_UPDATE: (id: number) => `${API_BASE_URL}/site/${id}`, // PATCH for section update
  },

  // Trees & Features
  TREE: {
    // Standard endpoints
    REGISTER: `${API_BASE_URL}/tree/register-tree`,
    UPDATE: (id: string) => `${API_BASE_URL}/tree/update-tree/${id}`,
    IS_VALID: (id: string) => `${API_BASE_URL}/tree/is-valid/${id}`,

    // Feature endpoints (legacy/web compat)
    FEATURE_GET: (id: string) => `${API_BASE_URL}/feature/${id}`,
    FEATURE_CREATE: (treeId: string) => `${API_BASE_URL}/feature/create-feature/${treeId}`,
    FEATURE_UPDATE: (treeId: string) => `${API_BASE_URL}/feature/update-feature/${treeId}`,

    // Inconveniences
    INCONVENIENCE_UPDATE: (treeId: string) => `${API_BASE_URL}/inconvenience/update-inconvenience/${treeId}`,

    // Photos
    PHOTO_UPLOAD: (treeId: string) => `${API_BASE_URL}/tree-photos/upload/${treeId}`,

    // Locations
    LOCATIONS: `${API_BASE_URL}/feature/locations`,

    // New v2 unified registration endpoint
    REGISTER_COMPLETE: `${API_BASE_URL}/tree/register-complete`,
  },

  // Public Reports
  REPORTS: {
    DATA: `${API_BASE_URL}/public-reports/data`,
  },
};
