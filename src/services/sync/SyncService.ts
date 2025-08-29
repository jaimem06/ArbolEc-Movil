import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import * as BackgroundFetch from 'expo-background-fetch';
import * as TaskManager from 'expo-task-manager';

import { serverApi, ApiError } from '../api/serverApi';
import { TreesRepo, TreeDetailsRepo, CatalogsRepo, QueueRepo } from '../../repositories';
import { getKV, setKV } from '../../db/db';
import type { 
  Tree, 
  TreeDetail, 
  SyncStatus, 
  SyncConflict,
  MutationQueueItem 
} from '../../db/types';

// Background task names
const BACKGROUND_SYNC_TASK = 'background-sync';
const SYNC_INTERVAL = 15 * 60 * 1000; // 15 minutes

/**
 * Sync service for offline-first data synchronization
 */
export class SyncService {
  private isActive: boolean = false;
  private currentSyncPromise: Promise<void> | null = null;
  private statusListeners: Array<(status: SyncStatus) => void> = [];
  private conflictListeners: Array<(conflict: SyncConflict) => void> = [];

  constructor() {
    this.registerBackgroundTask();
  }

  /**
   * Start sync service and network monitoring
   */
  async start(): Promise<void> {
    if (this.isActive) {
      console.log('[Sync] Service already active');
      return;
    }

    this.isActive = true;
    console.log('[Sync] Starting sync service');

    // Start network monitoring
    this.startNetworkWatcher();

    // Register background fetch
    await this.registerBackgroundFetch();

    // Emit initial status
    this.emitStatus();
  }

  /**
   * Stop sync service
   */
  async stop(): Promise<void> {
    this.isActive = false;
    console.log('[Sync] Stopping sync service');

    // Unregister background fetch
    await BackgroundFetch.unregisterTaskAsync(BACKGROUND_SYNC_TASK);

    this.emitStatus();
  }

  /**
   * Perform full synchronization (pull + push)
   */
  async sync(force: boolean = false): Promise<void> {
    if (!this.isActive && !force) {
      throw new Error('Sync service is not active');
    }

    // Prevent concurrent syncs
    if (this.currentSyncPromise) {
      console.log('[Sync] Sync already in progress, waiting...');
      return this.currentSyncPromise;
    }

    this.currentSyncPromise = this.performSync();
    
    try {
      await this.currentSyncPromise;
    } finally {
      this.currentSyncPromise = null;
    }
  }

  /**
   * Internal sync implementation
   */
  private async performSync(): Promise<void> {
    console.log('[Sync] Starting sync operation');
    this.emitStatus();

    try {
      // Check connectivity
      const isOnline = await this.checkConnectivity();
      if (!isOnline) {
        console.log('[Sync] No connectivity, skipping sync');
        return;
      }

      // Pull first (get server changes)
      await this.pullAll();

      // Then push (send local changes)
      await this.pushQueue();

      // Update last sync timestamps
      await setKV('last_sync', Date.now().toString());
      
      console.log('[Sync] Sync completed successfully');
    } catch (error) {
      console.error('[Sync] Sync failed:', error);
      throw error;
    } finally {
      this.emitStatus();
    }
  }

  /**
   * Pull all data from server (delta sync)
   */
  async pullAll(): Promise<void> {
    console.log('[Sync] Starting pull operation');

    try {
      // Get last pull timestamp
      const lastPullStr = await getKV('last_pull');
      const lastPull = lastPullStr ? parseInt(lastPullStr, 10) : 0;

      // Pull trees
      await this.pullTrees(lastPull);

      // Pull catalogs
      await this.pullCatalogs(lastPull);

      // Update last pull timestamp
      await setKV('last_pull', Date.now().toString());
      
      console.log('[Sync] Pull completed');
    } catch (error) {
      console.error('[Sync] Pull failed:', error);
      throw error;
    }
  }

  /**
   * Pull trees from server
   */
  private async pullTrees(since: number): Promise<void> {
    try {
      console.log(`[Sync] Pulling trees since ${since}`);
      
      const serverTrees = await serverApi.fetchTrees(since > 0 ? since : undefined);
      
      if (serverTrees.length === 0) {
        console.log('[Sync] No new trees from server');
        return;
      }

      console.log(`[Sync] Processing ${serverTrees.length} trees from server`);

      // Transform server data to local format
      const localTrees: Tree[] = serverTrees.map(serverTree => ({
        id: serverTree.id || serverTree.properties?.id,
        code: serverTree.code || serverTree.properties?.code,
        lat: serverTree.lat || serverTree.geometry?.coordinates?.[1] || 0,
        lng: serverTree.lng || serverTree.geometry?.coordinates?.[0] || 0,
        treeVerified: serverTree.treeVerified === 'Y' || serverTree.treeVerified === true,
        updatedAt: serverTree.updatedAt || Date.now(),
        deleted: serverTree.deleted === true || serverTree.deleted === 1
      }));

      // Apply conflict resolution and upsert
      for (const serverTree of localTrees) {
        await this.resolveTreeConflict(serverTree);
      }

      console.log(`[Sync] Successfully processed ${localTrees.length} trees`);
    } catch (error) {
      console.error('[Sync] Failed to pull trees:', error);
      throw error;
    }
  }

  /**
   * Pull catalogs from server
   */
  private async pullCatalogs(since: number): Promise<void> {
    try {
      console.log(`[Sync] Pulling catalogs since ${since}`);

      const catalogTypes = ['families', 'species', 'parishes', 'commonNames', 'sites'];
      
      for (const catalogType of catalogTypes) {
        try {
          const serverData = await serverApi.fetchCatalog(catalogType, since > 0 ? since : undefined);
          
          if (serverData.length > 0) {
            console.log(`[Sync] Processing ${serverData.length} ${catalogType} items`);
            
            // Transform and store catalog data
            const transformedData = this.transformCatalogData(catalogType, serverData);
            await CatalogsRepo.set(catalogType, transformedData);
          }
        } catch (error) {
          console.warn(`[Sync] Failed to pull ${catalogType}:`, error);
          // Continue with other catalogs
        }
      }

      console.log('[Sync] Catalogs pull completed');
    } catch (error) {
      console.error('[Sync] Failed to pull catalogs:', error);
      throw error;
    }
  }

  /**
   * Transform catalog data from server format to local format
   */
  private transformCatalogData(type: string, serverData: any[]): any[] {
    switch (type) {
      case 'families':
        return serverData.map(item => ({
          id: item.id_f || item.id,
          name: item.nombre || item.name
        }));
      
      case 'species':
        return serverData.map(item => ({
          id: item.id_e || item.id,
          scientificName: item.nombre_cientifico || item.scientificName,
          familyId: item.idFamilia || item.familyId
        }));
      
      case 'parishes':
        return serverData.map(item => ({
          id: item.id_pa || item.id,
          name: item.nombre || item.name
        }));
      
      case 'commonNames':
        return serverData.map(item => ({
          id: item.id_ps || item.id,
          name: item.nombre_comun || item.name,
          specieId: item.idEspecie || item.specieId
        }));
      
      case 'sites':
        return serverData.map(item => ({
          id: item.id_s || item.id,
          name: item.nombre || item.name,
          type: item.tipo || item.type,
          acronym: item.acronimoSitio || item.acronym,
          section: item.seccion || item.section,
          parishId: item.idParroquia || item.parishId
        }));
      
      default:
        return serverData;
    }
  }

  /**
   * Push mutation queue to server
   */
  async pushQueue(): Promise<void> {
    console.log('[Sync] Starting push operation');

    try {
      const pendingOps = await QueueRepo.getRetryable();
      
      if (pendingOps.length === 0) {
        console.log('[Sync] No pending operations to push');
        return;
      }

      console.log(`[Sync] Processing ${pendingOps.length} pending operations`);

      for (const operation of pendingOps) {
        try {
          await this.pushOperation(operation);
          await QueueRepo.dequeue(operation.id!);
          console.log(`[Sync] Successfully pushed operation ${operation.id}`);
        } catch (error) {
          console.error(`[Sync] Failed to push operation ${operation.id}:`, error);
          await QueueRepo.incrementAttempts(operation.id!);
          
          // Exponential backoff - if too many attempts, log but continue
          if (operation.attempts >= 3) {
            console.error(`[Sync] Operation ${operation.id} failed permanently`);
          }
        }
      }

      console.log('[Sync] Push completed');
    } catch (error) {
      console.error('[Sync] Push failed:', error);
      throw error;
    }
  }

  /**
   * Push single operation to server
   */
  private async pushOperation(operation: MutationQueueItem): Promise<void> {
    const data = JSON.parse(operation.payload);
    
    switch (operation.entity) {
      case 'trees':
        if (operation.op === 'delete') {
          await serverApi.deleteTree(data.id);
        } else {
          await serverApi.pushTree(data);
        }
        break;
        
      case 'tree_details':
        await serverApi.pushTreeDetail(data);
        break;
        
      default:
        console.warn(`[Sync] Unknown entity type: ${operation.entity}`);
    }
  }

  /**
   * Resolve tree conflict using Last Write Wins (LWW) policy
   */
  private async resolveTreeConflict(serverTree: Tree): Promise<void> {
    const localTree = await TreesRepo.findById(serverTree.id);
    
    if (!localTree) {
      // No local version, just insert
      await TreesRepo.upsert(serverTree);
      return;
    }

    // Check if there's a conflict
    if (localTree.updatedAt > serverTree.updatedAt) {
      // Local version is newer - check if there are pending changes
      const pendingOps = await QueueRepo.getByEntity('trees');
      const hasPendingChanges = pendingOps.some(op => {
        const data = JSON.parse(op.payload);
        return data.id === serverTree.id;
      });

      if (hasPendingChanges) {
        // Emit conflict for manual resolution
        this.emitConflict({
          entity: 'trees',
          localData: localTree,
          serverData: serverTree,
          field: 'updatedAt',
          resolved: false
        });
        
        console.warn(`[Sync] Conflict detected for tree ${serverTree.id} - keeping local version`);
        return;
      }
    }

    // Apply LWW - server wins if timestamps are equal or server is newer
    await TreesRepo.upsert(serverTree);
  }

  /**
   * Check internet connectivity
   */
  private async checkConnectivity(): Promise<boolean> {
    try {
      const netInfo = await NetInfo.fetch();
      return netInfo.isConnected === true && netInfo.isInternetReachable === true;
    } catch (error) {
      console.error('[Sync] Failed to check connectivity:', error);
      return false;
    }
  }

  /**
   * Start network monitoring
   */
  private startNetworkWatcher(): void {
    NetInfo.addEventListener((state: NetInfoState) => {
      const isOnline = state.isConnected === true && state.isInternetReachable === true;
      
      if (isOnline && this.isActive) {
        console.log('[Sync] Network connected, triggering sync');
        // Debounce sync calls
        setTimeout(() => {
          this.sync().catch(error => {
            console.error('[Sync] Auto-sync failed:', error);
          });
        }, 1000);
      }
      
      this.emitStatus();
    });
  }

  /**
   * Register background fetch task
   */
  private registerBackgroundTask(): void {
    TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
      try {
        console.log('[Sync] Background sync task triggered');
        
        if (!this.isActive) {
          return BackgroundFetch.BackgroundFetchResult.NoData;
        }

        await this.sync(true);
        return BackgroundFetch.BackgroundFetchResult.NewData;
      } catch (error) {
        console.error('[Sync] Background sync failed:', error);
        return BackgroundFetch.BackgroundFetchResult.Failed;
      }
    });
  }

  /**
   * Register background fetch
   */
  private async registerBackgroundFetch(): Promise<void> {
    try {
      await BackgroundFetch.registerTaskAsync(BACKGROUND_SYNC_TASK, {
        minimumInterval: SYNC_INTERVAL,
        stopOnTerminate: false,
        startOnBoot: true,
      });
      
      console.log('[Sync] Background fetch registered');
    } catch (error) {
      console.error('[Sync] Failed to register background fetch:', error);
    }
  }

  /**
   * Get current sync status
   */
  async getStatus(): Promise<SyncStatus> {
    const [lastPullStr, lastPushStr, pendingOps, isOnline] = await Promise.all([
      getKV('last_pull'),
      getKV('last_push'),
      QueueRepo.count(),
      this.checkConnectivity()
    ]);

    return {
      isOnline,
      lastPull: lastPullStr ? parseInt(lastPullStr, 10) : null,
      lastPush: lastPushStr ? parseInt(lastPushStr, 10) : null,
      pendingOperations: pendingOps,
      isActive: this.isActive
    };
  }

  /**
   * Subscribe to status updates
   */
  onStatusChange(listener: (status: SyncStatus) => void): () => void {
    this.statusListeners.push(listener);
    
    // Send initial status
    this.getStatus().then(status => listener(status));
    
    return () => {
      const index = this.statusListeners.indexOf(listener);
      if (index > -1) {
        this.statusListeners.splice(index, 1);
      }
    };
  }

  /**
   * Subscribe to conflict notifications
   */
  onConflict(listener: (conflict: SyncConflict) => void): () => void {
    this.conflictListeners.push(listener);
    
    return () => {
      const index = this.conflictListeners.indexOf(listener);
      if (index > -1) {
        this.conflictListeners.splice(index, 1);
      }
    };
  }

  /**
   * Emit status to all listeners
   */
  private emitStatus(): void {
    if (this.statusListeners.length > 0) {
      this.getStatus().then(status => {
        this.statusListeners.forEach(listener => listener(status));
      });
    }
  }

  /**
   * Emit conflict to all listeners
   */
  private emitConflict(conflict: SyncConflict): void {
    this.conflictListeners.forEach(listener => listener(conflict));
  }

  /**
   * Queue a mutation for later sync
   */
  async queueMutation(
    entity: string,
    operation: 'create' | 'update' | 'delete',
    data: any
  ): Promise<void> {
    await QueueRepo.enqueue(entity, operation, data);
    console.log(`[Sync] Queued ${operation} operation for ${entity}`);
    
    // Trigger immediate sync if online
    if (this.isActive) {
      const isOnline = await this.checkConnectivity();
      if (isOnline) {
        // Async sync - don't block UI
        this.sync().catch(error => {
          console.error('[Sync] Auto-sync after mutation failed:', error);
        });
      }
    }
  }
}

// Singleton instance
export const syncService = new SyncService();