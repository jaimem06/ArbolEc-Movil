import { useState, useEffect, useCallback } from 'react';
import { syncService } from '../services/sync/SyncService';
import type { SyncStatus, SyncConflict } from '../db/types';

/**
 * Hook for monitoring sync status
 */
export function useSyncStatus() {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Get initial status
    syncService.getStatus()
      .then(initialStatus => {
        setStatus(initialStatus);
        setIsLoading(false);
      })
      .catch(error => {
        console.error('[useSyncStatus] Failed to get initial status:', error);
        setIsLoading(false);
      });

    // Subscribe to status updates
    const unsubscribe = syncService.onStatusChange(setStatus);

    return unsubscribe;
  }, []);

  const triggerSync = useCallback(async () => {
    try {
      await syncService.sync();
    } catch (error) {
      console.error('[useSyncStatus] Manual sync failed:', error);
      throw error;
    }
  }, []);

  return {
    status,
    isLoading,
    triggerSync
  };
}

/**
 * Hook for monitoring sync conflicts
 */
export function useSyncConflicts() {
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);

  useEffect(() => {
    const unsubscribe = syncService.onConflict((conflict) => {
      setConflicts(prev => [...prev, conflict]);
    });

    return unsubscribe;
  }, []);

  const resolveConflict = useCallback((conflictIndex: number) => {
    setConflicts(prev => prev.filter((_, index) => index !== conflictIndex));
  }, []);

  const clearAllConflicts = useCallback(() => {
    setConflicts([]);
  }, []);

  return {
    conflicts,
    resolveConflict,
    clearAllConflicts
  };
}

/**
 * Hook for simple online/offline status
 */
export function useOfflineStatus() {
  const { status } = useSyncStatus();
  
  return {
    isOnline: status?.isOnline ?? false,
    pendingOperations: status?.pendingOperations ?? 0,
    lastSync: status?.lastPull ? new Date(status.lastPull) : null
  };
}