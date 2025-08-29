import { CatalogsRepo } from '../../repositories';
import { getKV, setKV } from '../../db/db';
import type { Family, Specie, Parish, CommonName, Site } from '../../db/types';

// Import seed data
import familiesData from '../../assets/seeds/families.json';
import speciesData from '../../assets/seeds/species.json';
import parishesData from '../../assets/seeds/parishes.json';
import commonNamesData from '../../assets/seeds/commonNames.json';
import sitesData from '../../assets/seeds/sites.json';

/**
 * Seed service for loading initial catalog data
 */
export class SeedService {
  private static readonly SEED_VERSION = '1.0.0';
  private static readonly SEED_VERSION_KEY = 'seed_version';

  /**
   * Load seed data if not already loaded
   */
  static async loadSeedsIfNeeded(): Promise<void> {
    try {
      console.log('[Seeds] Checking if seeds need to be loaded...');
      
      const currentVersion = await getKV(this.SEED_VERSION_KEY);
      
      if (currentVersion === this.SEED_VERSION) {
        console.log('[Seeds] Seeds already loaded for current version');
        return;
      }

      console.log('[Seeds] Loading seed data...');
      await this.loadAllSeeds();
      
      // Mark seeds as loaded
      await setKV(this.SEED_VERSION_KEY, this.SEED_VERSION);
      
      console.log('[Seeds] Seed data loaded successfully');
    } catch (error) {
      console.error('[Seeds] Failed to load seed data:', error);
      throw error;
    }
  }

  /**
   * Force reload all seed data
   */
  static async reloadSeeds(): Promise<void> {
    console.log('[Seeds] Force reloading seed data...');
    
    try {
      await this.loadAllSeeds();
      await setKV(this.SEED_VERSION_KEY, this.SEED_VERSION);
      
      console.log('[Seeds] Seed data reloaded successfully');
    } catch (error) {
      console.error('[Seeds] Failed to reload seed data:', error);
      throw error;
    }
  }

  /**
   * Load all seed data into catalogs
   */
  private static async loadAllSeeds(): Promise<void> {
    const startTime = Date.now();

    try {
      // Load all catalog types in parallel
      await Promise.all([
        this.loadFamilies(),
        this.loadSpecies(),
        this.loadParishes(),
        this.loadCommonNames(),
        this.loadSites()
      ]);

      const loadTime = Date.now() - startTime;
      console.log(`[Seeds] All catalogs loaded in ${loadTime}ms`);
    } catch (error) {
      console.error('[Seeds] Failed to load all seeds:', error);
      throw error;
    }
  }

  /**
   * Load families catalog
   */
  private static async loadFamilies(): Promise<void> {
    try {
      const families: Family[] = familiesData;
      await CatalogsRepo.setFamilies(families);
      console.log(`[Seeds] Loaded ${families.length} families`);
    } catch (error) {
      console.error('[Seeds] Failed to load families:', error);
      throw error;
    }
  }

  /**
   * Load species catalog
   */
  private static async loadSpecies(): Promise<void> {
    try {
      const species: Specie[] = speciesData;
      await CatalogsRepo.setSpecies(species);
      console.log(`[Seeds] Loaded ${species.length} species`);
    } catch (error) {
      console.error('[Seeds] Failed to load species:', error);
      throw error;
    }
  }

  /**
   * Load parishes catalog
   */
  private static async loadParishes(): Promise<void> {
    try {
      const parishes: Parish[] = parishesData;
      await CatalogsRepo.setParishes(parishes);
      console.log(`[Seeds] Loaded ${parishes.length} parishes`);
    } catch (error) {
      console.error('[Seeds] Failed to load parishes:', error);
      throw error;
    }
  }

  /**
   * Load common names catalog
   */
  private static async loadCommonNames(): Promise<void> {
    try {
      const commonNames: CommonName[] = commonNamesData;
      await CatalogsRepo.setCommonNames(commonNames);
      console.log(`[Seeds] Loaded ${commonNames.length} common names`);
    } catch (error) {
      console.error('[Seeds] Failed to load common names:', error);
      throw error;
    }
  }

  /**
   * Load sites catalog
   */
  private static async loadSites(): Promise<void> {
    try {
      const sites: Site[] = sitesData;
      await CatalogsRepo.setSites(sites);
      console.log(`[Seeds] Loaded ${sites.length} sites`);
    } catch (error) {
      console.error('[Seeds] Failed to load sites:', error);
      throw error;
    }
  }

  /**
   * Get seed statistics
   */
  static async getStats(): Promise<{
    version: string | null;
    catalogCounts: Record<string, number>;
    lastLoaded: string | null;
  }> {
    try {
      const version = await getKV(this.SEED_VERSION_KEY);
      
      const [families, species, parishes, commonNames, sites] = await Promise.all([
        CatalogsRepo.getFamilies(),
        CatalogsRepo.getSpecies(),
        CatalogsRepo.getParishes(),
        CatalogsRepo.getCommonNames(),
        CatalogsRepo.getSites()
      ]);

      return {
        version,
        catalogCounts: {
          families: families.length,
          species: species.length,
          parishes: parishes.length,
          commonNames: commonNames.length,
          sites: sites.length
        },
        lastLoaded: version ? new Date().toISOString() : null
      };
    } catch (error) {
      console.error('[Seeds] Failed to get stats:', error);
      return {
        version: null,
        catalogCounts: {},
        lastLoaded: null
      };
    }
  }

  /**
   * Clear all seed data
   */
  static async clearSeeds(): Promise<void> {
    try {
      console.log('[Seeds] Clearing all seed data...');
      
      await CatalogsRepo.clear();
      await setKV(this.SEED_VERSION_KEY, '');
      
      console.log('[Seeds] All seed data cleared');
    } catch (error) {
      console.error('[Seeds] Failed to clear seed data:', error);
      throw error;
    }
  }

  /**
   * Check if seeds are loaded
   */
  static async areSeedsLoaded(): Promise<boolean> {
    try {
      const version = await getKV(this.SEED_VERSION_KEY);
      return version === this.SEED_VERSION;
    } catch (error) {
      console.error('[Seeds] Failed to check if seeds are loaded:', error);
      return false;
    }
  }
}