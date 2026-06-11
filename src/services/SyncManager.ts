import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  syncLocalTree,
  getPendingLocalTreeIdsByTenant,
  getPendingOtherTenantCount,
} from '../modules/drawer/presentation/screens/RegisterTree/data/localTreeService';
import { processTreeStatusChangeQueue } from '../modules/drawer/presentation/screens/RegisterTree/data/treeStatusService';
import { hasInternetConnection } from '@utils/networkService';
import { getTenantIdFromToken } from '../modules/auth/data/authService';
import { StorageService } from '@utils/storage';

const SYNC_SETTINGS_KEY = 'autoSyncEnabled';

export type SyncEventType =
  | 'syncStart'
  | 'syncEnd'
  | 'syncItemStart'
  | 'syncItemEnd'
  | 'syncError'
  | 'syncInfo'
  | 'autoSyncChanged';

export interface SyncEvent {
  type: SyncEventType;
  treeId?: number;
  error?: string;
  info?: string;
  autoSync?: boolean;
  syncedCount?: number;
  totalPending?: number;
  pendingOtherTenants?: number;
  activeTenantId?: number;
  selectedTenantId?: number | null;
}

type SyncEventListener = (event: SyncEvent) => void;

/**
 * SyncManager — singleton service that handles all sync logic.
 * Pure TS, no React dependencies. Components subscribe via events.
 */
class SyncManagerClass {
  private _isSyncing = false;
  private _syncingId: number | null = null;
  private _autoSync = false;
  private _listeners: Set<SyncEventListener> = new Set();
  private _initialized = false;

  // ── Getters ──────────────────────────────────────────────
  get isSyncing(): boolean { return this._isSyncing; }
  get syncingId(): number | null { return this._syncingId; }
  get autoSync(): boolean { return this._autoSync; }

  // ── Event emitter ────────────────────────────────────────
  subscribe(listener: SyncEventListener): () => void {
    this._listeners.add(listener);
    return () => { this._listeners.delete(listener); };
  }

  private emit(event: SyncEvent): void {
    this._listeners.forEach((fn) => {
      try { fn(event); } catch { /* listener error ignored */ }
    });
  }

  // ── Initialization ───────────────────────────────────────
  async initialize(): Promise<void> {
    if (this._initialized) return;
    try {
      const saved = await AsyncStorage.getItem(SYNC_SETTINGS_KEY);
      this._autoSync = saved === 'true';
    } catch {
      this._autoSync = false;
    }
    this._initialized = true;
  }

  // ── Auto-sync preference ────────────────────────────────
  async setAutoSync(value: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(SYNC_SETTINGS_KEY, value.toString());
      this._autoSync = value;
      this.emit({ type: 'autoSyncChanged', autoSync: value });
    } catch { /* ignore */ }
  }

  // ── Core sync logic ─────────────────────────────────────
  /**
   * Attempts to sync all pending local trees.
   * Returns the number of successfully synced records.
   * Safe to call from anywhere (foreground, background, any screen).
   */
  async syncPendingTrees(): Promise<number> {
    // Mutex: only one sync at a time
    if (this._isSyncing) return 0;

    const isOnline = await hasInternetConnection();
    if (!isOnline) return 0;

    // Verificar que el JWT tenga tenantId antes de sincronizar
    const tenantId = await getTenantIdFromToken();
    if (!tenantId) {
      this.emit({ type: 'syncError', error: 'tenantRequired' });
      return 0;
    }

    // Evita cruces de contexto cuando el tenant seleccionado local difiere del tenant activo en JWT.
    const selectedTenantId = await StorageService.getSelectedTenantId();
    if (selectedTenantId && selectedTenantId !== tenantId) {
      this.emit({
        type: 'syncInfo',
        info: 'tenantContextMismatch',
        activeTenantId: tenantId,
        selectedTenantId,
      });
      return 0;
    }

    const pendingIds = await getPendingLocalTreeIdsByTenant(tenantId);
    const pendingOtherTenants = await getPendingOtherTenantCount(tenantId);
    if (pendingOtherTenants > 0) {
      this.emit({
        type: 'syncInfo',
        info: 'pendingOtherTenants',
        pendingOtherTenants,
      });
    }
    if (pendingIds.length === 0) return 0;

    this._isSyncing = true;
    this.emit({ type: 'syncStart', totalPending: pendingIds.length });

    let syncedCount = 0;

    try {
      for (const id of pendingIds) {
        this._syncingId = id;
        this.emit({ type: 'syncItemStart', treeId: id });

        try {
          await syncLocalTree(id);
          syncedCount++;
          this.emit({ type: 'syncItemEnd', treeId: id });
        } catch (error: any) {
          const msg = error?.message || 'Unknown sync error';
          console.warn(`[SyncManager] Failed to sync tree ${id}: ${msg}`);
          this.emit({ type: 'syncError', treeId: id, error: msg });
          // Continue with next record — don't stop on individual failures
        }
      }
    } finally {
      this._syncingId = null;
      this._isSyncing = false;
      this.emit({ type: 'syncEnd', syncedCount, totalPending: pendingIds.length });
    }

    return syncedCount;
  }

  /**
   * Full sync cycle: clean old synced trees, then sync pending.
   * This is what should be called from background fetch and
   * on foreground connectivity changes.
   */
  async runFullSyncCycle(): Promise<number> {
    // Push-then-pull: enviar primero los cambios de estado (deshabilitar/rehabilitar) encolados.
    // Independiente de autoSync: son acciones explícitas del usuario que deben propagarse.
    await processTreeStatusChangeQueue();

    if (!this._autoSync) return 0;

    return this.syncPendingTrees();
  }
}

// Export singleton
export const SyncManager = new SyncManagerClass();
