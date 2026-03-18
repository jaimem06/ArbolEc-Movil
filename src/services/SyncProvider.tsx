import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { SyncManager, SyncEvent } from './SyncManager';
import { registerBackgroundSync, unregisterBackgroundSync } from './backgroundSyncTask';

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
 */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [autoSync, setAutoSync] = useState(SyncManager.autoSync);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncingId, setSyncingId] = useState<number | null>(null);

  // Refs to access latest values in callbacks without re-subscribing
  const autoSyncRef = useRef(autoSync);
  autoSyncRef.current = autoSync;

  // ── Initialize SyncManager on mount ──────────────────────
  useEffect(() => {
    let mounted = true;

    (async () => {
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
      }
    });

    return unsubscribe;
  }, []);

  // ── Network connectivity listener (event-driven) ────────
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      if (state.isConnected && autoSyncRef.current && !SyncManager.isSyncing) {
        // Connection restored → trigger sync
        SyncManager.runFullSyncCycle();
      }
    });

    return unsubscribe;
  }, []);

  // ── AppState listener (foreground/background) ───────────
  useEffect(() => {
    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === 'active' && autoSyncRef.current && !SyncManager.isSyncing) {
        // App came to foreground → trigger sync
        SyncManager.runFullSyncCycle();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppState);
    return () => subscription.remove();
  }, []);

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

  return (
    <SyncContext.Provider value={{ autoSync, isSyncing, syncingId, toggleAutoSync, triggerSync }}>
      {children}
    </SyncContext.Provider>
  );
}
