import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  getLocalTrees,
  deleteLocalTree,
  syncLocalTree,
  markCodeChangeReviewed,
} from '../screens/RegisterTree/data/localTreeService';
import {
  getCurrentUserId,
  getMyServerTrees,
  getTenantTreeCount,
} from '../screens/RegisterTree/data/serverTreeService';
import { StorageService } from '@utils/storage';
import { useSyncContext } from '../../../../services/SyncProvider';

export type TabKey = 'synced' | 'pending' | 'draft';

export interface DateFilter {
  from: Date | null;
  to: Date | null;
}

const PENDING_STATUSES = ['pending_full', 'pending_photos', 'pending_update'];

export function useMyRecords(initialTab: TabKey = 'synced') {
  const [records, setRecords] = useState<any[]>([]);       // local drafts (tb_arbol_local)
  const [serverTrees, setServerTrees] = useState<any[]>([]); // server trees by user (tb_arbol)
  const [totalServerCount, setTotalServerCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [dateFilter, setDateFilter] = useState<DateFilter>({ from: null, to: null });
  const [confirmDelete, setConfirmDelete] = useState<{ id: number } | null>(null);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  const [manualSyncingId, setManualSyncingId] = useState<number | null>(null);

  const { autoSync, isSyncing, syncingId, toggleAutoSync } = useSyncContext();
  const prevSyncingRef = useRef(isSyncing);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const [localData, userId, tenantId] = await Promise.all([
        getLocalTrees(),
        getCurrentUserId(),
        StorageService.getSelectedTenantId(),
      ]);
      setRecords(localData);
      const serverData = await getMyServerTrees(userId, tenantId);
      setServerTrees(serverData);
      const tenantCount = await getTenantTreeCount(tenantId);
      setTotalServerCount(tenantCount);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadRecords();
    }, [loadRecords])
  );

  // Reload when background sync finishes
  useEffect(() => {
    if (prevSyncingRef.current && !isSyncing) {
      void loadRecords();
    }
    prevSyncingRef.current = isSyncing;
  }, [isSyncing, loadRecords]);

  // Local trees already marked as synced (audit row from a successful online register
  // or a manual sync). They live in tb_arbol_local until the next catalog sync brings
  // them into tb_arbol via TenantTreeRepository.
  const localSyncedRecords = useMemo(
    () => records.filter(r => r.syncStatus === 'synced'),
    [records]
  );

  // Tab 1: union of server cache (tb_arbol) + local synced audit (tb_arbol_local),
  // deduped by id_a. serverTrees wins when present (catalog post-sync is authoritative).
  const syncedRecords = useMemo(() => {
    const byId = new Map<string, any>();
    for (const r of serverTrees) {
      if (r.id_a) byId.set(r.id_a, r);
    }
    for (const r of localSyncedRecords) {
      if (r.id_a && !byId.has(r.id_a)) byId.set(r.id_a, r);
    }
    let result = Array.from(byId.values());

    if (dateFilter.from) {
      const from = new Date(dateFilter.from);
      from.setHours(0, 0, 0, 0);
      result = result.filter(r => {
        const d = r.fechaRegistro ? new Date(r.fechaRegistro) : null;
        return d && d >= from;
      });
    }
    if (dateFilter.to) {
      const to = new Date(dateFilter.to);
      to.setHours(23, 59, 59, 999);
      result = result.filter(r => {
        const d = r.fechaRegistro ? new Date(r.fechaRegistro) : null;
        return d && d <= to;
      });
    }

    result.sort((a, b) => {
      const ta = a.fechaRegistro ? new Date(a.fechaRegistro).getTime() : 0;
      const tb = b.fechaRegistro ? new Date(b.fechaRegistro).getTime() : 0;
      return tb - ta;
    });

    return result;
  }, [serverTrees, localSyncedRecords, dateFilter]);

  // Tab 2: local trees awaiting sync
  const pendingRecords = useMemo(
    () => records.filter(r => PENDING_STATUSES.includes(r.syncStatus)),
    [records]
  );

  // Tab 3: incomplete local drafts
  const draftRecords = useMemo(
    () => records.filter(r => r.syncStatus === 'pending_draft'),
    [records]
  );

  // Badge counts
  const counts = useMemo(() => ({
    synced: syncedRecords.length,
    pending: records.filter(r => PENDING_STATUSES.includes(r.syncStatus)).length,
    pendingFull: records.filter(r => r.syncStatus === 'pending_full').length,
    draft: records.filter(r => r.syncStatus === 'pending_draft').length,
  }), [syncedRecords, records]);

  const activeRecords = useMemo(() => {
    if (activeTab === 'synced') return syncedRecords;
    if (activeTab === 'pending') return pendingRecords;
    return draftRecords;
  }, [activeTab, syncedRecords, pendingRecords, draftRecords]);

  const handleDelete = useCallback((id: number) => {
    setConfirmDelete({ id });
  }, []);

  const confirmDeleteAction = useCallback(async () => {
    if (!confirmDelete) return;
    try {
      await deleteLocalTree(confirmDelete.id);
      void loadRecords();
    } catch {
      setErrorAlert('No se pudo eliminar el registro.');
    } finally {
      setConfirmDelete(null);
    }
  }, [confirmDelete, loadRecords]);

  const handleSync = useCallback(async (id: number) => {
    setManualSyncingId(id);
    try {
      await syncLocalTree(id);
      await loadRecords();
    } catch (error: any) {
      const details = error?.message ? ` ${error.message}` : '';
      setErrorAlert(`Error al sincronizar el árbol.${details}`);
    } finally {
      setManualSyncingId(null);
    }
  }, [loadRecords]);

  const handleMarkReviewed = useCallback(async (id: number) => {
    try {
      await markCodeChangeReviewed(id);
      await loadRecords();
    } catch {
      setErrorAlert('No se pudo marcar el cambio de código como revisado.');
    }
  }, [loadRecords]);

  return {
    records,
    serverTrees,
    totalServerCount,
    loading,
    activeTab,
    setActiveTab,
    dateFilter,
    setDateFilter,
    syncedRecords,
    pendingRecords,
    draftRecords,
    activeRecords,
    counts,
    confirmDelete,
    setConfirmDelete,
    confirmDeleteAction,
    errorAlert,
    setErrorAlert,
    manualSyncingId,
    handleDelete,
    handleSync,
    handleMarkReviewed,
    loadRecords,
    autoSync,
    isSyncing,
    syncingId,
    toggleAutoSync,
  };
}
