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
import {
  getDetailReadinessMap,
  getMirrorUpdatedAtMap,
  isDetailReady,
  prepareTreeDetail,
  resolveDetailCacheId,
} from '../screens/RegisterTree/data/treeDetailService';
import { StorageService } from '@utils/storage';
import { useSyncContext } from '../../../../services/SyncProvider';
import {
  compareRecordDatesDesc,
  isDateFilterInvalid,
  isRecordInsideDateFilter,
  type DateFilter,
} from '../utils/dateFilterUtils';
import { recordMatchesCodeQuery } from '../utils/treeCodeSearch';

export type TabKey = 'synced' | 'pending' | 'draft';
export type { DateFilter } from '../utils/dateFilterUtils';

const PENDING_STATUSES = ['pending_full', 'pending_photos', 'pending_update'];

export function useMyRecords(initialTab: TabKey = 'synced') {
  const [records, setRecords] = useState<any[]>([]);       // local drafts (tb_arbol_local)
  const [serverTrees, setServerTrees] = useState<any[]>([]); // server trees by user (tb_arbol)
  const [totalServerCount, setTotalServerCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [dateFilter, setDateFilter] = useState<DateFilter>({ from: null, to: null });
  const [codeQuery, setCodeQuery] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{ id: number } | null>(null);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  const [manualSyncingId, setManualSyncingId] = useState<number | null>(null);
  // Árboles synced con detalle completo+fresco en cache local → editables.
  const [readyTreeIds, setReadyTreeIds] = useState<Set<string>>(new Set());
  // id_a del árbol cuyo detalle se está descargando (spinner por card, no global).
  const [preparingTreeId, setPreparingTreeId] = useState<string | null>(null);

  const { autoSync, isSyncing, syncingId, toggleAutoSync } = useSyncContext();
  const prevSyncingRef = useRef(isSyncing);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const [localData, userId, tenantContext] = await Promise.all([
        getLocalTrees(),
        getCurrentUserId(),
        // Mismo resolver unificado que getLocalTrees y el mapa de Inicio (evita divergencia de tenant).
        StorageService.getSelectedTenantContext(),
      ]);
      const tenantId = tenantContext.tenantId;
      setRecords(localData);
      const serverData = await getMyServerTrees(userId, tenantId);
      setServerTrees(serverData);
      const tenantCount = await getTenantTreeCount(tenantId);
      setTotalServerCount(tenantCount);

      // Readiness por árbol: la fuente única es tb_arbol_detalle_local, comparada contra
      // la fecha_actualizo del espejo (no contra fechaActualizacion local, que es reloj del equipo).
      try {
        const [readinessMap, mirrorMap] = await Promise.all([
          getDetailReadinessMap(tenantId),
          getMirrorUpdatedAtMap(tenantId),
        ]);
        const ready = new Set<string>();
        for (const [idA, readiness] of readinessMap) {
          if (isDetailReady(readiness, mirrorMap.get(idA) ?? null)) ready.add(idA);
        }
        setReadyTreeIds(ready);
      } catch (readinessError) {
        console.warn('[useMyRecords] No se pudo calcular readiness de edición:', readinessError);
        setReadyTreeIds(new Set());
      }
    } catch (error: any) {
      console.error('[useMyRecords] No se pudieron cargar los registros:', error);
      setErrorAlert(`No se pudieron cargar tus registros.${error?.message ? ` ${error.message}` : ''}`);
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

  const allSyncedRecords = useMemo(() => {
    const byId = new Map<string, any>();
    for (const r of serverTrees) {
      if (r.id_a) byId.set(r.id_a, r);
    }
    for (const r of localSyncedRecords) {
      // Correcciones "mine": el árbol remoto ya está en serverTrees (id_a = remoteTreeId del local).
      // Saltar la fila local en ese caso para no duplicar la card (server gana).
      if (r.remoteTreeId && byId.has(r.remoteTreeId)) {
        // La cache de servidor (tb_arbol.foto) no incluye las fotos subidas a /tree-photos.
        // Si el server no trae fotos, reusar las del registro local (tb_arbol_local.foto)
        // para que la card siga mostrando la imagen tras el sync de catálogo.
        const serverRecord = byId.get(r.remoteTreeId);
        if (!serverRecord.photoUris?.length && r.photoUris?.length) {
          byId.set(r.remoteTreeId, { ...serverRecord, photoUris: r.photoUris });
        }
        continue;
      }
      if (r.id_a && !byId.has(r.id_a)) byId.set(r.id_a, r);
    }
    return Array.from(byId.values()).sort((a, b) =>
      compareRecordDatesDesc(a.fechaRegistro, b.fechaRegistro)
    );
  }, [serverTrees, localSyncedRecords]);

  const dateFilterInvalid = useMemo(
    () => isDateFilterInvalid(dateFilter),
    [dateFilter]
  );

  // Tab 1: union of server cache (tb_arbol) + local synced audit (tb_arbol_local),
  // deduped by id_a. serverTrees wins when present (catalog post-sync is authoritative).
  const syncedRecords = useMemo(() => {
    let result = allSyncedRecords;

    if (dateFilter.from || dateFilter.to) {
      result = result.filter(r => isRecordInsideDateFilter(r.fechaRegistro, dateFilter));
    }

    const normalizedCodeQuery = codeQuery.trim().toLowerCase();
    if (normalizedCodeQuery) {
      result = result.filter(r => recordMatchesCodeQuery(r, normalizedCodeQuery));
    }

    return result;
  }, [allSyncedRecords, dateFilter, codeQuery]);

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
    synced: allSyncedRecords.length,
    pending: records.filter(r => PENDING_STATUSES.includes(r.syncStatus)).length,
    pendingFull: records.filter(r => r.syncStatus === 'pending_full').length,
    draft: records.filter(r => r.syncStatus === 'pending_draft').length,
  }), [allSyncedRecords, records]);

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

  // ¿La card synced tiene su detalle completo y fresco en local (editable)?
  const isTreeReady = useCallback(
    (item: any): boolean => {
      const idA = resolveDetailCacheId(item);
      return idA ? readyTreeIds.has(idA) : false;
    },
    [readyTreeIds]
  );

  // Descarga el detalle completo + fotos de un árbol synced para habilitar su edición.
  // Requiere conexión. No adopta: solo llena la cache de lectura.
  const handlePrepareTreeDetail = useCallback(
    async (item: any): Promise<boolean> => {
      const idA = resolveDetailCacheId(item);
      if (!idA) {
        setErrorAlert('El árbol no tiene identificador remoto; no se puede preparar para edición.');
        return false;
      }
      setPreparingTreeId(idA);
      try {
        const result = await prepareTreeDetail(idA);
        if (!result.success) {
          setErrorAlert(
            result.error === 'NO_CONNECTION'
              ? 'Conéctate a internet para descargar los datos completos de este árbol.'
              : result.message || 'No se pudo descargar el detalle del árbol. Intenta nuevamente.'
          );
          return false;
        }
        await loadRecords();
        return true;
      } catch (error: any) {
        setErrorAlert(`No se pudo descargar el detalle del árbol.${error?.message ? ` ${error.message}` : ''}`);
        return false;
      } finally {
        setPreparingTreeId(null);
      }
    },
    [loadRecords]
  );

  return {
    records,
    serverTrees,
    totalServerCount,
    loading,
    activeTab,
    setActiveTab,
    dateFilter,
    setDateFilter,
    dateFilterInvalid,
    codeQuery,
    setCodeQuery,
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
    isTreeReady,
    preparingTreeId,
    handlePrepareTreeDetail,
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
