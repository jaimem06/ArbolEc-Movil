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

const HTTPS_URL_PATTERN = /^https:\/\//i;

const resolveBaseUrl = (rawBaseUrl: string): string => {
  const trimmed = (rawBaseUrl || '').trim();
  if (!trimmed) return '';

  if (!__DEV__) {
    // Solo HTTPS en release: por http el token viajaría en claro. Sin URL válida la app no llama a la API.
    if (HTTPS_URL_PATTERN.test(trimmed)) return trimmed.replace(/\/+$/, '');
    console.error('[API] BASE_URL debe usar https en release: el acceso a la API queda desactivado.');
    return '';
  }

  const isLocalhost = /:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(trimmed);
  if (!isLocalhost) return trimmed.replace(/\/+$/, '');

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
    // Fija el tenant principal del usuario autenticado. NO cambia el tenant activo de la sesión
    // (eso es ACTIVATE_TENANT): aplica desde el próximo login, que es cuando el JWT embebe el principal.
    SET_PRIMARY_TENANT: (tenantId: number) => `${API_BASE_URL}/user-tenants/me/primary/${tenantId}`,
    PUBLIC_TOKEN: `${API_BASE_URL}/auth/public-token`,
    // Cambia la contraseña de la cuenta con sesión (`contrasena`): deja como definitiva la temporal
    // que el administrador envió por correo al crear la cuenta. No disponible en sesión de evento.
    UPDATE_ACCOUNT: `${API_BASE_URL}/app-user/update-account`,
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
    COUNTRIES: `${API_BASE_URL}/countries`,
    CANTONS_WITH_TENANTS: `${API_BASE_URL}/cantons/with-tenants`,
    CANTON_BOUNDARY: (slug: string) => `${API_BASE_URL}/cantons/by-slug/${encodeURIComponent(slug)}/boundary`,
    // Used in selectService.ts createSite, verify if different from normal register
    SITE_REGISTER_GEO: `${API_BASE_URL}/geo/site/register-site`,
    SITE_REGISTER: `${API_BASE_URL}/site/register-site`,
    SITE_UPDATE: (id: number) => `${API_BASE_URL}/site/${id}`, // PATCH for section update
  },

  // Tenants
  TENANT: {
    BOUNDARY: (slug: string) => `${API_BASE_URL}/tenants/${encodeURIComponent(slug)}/boundary`,
  },

  // Trees & Features
  TREE: {
    // Standard endpoints. POST /tree/register-tree quedó solo para administrador y no se usa: el
    // registro va por REGISTER_COMPLETE.
    UPDATE: (id: string) => `${API_BASE_URL}/tree/update-tree/${id}`,
    DISABLE: (id: string) => `${API_BASE_URL}/tree/delete/${id}`,
    ENABLE: (id: string) => `${API_BASE_URL}/tree/enable/${id}`,
    IS_VALID: (id: string) => `${API_BASE_URL}/tree/is-valid/${id}`,

    // Feature endpoints (legacy/web compat)
    FEATURE_GET: (id: string) => `${API_BASE_URL}/feature/${id}`,
    FEATURE_CREATE: (treeId: string) => `${API_BASE_URL}/feature/create-feature/${treeId}`,
    FEATURE_UPDATE: (treeId: string) => `${API_BASE_URL}/feature/update-feature/${treeId}`,

    // Inconveniences
    INCONVENIENCE_UPDATE: (treeId: string) => `${API_BASE_URL}/inconvenience/update-inconvenience/${treeId}`,

    // Photos
    PHOTO_UPLOAD: (treeId: string) => `${API_BASE_URL}/tree-photos/upload/${treeId}`,
    PHOTO_LIST: (treeId: string) => `${API_BASE_URL}/tree-photos/${treeId}`,
    PHOTO_DELETE: (photoId: number | string) => `${API_BASE_URL}/tree-photos/${photoId}`,
    PHOTO_SET_PRINCIPAL: (photoId: number | string) => `${API_BASE_URL}/tree-photos/${photoId}/principal`,

    // Locations
    LOCATIONS: `${API_BASE_URL}/feature/locations`,
    TENANT_LOCATIONS: `${API_BASE_URL}/tree/tenant-locations`,

    // New v2 unified registration endpoint
    REGISTER_COMPLETE: `${API_BASE_URL}/tree/register-complete`,

    // Preview/validate Plus Code before registration
    PREVIEW_GOOGLE_CODE: `${API_BASE_URL}/tree/preview-google-code`,

    // Count of trees registered by the current user in the active tenant
    MY_COUNT: `${API_BASE_URL}/tree/my-count`,

    // Público: resuelve código, plus code o UUID → { found, tree: { id, code } }
    RESOLVE: (identifier: string) => `${API_BASE_URL}/tree/resolve/${encodeURIComponent(identifier)}`,
  },

  // Reportes ciudadanos (crear y catálogo son públicos; el resto requiere sesión)
  CITIZEN_REPORTS: {
    PROBLEM_CATALOG: `${API_BASE_URL}/citizen-reports/problem-catalog`,
    CREATE: `${API_BASE_URL}/citizen-reports`,
    LIST: `${API_BASE_URL}/citizen-reports`,
    MY_ASSIGNED: `${API_BASE_URL}/citizen-reports/my-assigned`,
    DETAIL: (id: number) => `${API_BASE_URL}/citizen-reports/${id}`,
    ASSIGN: (id: number) => `${API_BASE_URL}/citizen-reports/${id}/assign`,
    STATUS: (id: number) => `${API_BASE_URL}/citizen-reports/${id}/status`,
    DISCARD: (id: number) => `${API_BASE_URL}/citizen-reports/${id}/discard`,
  },

  // Asignaciones usuario ↔ tenant (admin)
  USER_TENANTS: {
    LIST_BY_TENANT: (tenantId: number) => `${API_BASE_URL}/user-tenants?tenantId=${tenantId}`,
  },

  // Public Reports
  REPORTS: {
    DATA: `${API_BASE_URL}/public-reports/data`,
  },

  // Public Events
  PUBLIC_EVENTS: {
    FEEDBACK: `${API_BASE_URL}/public-events/feedback`,
  },

  // Catalogs (zone/site types)
  CATALOGS: {
    ZONE_TYPES: `${API_BASE_URL}/zone-types`,
    SITE_TYPES: `${API_BASE_URL}/site-types`,
  },

  // Sync
  SYNC: {
    MANIFEST: `${API_BASE_URL}/sync/manifest`,
    PUSH_TOKEN: `${API_BASE_URL}/app-user/push-token`,
    SITE_TENANTS: `${API_BASE_URL}/sync/site-tenants`,
    SITE_SECTIONS: `${API_BASE_URL}/sync/site-sections`,
  },
};
