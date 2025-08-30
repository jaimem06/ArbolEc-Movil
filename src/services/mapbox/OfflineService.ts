import MapboxGL from '@rnmapbox/maps';
import { CatalogsRepo } from '../../repositories';
import { getKV, setKV } from '../../db/db';

export interface OfflineRegion {
  id: string;
  name: string;
  bounds: [number, number, number, number]; // [west, south, east, north]
  minZoom: number;
  maxZoom: number;
  styleURL: string;
  progress: number;
  status: 'pending' | 'downloading' | 'complete' | 'error';
  createdAt: number;
  updatedAt: number;
}

export interface DownloadProgress {
  regionId: string;
  completedResourceCount: number;
  totalResourceCount: number;
  percentage: number;
  isComplete: boolean;
}

/**
 * Service for managing Mapbox offline tile packs
 */
export class MapboxOfflineService {
  private static readonly OFFLINE_REGIONS_KEY = 'offline_regions';
  private downloadListeners: Map<string, (progress: DownloadProgress) => void> = new Map();

  /**
   * Initialize offline manager
   */
  async initialize(): Promise<void> {
    try {
      // Set up offline pack progress listeners
      this.setupProgressListeners();
      console.log('[MapboxOffline] Service initialized');
    } catch (error) {
      console.error('[MapboxOffline] Failed to initialize:', error);
      throw error;
    }
  }

  /**
   * Get predefined regions for Ecuador
   */
  getPredefinedRegions(): Omit<OfflineRegion, 'id' | 'progress' | 'status' | 'createdAt' | 'updatedAt'>[] {
    return [
      {
        name: 'Quito',
        bounds: [-78.6, -0.35, -78.35, -0.05], // [west, south, east, north]
        minZoom: 10,
        maxZoom: 16,
        styleURL: MapboxGL.StyleURL.Satellite
      },
      {
        name: 'Guayaquil',
        bounds: [-80.1, -2.35, -79.8, -2.05],
        minZoom: 10,
        maxZoom: 16,
        styleURL: MapboxGL.StyleURL.Satellite
      },
      {
        name: 'Cuenca',
        bounds: [-79.1, -2.95, -78.9, -2.85],
        minZoom: 10,
        maxZoom: 16,
        styleURL: MapboxGL.StyleURL.Satellite
      }
    ];
  }

  /**
   * Create and start downloading an offline pack
   */
  async createOfflinePack(region: Omit<OfflineRegion, 'id' | 'progress' | 'status' | 'createdAt' | 'updatedAt'>): Promise<string> {
    try {
      const regionId = `region_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const offlineRegion: OfflineRegion = {
        id: regionId,
        ...region,
        progress: 0,
        status: 'pending',
        createdAt: Date.now(),
        updatedAt: Date.now()
      };

      console.log(`[MapboxOffline] Creating offline pack: ${region.name}`);

      // Save region metadata
      await this.saveRegionMetadata(offlineRegion);

      // Start download
      await this.startDownload(offlineRegion);

      return regionId;
    } catch (error) {
      console.error('[MapboxOffline] Failed to create offline pack:', error);
      throw error;
    }
  }

  /**
   * Start downloading a region
   */
  private async startDownload(region: OfflineRegion): Promise<void> {
    try {
      // Update status to downloading
      region.status = 'downloading';
      region.updatedAt = Date.now();
      await this.saveRegionMetadata(region);

      const options = {
        name: region.id,
        styleURL: region.styleURL,
        bounds: [
          [region.bounds[0], region.bounds[1]], // [west, south]
          [region.bounds[2], region.bounds[3]]  // [east, north]
        ] as [[number, number], [number, number]],
        minZoom: region.minZoom,
        maxZoom: region.maxZoom,
        metadata: {
          name: region.name,
          createdAt: region.createdAt
        }
      };

      // Create the offline pack
      await MapboxGL.offlineManager.createPack(options, (region, status) => {
        this.handleDownloadProgress(region.name, status);
      });

      console.log(`[MapboxOffline] Started download for ${region.name}`);
    } catch (error) {
      console.error(`[MapboxOffline] Failed to start download for ${region.name}:`, error);
      
      // Update status to error
      region.status = 'error';
      region.updatedAt = Date.now();
      await this.saveRegionMetadata(region);
      
      throw error;
    }
  }

  /**
   * Handle download progress updates
   */
  private async handleDownloadProgress(regionId: string, status: any): Promise<void> {
    try {
      const region = await this.getRegionById(regionId);
      if (!region) return;

      const percentage = status.totalResourceCount > 0 
        ? Math.round((status.completedResourceCount / status.totalResourceCount) * 100)
        : 0;

      const progress: DownloadProgress = {
        regionId,
        completedResourceCount: status.completedResourceCount,
        totalResourceCount: status.totalResourceCount,
        percentage,
        isComplete: status.isComplete || percentage >= 100
      };

      // Update region progress
      region.progress = percentage;
      region.status = progress.isComplete ? 'complete' : 'downloading';
      region.updatedAt = Date.now();
      await this.saveRegionMetadata(region);

      // Notify listeners
      const listener = this.downloadListeners.get(regionId);
      if (listener) {
        listener(progress);
      }

      console.log(`[MapboxOffline] ${region.name} progress: ${percentage}%`);
    } catch (error) {
      console.error('[MapboxOffline] Failed to handle progress update:', error);
    }
  }

  /**
   * Setup progress listeners
   */
  private setupProgressListeners(): void {
    // Note: @rnmapbox/maps v10.x offline manager progress handling
    // The exact API may vary, this is a general implementation
  }

  /**
   * Get all offline regions
   */
  async getAllRegions(): Promise<OfflineRegion[]> {
    try {
      const regionsData = await getKV(MapboxOfflineService.OFFLINE_REGIONS_KEY);
      if (!regionsData) return [];
      
      return JSON.parse(regionsData);
    } catch (error) {
      console.error('[MapboxOffline] Failed to get all regions:', error);
      return [];
    }
  }

  /**
   * Get region by ID
   */
  async getRegionById(id: string): Promise<OfflineRegion | null> {
    try {
      const regions = await this.getAllRegions();
      return regions.find(region => region.id === id) || null;
    } catch (error) {
      console.error('[MapboxOffline] Failed to get region by ID:', error);
      return null;
    }
  }

  /**
   * Save region metadata
   */
  private async saveRegionMetadata(region: OfflineRegion): Promise<void> {
    try {
      const regions = await this.getAllRegions();
      const existingIndex = regions.findIndex(r => r.id === region.id);
      
      if (existingIndex >= 0) {
        regions[existingIndex] = region;
      } else {
        regions.push(region);
      }
      
      await setKV(MapboxOfflineService.OFFLINE_REGIONS_KEY, JSON.stringify(regions));
    } catch (error) {
      console.error('[MapboxOffline] Failed to save region metadata:', error);
      throw error;
    }
  }

  /**
   * Delete offline pack
   */
  async deleteOfflinePack(regionId: string): Promise<void> {
    try {
      console.log(`[MapboxOffline] Deleting offline pack: ${regionId}`);

      // Remove from Mapbox
      await MapboxGL.offlineManager.deletePack(regionId);

      // Remove from metadata
      const regions = await this.getAllRegions();
      const filteredRegions = regions.filter(r => r.id !== regionId);
      await setKV(MapboxOfflineService.OFFLINE_REGIONS_KEY, JSON.stringify(filteredRegions));

      // Remove progress listener
      this.downloadListeners.delete(regionId);

      console.log(`[MapboxOffline] Deleted offline pack: ${regionId}`);
    } catch (error) {
      console.error('[MapboxOffline] Failed to delete offline pack:', error);
      throw error;
    }
  }

  /**
   * Subscribe to download progress
   */
  onDownloadProgress(regionId: string, listener: (progress: DownloadProgress) => void): () => void {
    this.downloadListeners.set(regionId, listener);
    
    return () => {
      this.downloadListeners.delete(regionId);
    };
  }

  /**
   * Check if region is available offline
   */
  async isRegionAvailable(regionId: string): Promise<boolean> {
    try {
      const region = await this.getRegionById(regionId);
      return region?.status === 'complete';
    } catch (error) {
      console.error('[MapboxOffline] Failed to check region availability:', error);
      return false;
    }
  }

  /**
   * Get total storage used by offline packs
   */
  async getStorageStats(): Promise<{
    totalPacks: number;
    completedPacks: number;
    totalSizeMB: number;
  }> {
    try {
      const regions = await this.getAllRegions();
      const completedPacks = regions.filter(r => r.status === 'complete').length;
      
      // Note: Exact storage size calculation depends on @rnmapbox/maps API
      // This is a placeholder implementation
      const estimatedSizeMB = completedPacks * 50; // Estimate 50MB per pack
      
      return {
        totalPacks: regions.length,
        completedPacks,
        totalSizeMB: estimatedSizeMB
      };
    } catch (error) {
      console.error('[MapboxOffline] Failed to get storage stats:', error);
      return {
        totalPacks: 0,
        completedPacks: 0,
        totalSizeMB: 0
      };
    }
  }

  /**
   * Ensure region is available for offline use
   */
  async ensureOfflineRegion(regionName: string): Promise<string> {
    try {
      // Check if region already exists
      const regions = await this.getAllRegions();
      const existingRegion = regions.find(r => r.name === regionName);
      
      if (existingRegion && existingRegion.status === 'complete') {
        console.log(`[MapboxOffline] Region ${regionName} already available`);
        return existingRegion.id;
      }

      // Find predefined region
      const predefinedRegions = this.getPredefinedRegions();
      const predefinedRegion = predefinedRegions.find(r => r.name === regionName);
      
      if (!predefinedRegion) {
        throw new Error(`Predefined region ${regionName} not found`);
      }

      // Create and download
      return await this.createOfflinePack(predefinedRegion);
    } catch (error) {
      console.error('[MapboxOffline] Failed to ensure offline region:', error);
      throw error;
    }
  }

  /**
   * Clear all offline packs
   */
  async clearAllPacks(): Promise<void> {
    try {
      console.log('[MapboxOffline] Clearing all offline packs...');
      
      const regions = await this.getAllRegions();
      
      // Delete all packs
      for (const region of regions) {
        try {
          await MapboxGL.offlineManager.deletePack(region.id);
        } catch (error) {
          console.warn(`[MapboxOffline] Failed to delete pack ${region.id}:`, error);
        }
      }
      
      // Clear metadata
      await setKV(MapboxOfflineService.OFFLINE_REGIONS_KEY, JSON.stringify([]));
      
      // Clear listeners
      this.downloadListeners.clear();
      
      console.log('[MapboxOffline] All offline packs cleared');
    } catch (error) {
      console.error('[MapboxOffline] Failed to clear all packs:', error);
      throw error;
    }
  }
}

// Singleton instance
export const mapboxOfflineService = new MapboxOfflineService();