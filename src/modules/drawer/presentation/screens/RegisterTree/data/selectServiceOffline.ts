import { CatalogsRepo } from '../../../../../../repositories';
import type { Family, Specie, Parish, CommonName, Site } from '../../../../../../db/types';

/**
 * Offline-first select service
 * Replaces the original selectService.ts with repository-based data access
 */

// Re-export types for compatibility
export type { Family, Specie, Parish, CommonName, Site };

/**
 * Get all families from local catalog
 */
export const fetchFamilies = async (): Promise<Family[]> => {
  try {
    return await CatalogsRepo.getFamilies();
  } catch (error) {
    console.error('[SelectService] Failed to fetch families:', error);
    return [];
  }
};

/**
 * Get all species from local catalog
 */
export const fetchSpecies = async (): Promise<Specie[]> => {
  try {
    return await CatalogsRepo.getSpecies();
  } catch (error) {
    console.error('[SelectService] Failed to fetch species:', error);
    return [];
  }
};

/**
 * Get all parishes from local catalog
 */
export const fetchParishes = async (): Promise<Parish[]> => {
  try {
    return await CatalogsRepo.getParishes();
  } catch (error) {
    console.error('[SelectService] Failed to fetch parishes:', error);
    return [];
  }
};

/**
 * Get all common names from local catalog
 */
export const fetchCommonNames = async (): Promise<CommonName[]> => {
  try {
    return await CatalogsRepo.getCommonNames();
  } catch (error) {
    console.error('[SelectService] Failed to fetch common names:', error);
    return [];
  }
};

/**
 * Get all sites from local catalog
 */
export const fetchSites = async (): Promise<Site[]> => {
  try {
    return await CatalogsRepo.getSites();
  } catch (error) {
    console.error('[SelectService] Failed to fetch sites:', error);
    return [];
  }
};

// Filter helpers (same logic as original service)
export const getSpeciesByFamily = (species: Specie[], familyId?: number) =>
  !familyId ? [] : species.filter(s => s.familyId === familyId);

export const getCommonNamesBySpecie = (commons: CommonName[], specieId?: number) =>
  !specieId ? [] : commons.filter(cn => cn.specieId === specieId);

export const getSitesByParish = (sites: Site[], parishId?: number) =>
  !parishId ? [] : sites.filter(s => s.parishId === parishId);

export const getSitesByType = (sites: Site[], siteType?: string) =>
  !siteType ? [] : sites.filter(s => s.type === siteType);

export const getSitesByParishAndType = (sites: Site[], parishId?: number, siteType?: string) => {
  let filtered = sites;
  if (parishId) filtered = filtered.filter(s => s.parishId === parishId);
  if (siteType) filtered = filtered.filter(s => s.type === siteType);
  return filtered;
};

// Unique options for UI
export const uniqueSiteTypes = (sites: Site[]) => 
  Array.from(new Set(sites.map(s => s.type))).sort();

/**
 * Get all catalog data at once (for forms that need multiple catalogs)
 */
export const fetchAllCatalogs = async () => {
  try {
    const [families, species, parishes, commonNames, sites] = await Promise.all([
      fetchFamilies(),
      fetchSpecies(),
      fetchParishes(),
      fetchCommonNames(),
      fetchSites()
    ]);

    return {
      families,
      species,
      parishes,
      commonNames,
      sites
    };
  } catch (error) {
    console.error('[SelectService] Failed to fetch all catalogs:', error);
    return {
      families: [] as Family[],
      species: [] as Specie[],
      parishes: [] as Parish[],
      commonNames: [] as CommonName[],
      sites: [] as Site[]
    };
  }
};

/**
 * Check if catalogs are available
 */
export const areCatalogsAvailable = async (): Promise<boolean> => {
  try {
    const families = await fetchFamilies();
    return families.length > 0;
  } catch (error) {
    console.error('[SelectService] Failed to check catalog availability:', error);
    return false;
  }
};