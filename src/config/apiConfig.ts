import { BASE_URL } from '@env';

/**
 * Centralized API configuration.
 * All backend endpoints are defined here to ensure consistency and maintainability.
 */

export const API_CONFIG = {
  BASE_URL,
  // Authentication
  AUTH: {
    LOGIN: `${BASE_URL}/auth/login`,
    VERIFY: `${BASE_URL}/auth/is-verify`,
    USER: (id: string | number) => `${BASE_URL}/app-user/${id}`,
  },

  // Metadata & Catalogs
  METADATA: {
    FEATURES: `${BASE_URL}/meta-feature`,
    CATEGORIES: `${BASE_URL}/category`,
    CATEGORY_TYPES: `${BASE_URL}/category-type`,
    CATEGORY_TYPES_BY_CAT: (catId: number) => `${BASE_URL}/category-type/category/${catId}`,
  },

  // Taxonomy
  TAXONOMY: {
    FAMILY: `${BASE_URL}/family`,
    FAMILY_REGISTER: `${BASE_URL}/family/register-family`,
    SPECIE: `${BASE_URL}/specie`,
    SPECIE_REGISTER: `${BASE_URL}/specie/register-specie`,
    SPECIE_BY_FAMILY: (familyId: number) => `${BASE_URL}/specie/filter-family/${familyId}`,
    PSEUDONYM: `${BASE_URL}/pseudonym`,
    PSEUDONYM_REGISTER: `${BASE_URL}/taxonomy/pseudonym/register-pseudonym`,
    PSEUDONYM_REGISTER_BATCH: `${BASE_URL}/pseudonym/register-pseudonym-batch`,
  },

  // Geography
  GEO: {
    SITE: `${BASE_URL}/site`,
    // Used in selectService.ts createSite, verify if different from normal register
    SITE_REGISTER_GEO: `${BASE_URL}/geo/site/register-site`,
    SITE_REGISTER: `${BASE_URL}/site/register-site`,
    SITE_UPDATE: (id: number) => `${BASE_URL}/site/${id}`, // PATCH for section update
  },

  // Trees & Features
  TREE: {
    // Standard endpoints
    REGISTER: `${BASE_URL}/tree/register-tree`,
    UPDATE: (id: string) => `${BASE_URL}/tree/update-tree/${id}`,
    IS_VALID: (id: string) => `${BASE_URL}/tree/is-valid/${id}`,

    // Feature endpoints (legacy/web compat)
    FEATURE_GET: (id: string) => `${BASE_URL}/feature/${id}`,
    FEATURE_CREATE: (treeId: string) => `${BASE_URL}/feature/create-feature/${treeId}`,
    FEATURE_UPDATE: (treeId: string) => `${BASE_URL}/feature/update-feature/${treeId}`,

    // Inconveniences
    INCONVENIENCE_UPDATE: (treeId: string) => `${BASE_URL}/inconvenience/update-inconvenience/${treeId}`,

    // Photos
    PHOTO_UPLOAD: (treeId: string) => `${BASE_URL}/tree-photos/upload/${treeId}`,

    // Locations
    LOCATIONS: `${BASE_URL}/feature/locations`,

    // New v2 unified registration endpoint
    REGISTER_COMPLETE: `${BASE_URL}/tree/register-complete`,
  },

  // Public Reports
  REPORTS: {
    DATA: `${BASE_URL}/public-reports/data`,
  },
};
