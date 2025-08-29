import { initDatabase } from '../../db/db';
import { SeedService } from '../seed/SeedService';
import { syncService } from '../sync/SyncService';
import { mapboxOfflineService } from '../mapbox/OfflineService';
import SecureStorageService from '../auth/secureStorage';

/**
 * Main offline initialization service
 * This should be called once during app startup
 */
export class OfflineInitService {
  private static isInitialized = false;
  private static initPromise: Promise<void> | null = null;

  /**
   * Initialize the offline-first system
   */
  static async initialize(): Promise<void> {
    if (this.isInitialized) {
      console.log('[OfflineInit] Already initialized');
      return;
    }

    if (this.initPromise) {
      console.log('[OfflineInit] Initialization in progress, waiting...');
      return this.initPromise;
    }

    this.initPromise = this.performInitialization();
    
    try {
      await this.initPromise;
      this.isInitialized = true;
      console.log('[OfflineInit] Offline system initialized successfully');
    } catch (error) {
      this.initPromise = null;
      console.error('[OfflineInit] Failed to initialize offline system:', error);
      throw error;
    }
  }

  /**
   * Internal initialization implementation
   */
  private static async performInitialization(): Promise<void> {
    console.log('[OfflineInit] Starting offline system initialization...');

    try {
      // Step 1: Initialize database and run migrations
      console.log('[OfflineInit] Step 1: Initializing database...');
      await initDatabase();

      // Step 2: Load seed data if needed
      console.log('[OfflineInit] Step 2: Loading seed data...');
      await SeedService.loadSeedsIfNeeded();

      // Step 3: Initialize mapbox offline service
      console.log('[OfflineInit] Step 3: Initializing Mapbox offline service...');
      await mapboxOfflineService.initialize();

      // Step 4: Start sync service
      console.log('[OfflineInit] Step 4: Starting sync service...');
      await syncService.start();

      console.log('[OfflineInit] All services initialized successfully');
    } catch (error) {
      console.error('[OfflineInit] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Check if the system is initialized
   */
  static isSystemInitialized(): boolean {
    return this.isInitialized;
  }

  /**
   * Get initialization status and stats
   */
  static async getStatus(): Promise<{
    isInitialized: boolean;
    seedStats: any;
    syncStatus: any;
    mapboxStats: any;
    isAuthenticated: boolean;
  }> {
    try {
      const [seedStats, syncStatus, mapboxStats, isAuthenticated] = await Promise.all([
        SeedService.getStats(),
        syncService.getStatus(),
        mapboxOfflineService.getStorageStats(),
        SecureStorageService.isAuthenticated()
      ]);

      return {
        isInitialized: this.isInitialized,
        seedStats,
        syncStatus,
        mapboxStats,
        isAuthenticated
      };
    } catch (error) {
      console.error('[OfflineInit] Failed to get status:', error);
      return {
        isInitialized: this.isInitialized,
        seedStats: null,
        syncStatus: null,
        mapboxStats: null,
        isAuthenticated: false
      };
    }
  }

  /**
   * Force reinitialize the system (for development/testing)
   */
  static async reinitialize(): Promise<void> {
    console.log('[OfflineInit] Force reinitializing system...');
    
    this.isInitialized = false;
    this.initPromise = null;
    
    // Stop sync service
    await syncService.stop();
    
    // Reinitialize
    await this.initialize();
  }

  /**
   * Hard reset - clear all offline data (for QA/testing)
   */
  static async hardReset(): Promise<void> {
    console.log('[OfflineInit] Performing hard reset...');
    
    try {
      // Stop sync service
      await syncService.stop();
      
      // Clear all data
      await Promise.all([
        SeedService.clearSeeds(),
        mapboxOfflineService.clearAllPacks(),
        SecureStorageService.clearAuthData()
      ]);
      
      this.isInitialized = false;
      this.initPromise = null;
      
      console.log('[OfflineInit] Hard reset completed');
    } catch (error) {
      console.error('[OfflineInit] Hard reset failed:', error);
      throw error;
    }
  }

  /**
   * Initialize for production (auto-start sync, download offline packs, etc.)
   */
  static async initializeForProduction(): Promise<void> {
    await this.initialize();
    
    try {
      // Trigger initial sync if authenticated
      const isAuthenticated = await SecureStorageService.isAuthenticated();
      if (isAuthenticated) {
        console.log('[OfflineInit] Triggering initial sync...');
        syncService.sync().catch(error => {
          console.warn('[OfflineInit] Initial sync failed:', error);
        });
      }

      // Ensure at least one offline region is available
      const regions = await mapboxOfflineService.getAllRegions();
      if (regions.length === 0) {
        console.log('[OfflineInit] No offline regions found, creating default region...');
        mapboxOfflineService.ensureOfflineRegion('Quito').catch(error => {
          console.warn('[OfflineInit] Failed to create default offline region:', error);
        });
      }
    } catch (error) {
      console.warn('[OfflineInit] Production initialization warnings:', error);
      // Don't throw - these are non-critical for app functionality
    }
  }
}

// Convenience export
export const offlineInit = OfflineInitService;