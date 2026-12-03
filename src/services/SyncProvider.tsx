import React, { createContext, useContext, useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { Alert, AppState, AppStateStatus } from 'react-native';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { SyncManager, SyncEvent } from './SyncManager';
import { registerBackgroundSync, unregisterBackgroundSync } from './backgroundSyncTask';
import { navigationRef } from '../navigation/navigationRef';
import { flushFeedbackQueue } from '../utils/feedbackQueue';
import { processTreeStatusChangeQueue } from '../modules/drawer/presentation/screens/RegisterTree/data/treeStatusService';
import { ensurePublicCatalogs } from '../sync/services/publicCatalogBootstrap';
import { StorageService } from '../utils/storage';
import { TenantLocalRepository } from '../modules/auth/data/tenantLocalRepository';
import { useTenantPermissionsStore } from '../store/slices/tenantPermissionsSlice';

/** Un administrador puede cambiar los permisos de una asignación en cualquier momento: al volver a
 * primer plano se refresca /user-tenants/me (canRegister/canUpdate), como máximo cada 5 minutos. */
const ASSIGNMENTS_REFRESH_MIN_INTERVAL_MS = 5 * 60 * 1000;
let lastAssignmentsRefreshAt = 0;

const refreshAssignmentPermissions = async (): Promise<void> => {
  if (Date.now() - lastAssignmentsRefreshAt < ASSIGNMENTS_REFRESH_MIN_INTERVAL_MS) return;
  try {
    const [token, publicMode] = await Promise.all([StorageService.getToken(), StorageService.getPublicMode()]);
    if (!token || publicMode) return;
    lastAssignmentsRefreshAt = Date.now();
    await TenantLocalRepository.refreshCurrentUserAssignments();
    await useTenantPermissionsStore.getState().refresh();
  } catch (error) {
    console.warn('[SyncProvider] No se pudieron refrescar los permisos de la asignación:', error);
  }
};

interface SyncContextValue {
  /** Whether auto-sync is enabled */
  autoSync: boolean;
  /** Whether a sync operation is currently in progress */
  isSyncing: boolean;
  /** The ID of the tree currently being synced (null if none) */
  syncingId: number | null;
  /** Toggle auto-sync on/off. When enabling, also registers background task. */
  toggleAutoSync: (value: boolean) => Promise<void>;
  /** Manually trigger a sync cycle (e.g. from pull-to-refresh) */
  triggerSync: () => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

/**
 * Hook to access sync state from any component in the app.
 */
export function useSyncContext(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSyncContext must be used inside <SyncProvider>');
  return ctx;
}

/**
 * SyncProvider — wraps the app and handles foreground sync triggers.
 *
 * Behavior:
 * - Listens for network changes (event-driven via NetInfo, no polling)
 * - When connectivity is restored + autoSync is on → triggers sync
 * - Listens to AppState to sync when returning to foreground
 * - Manages background fetch registration/unregistration
 * - Completes the public catalogs on mount, on reconnect and on foreground
 */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [autoSync, setAutoSync] = useState(SyncManager.autoSync);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const isFlushingFeedbackRef = useRef(false);

  // Refs to access latest values in callbacks without re-subscribing
  const autoSyncRef = useRef(autoSync);
  autoSyncRef.current = autoSync;

  const flushFeedbackIfNeeded = useCallback(async (state?: NetInfoState) => {
    const netState = state ?? (await NetInfo.fetch());
    const hasInternet = Boolean(netState.isConnected) && netState.isInternetReachable !== false;
    if (!hasInternet || isFlushingFeedbackRef.current) return;

    isFlushingFeedbackRef.current = true;
    try {
      await flushFeedbackQueue();
    } catch (error) {
      console.warn('[FeedbackQueue] Flush failed:', error);
    } finally {
      isFlushingFeedbackRef.current = false;
    }
  }, []);

  // ── Initialize SyncManager on mount ──────────────────────
  useEffect(() => {
    let mounted = true;

    (async () => {
      void ensurePublicCatalogs();
      await SyncManager.initialize();
      if (mounted) {
        setAutoSync(SyncManager.autoSync);
        // Register background task if auto-sync was previously enabled
        if (SyncManager.autoSync) {
          registerBackgroundSync();
        }
      }
    })();

    return () => { mounted = false; };
  }, []);

  // ── Subscribe to SyncManager events ─────────────────────
  useEffect(() => {
    const unsubscribe = SyncManager.subscribe((event: SyncEvent) => {
      switch (event.type) {
        case 'syncStart':
          setIsSyncing(true);
          break;
        case 'syncEnd':
          setIsSyncing(false);
          setSyncingId(null);
          break;
        case 'syncItemStart':
          setSyncingId(event.treeId ?? null);
          break;
        case 'syncItemEnd':
          setSyncingId(null);
          break;
        case 'autoSyncChanged':
          setAutoSync(event.autoSync ?? false);
          break;
        case 'syncError':
          if (event.error === 'tenantRequired') {
            Alert.alert(
              'Tenant requerido',
              'Debes seleccionar un tenant en Configuraciones antes de sincronizar.',
              [
                {
                  text: 'Ir a Configuraciones',
                  onPress: () => {
                    if (navigationRef.isReady()) {
                      navigationRef.navigate('AppDrawer', {
                        screen: 'Settings',
                        params: { requiredTenantSetup: true },
                      } as any);
                    }
                  },
                },
                { text: 'Cancelar', style: 'cancel' },
              ]
            );
          }
          break;
        case 'syncInfo':
          if (event.info === 'pendingOtherTenants' && (event.pendingOtherTenants || 0) > 0) {
            Alert.alert(
              'Pendientes en otro tenant',
              `Hay ${event.pendingOtherTenants} registro(s) pendientes de otro tenant. Se sincronizarán cuando vuelvas a ese tenant.`,
            );
          } else if (event.info === 'tenantContextMismatch') {
            Alert.alert(
              'Sync pausado por tenant',
              'El tenant activo del token no coincide con el tenant seleccionado localmente. Activa el tenant correcto antes de sincronizar.',
            );
          }
          break;
      }
    });

    return unsubscribe;
  }, []);

  // ── Network connectivity listener (event-driven) ────────
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        // Conexión restaurada → intentar enviar feedback pendiente
        flushFeedbackIfNeeded(state);
        void ensurePublicCatalogs();
        // Flush de la cola de deshabilitar/rehabilitar (independiente de autoSync).
        void processTreeStatusChangeQueue();
        if (autoSyncRef.current && !SyncManager.isSyncing) {
          SyncManager.runFullSyncCycle();
        }
      }
    });

    return unsubscribe;
  }, [flushFeedbackIfNeeded]);

  // ── AppState listener (foreground/background) ───────────
  useEffect(() => {
    const handleAppState = async (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        // App vuelve al primer plano → intentar enviar feedback pendiente
        await flushFeedbackIfNeeded();
        void ensurePublicCatalogs();
        void refreshAssignmentPermissions();
        // Flush de la cola de deshabilitar/rehabilitar (independiente de autoSync).
        void processTreeStatusChangeQueue();
        if (autoSyncRef.current && !SyncManager.isSyncing) {
          SyncManager.runFullSyncCycle();
        }
      }
    };

    const subscription = AppState.addEventListener('change', handleAppState);
    return () => subscription.remove();
  }, [flushFeedbackIfNeeded]);

  // ── Toggle auto-sync ────────────────────────────────────
  const toggleAutoSync = useCallback(async (value: boolean) => {
    await SyncManager.setAutoSync(value);

    if (value) {
      await registerBackgroundSync();
      // Immediately try to sync if enabling
      SyncManager.runFullSyncCycle();
    } else {
      await unregisterBackgroundSync();
    }
  }, []);

  // ── Manual trigger ──────────────────────────────────────
  const triggerSync = useCallback(async () => {
    await SyncManager.syncPendingTrees();
  }, []);

  const contextValue = useMemo(
    () => ({ autoSync, isSyncing, syncingId, toggleAutoSync, triggerSync }),
    [autoSync, isSyncing, syncingId, toggleAutoSync, triggerSync],
  );

  return (
    <SyncContext.Provider value={contextValue}>
      {children}
    </SyncContext.Provider>
  );
}
