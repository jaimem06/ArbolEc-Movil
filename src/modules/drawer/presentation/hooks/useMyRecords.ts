import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  getLocalTrees,
  deleteLocalTree,
  markCodeChangeReviewed,
} from '../screens/RegisterTree/data/localTreeService';
import {
  getCurrentUserId,
  getMyServerTrees,
  getTenantTreeCount,
} from '../screens/RegisterTree/data/serverTreeService';
import {
  DetailPhotos,
  getDetailFieldsMap,
  getDetailPhotosMap,
  getDetailReadinessMap,
  getMirrorUpdatedAtMap,
  isDetailReady,
  prepareTreeDetail,
  resolveDetailCacheId,
  resolveServerTreeId,
} from '../screens/RegisterTree/data/treeDetailService';
import {
  disableServerTree,
  enableServerTree,
  getQueuedTreeStatusChanges,
} from '../screens/RegisterTree/data/treeStatusService';
import { mergeRecordDetailFields, type TreeRecordDetailFields } from '../screens/RegisterTree/utils/mapFormToRecordFields';
import { StorageService } from '@utils/storage';
import { useSyncContext } from '../../../../services/SyncProvider';
import { SyncManager } from '../../../../services/SyncManager';
import { exportLocalTreeToJson } from '../../../../services/treeExportService';
import { SyncEventBus } from '../../../../sync/SyncEventBus';
import {
  compareRecordDatesDesc,
  isDateFilterInvalid,
  isRecordInsideDateFilter,
  type DateFilter,
} from '../utils/dateFilterUtils';
import { recordMatchesCodeQuery } from '../utils/treeCodeSearch';
import { getMyRecordsCounts, PENDING_STATUSES } from '../utils/myRecordsCount';

export type TabKey = 'synced' | 'pending' | 'draft' | 'disabled';
export type { DateFilter } from '../utils/dateFilterUtils';

export function useMyRecords(initialTab: TabKey = 'synced') {
  const [records, setRecords] = useState<any[]>([]);       // local drafts (tb_arbol_local)
  const [serverTrees, setServerTrees] = useState<any[]>([]); // server trees by user (tb_arbol)
  const [disabledTrees, setDisabledTrees] = useState<any[]>([]); // server trees deshabilitados (tb_arbol)
  const [queuedStatusChanges, setQueuedStatusChanges] = useState<any[]>([]);
  const [totalServerCount, setTotalServerCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [dateFilter, setDateFilter] = useState<DateFilter>({ from: null, to: null });
  const [codeQuery, setCodeQuery] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<any>(null);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);
  const [manualSyncingId, setManualSyncingId] = useState<number | null>(null);
  const [readyTreeIds, setReadyTreeIds] = useState<Set<string>>(new Set());
  const [detailPhotosById, setDetailPhotosById] = useState<Map<string, DetailPhotos>>(new Map());
  // Ficha descargada (mediciones, sanidad, riesgos) ya plana para la tarjeta, por id_a.
  const [detailFieldsById, setDetailFieldsById] = useState<Map<string, TreeRecordDetailFields>>(new Map());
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
        StorageService.getSelectedTenant(),
      ]);
      const tenantId = tenantContext?.tenantId ?? null;
      setRecords(localData);
      // Deshabilitados: eliminados lógicos del usuario en el espejo (habilitado = 0). Antes se
      // dejaba una lista vacía y la pestaña nunca mostraba nada.
      const [serverData, disabledData, queuedStatusData] = await Promise.all([
        getMyServerTrees(userId, tenantId),
        getMyServerTrees(userId, tenantId, { enabled: false }),
        getQueuedTreeStatusChanges(tenantId),
      ]);
      setServerTrees(serverData);
      setDisabledTrees(disabledData);
      setQueuedStatusChanges(queuedStatusData);
      const tenantCount = await getTenantTreeCount(tenantId);
      setTotalServerCount(tenantCount);

      try {
        const [readinessMap, mirrorMap, photosMap, fieldsMap] = await Promise.all([
          getDetailReadinessMap(tenantId ?? null),
          getMirrorUpdatedAtMap(tenantId ?? null),
          getDetailPhotosMap(tenantId ?? null),
          getDetailFieldsMap(tenantId ?? null),
        ]);
        const ready = new Set<string>();
        for (const [idA, readiness] of readinessMap) {
          if (isDetailReady(readiness, mirrorMap.get(idA) ?? null)) ready.add(idA);
        }
        setReadyTreeIds(ready);
        setDetailPhotosById(photosMap);
        setDetailFieldsById(fieldsMap);
      } catch (readinessError) {
        console.warn('[useMyRecords] No se pudo calcular readiness de edición:', readinessError);
        setReadyTreeIds(new Set());
        setDetailPhotosById(new Map());
        setDetailFieldsById(new Map());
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

  useEffect(() => {
    const unsubscribe = SyncEventBus.subscribe('sync:item-done', payload => {
      if ('resource' in payload && payload.resource === 'tree-status-change') {
        void loadRecords();
      }
    });
    return unsubscribe;
  }, [loadRecords]);

  const localSyncedRecords = useMemo(
    () => records.filter(r => r.syncStatus === 'synced'),
    [records]
  );

  const queuedStatusByTreeId = useMemo(() => {
    const map = new Map<string, any>();
    for (const change of queuedStatusChanges) {
      if (change.treeId) map.set(String(change.treeId), change);
    }
    return map;
  }, [queuedStatusChanges]);

  const allSyncedRecords = useMemo(() => {
    const byId = new Map<string, any>();
    for (const r of serverTrees) {
      if (r.id_a && queuedStatusByTreeId.has(String(r.id_a))) continue;
      if (!r.id_a) continue;
      // Mostrar las fotos disponibles no exige que la ficha completa sea editable.
      const cachedPhotos = !r.photoUris?.length || readyTreeIds.has(r.id_a)
        ? detailPhotosById.get(r.id_a) : undefined;
      // La ficha descargada completa "Más info" (mediciones, sanidad, riesgos); el espejo manda en
      // los campos que ya trae. hasDetail evita volver a descargar al expandir la tarjeta.
      const detailFields = detailFieldsById.get(r.id_a);
      const base = mergeRecordDetailFields(
        { ...r, recordSource: 'server', hasDetail: Boolean(detailFields) },
        detailFields,
      );
      byId.set(r.id_a, cachedPhotos
        ? { ...base, photoUris: cachedPhotos.photoUris, principalPhotoIndex: cachedPhotos.principalPhotoIndex }
        : base);
    }
    for (const r of localSyncedRecords) {
      if (r.habilitado === false) continue;
      const queuedKey = r.remoteTreeId || r.id_a;
      if (queuedKey && queuedStatusByTreeId.has(String(queuedKey))) continue;
      if (r.remoteTreeId && byId.has(r.remoteTreeId)) {
        const serverRecord = byId.get(r.remoteTreeId);
        const photoUris = (!serverRecord.photoUris?.length && r.photoUris?.length)
          ? r.photoUris
          : serverRecord.photoUris;
        const principalPhotoUri = r.principalPhotoUri ?? serverRecord.principalPhotoUri;
        byId.set(r.remoteTreeId, {
          ...serverRecord,
          photoUris,
          principalPhotoUri,
          principalPhotoIndex: photoUris?.length
            ? r.principalPhotoIndex ?? serverRecord.principalPhotoIndex ?? 0
            : undefined,
          localDraft: r,
        });
        continue;
      }
      if (r.id_a && !byId.has(r.id_a)) byId.set(r.id_a, { ...r, recordSource: 'local' });
    }
    return Array.from(byId.values()).sort((a, b) =>
      compareRecordDatesDesc(a.fechaRegistro, b.fechaRegistro)
    );
  }, [serverTrees, localSyncedRecords, queuedStatusByTreeId, readyTreeIds, detailPhotosById, detailFieldsById]);

  const pendingStatusRecords = useMemo(() => {
    if (queuedStatusByTreeId.size === 0) return [];
    const activeSourceByRemoteId = new Map<string, any>();
    const disabledSourceByRemoteId = new Map<string, any>();
    for (const r of serverTrees) {
      if (r.id_a) activeSourceByRemoteId.set(String(r.id_a), { ...r, recordSource: 'server' });
    }
    for (const r of disabledTrees) {
      if (r.id_a) disabledSourceByRemoteId.set(String(r.id_a), { ...r, recordSource: 'server' });
    }
    for (const r of localSyncedRecords) {
      const remoteId = r.remoteTreeId || r.id_a;
      if (remoteId && !activeSourceByRemoteId.has(String(remoteId))) {
        activeSourceByRemoteId.set(String(remoteId), { ...r, recordSource: r.recordSource ?? 'local' });
      }
    }
    return Array.from(queuedStatusByTreeId.values())
      .map(change => {
        const remoteId = String(change.treeId);
        const isEnable = change.action === 'enable';
        const source = isEnable
          ? disabledSourceByRemoteId.get(remoteId) ?? activeSourceByRemoteId.get(remoteId)
          : activeSourceByRemoteId.get(remoteId) ?? disabledSourceByRemoteId.get(remoteId);
        if (!source) return null;
        return {
          ...source,
          id: `pending-${change.action}:${remoteId}`,
          remoteTreeId: remoteId,
          syncStatus: isEnable ? 'pending_enable' : 'pending_disable',
          sincronizado: false,
          habilitado: true,
          pendingStatusAction: change.action,
          pendingDeleteReason: isEnable ? undefined : change.reason,
          pendingStatusCreatedAt: change.createdAt,
          recordSource: source.recordSource ?? 'server',
        };
      })
      .filter(Boolean);
  }, [disabledTrees, localSyncedRecords, queuedStatusByTreeId, serverTrees]);

  const dateFilterInvalid = useMemo(
    () => isDateFilterInvalid(dateFilter),
    [dateFilter]
  );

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

  const pendingRecords = useMemo(() => {
    const localPending = records.filter(r => PENDING_STATUSES.includes(r.syncStatus));
    return [...pendingStatusRecords, ...localPending];
  }, [pendingStatusRecords, records]);

  const draftRecords = useMemo(
    () => records.filter(r => r.syncStatus === 'pending_draft'),
    [records]
  );

  const disabledRecords = useMemo(() => {
    const fromMirror = disabledTrees.filter(record =>
      !record.id_a || !queuedStatusByTreeId.has(String(record.id_a))
    );
    const mirrorIds = new Set(
      fromMirror.map(r => (r.id_a ? String(r.id_a) : null)).filter(Boolean) as string[]
    );
    const fromLocal = localSyncedRecords.filter(r => {
      if (r.habilitado !== false) return false;
      const key = r.remoteTreeId || r.id_a;
      if (key && queuedStatusByTreeId.has(String(key))) return false;
      if (key && mirrorIds.has(String(key))) return false;
      return true;
    }).map(r => ({ ...r, recordSource: 'local' as const }));
    return [...fromMirror, ...fromLocal];
  }, [disabledTrees, localSyncedRecords, queuedStatusByTreeId]);

  const counts = useMemo(() => {
    const countableRecords = records.filter(record => {
      if (record.habilitado === false) return false;
      const remoteId = record.remoteTreeId || record.id_a;
      return !remoteId || !queuedStatusByTreeId.has(String(remoteId));
    });
    const countableServerTrees = serverTrees.filter(record =>
      !record.id_a || !queuedStatusByTreeId.has(String(record.id_a))
    );
    const baseCounts = getMyRecordsCounts(countableRecords, countableServerTrees);
    const pending = baseCounts.pending + pendingStatusRecords.length;
    return {
      ...baseCounts,
      pending,
      total: baseCounts.synced + pending + baseCounts.draft,
      disabled: disabledRecords.length,
    };
  }, [disabledRecords.length, pendingStatusRecords.length, queuedStatusByTreeId, records, serverTrees]);

  const activeRecords = useMemo(() => {
    if (activeTab === 'synced') return syncedRecords;
    if (activeTab === 'pending') return pendingRecords;
    if (activeTab === 'disabled') return disabledRecords;
    return draftRecords;
  }, [activeTab, syncedRecords, pendingRecords, disabledRecords, draftRecords]);

  const handleDelete = useCallback((item: any) => {
    setConfirmDelete({ item });
  }, []);

  const confirmDeleteAction = useCallback(async (reason?: string | null) => {
    if (!confirmDelete) return;
    const item = (confirmDelete as any).item || confirmDelete; // Support both object wrappers
    const isServerTree = item?.recordSource === 'server' || (item?.syncStatus === 'synced' && item?.remoteTreeId);
    try {
      if (isServerTree) {
        const serverTreeId = resolveServerTreeId(item);
        if (!serverTreeId) throw new Error('Sin id de servidor');
        const res = await disableServerTree(serverTreeId, reason);
        const localRowId = item.recordSource === 'local' ? item.id : item.localDraft?.id;
        if (res.rejected) {
          // Sin permiso de actualizar en el tenant del árbol: no se encola ni se cambia el estado local.
          setErrorAlert(res.message || 'No tienes permiso para deshabilitar árboles de esta institución.');
        } else if (res.queued) {
          setActiveTab('pending');
          setErrorAlert(res.online
            ? `No se pudo deshabilitar ahora${res.message ? `: ${res.message}` : ''}. Se reintentará al sincronizar.`
            : 'Sin conexión: el árbol se deshabilitará al sincronizar.');
        } else {
          if (typeof localRowId === 'number') await deleteLocalTree(localRowId);
          setActiveTab('disabled');
        }
      } else {
        await deleteLocalTree(item.id || item);
      }
      void loadRecords();
    } catch (error: any) {
      console.error('[useMyRecords] Error al deshabilitar/eliminar el árbol:', error);
      const detail = error?.message ? ` (${error.message})` : '';
      setErrorAlert((isServerTree ? 'No se pudo deshabilitar el árbol.' : 'No se pudo eliminar el registro.') + detail);
    } finally {
      setConfirmDelete(null);
    }
  }, [confirmDelete, loadRecords]);

  const handleEnable = useCallback(async (item: any) => {
    const serverTreeId = resolveServerTreeId(item);
    if (!serverTreeId) {
      setErrorAlert('El árbol no tiene identificador remoto; no se puede rehabilitar.');
      return;
    }
    try {
      const res = await enableServerTree(serverTreeId);
      if (res.rejected) {
        setErrorAlert(res.message || 'No tienes permiso para rehabilitar árboles de esta institución.');
      } else if (res.queued) {
        setActiveTab('pending');
        setErrorAlert(res.online
          ? `No se pudo rehabilitar ahora${res.message ? `: ${res.message}` : ''}. Se reintentará al sincronizar.`
          : 'Sin conexión: el árbol se rehabilitará al sincronizar.');
      } else {
        setActiveTab('synced');
      }
      void loadRecords();
    } catch {
      setErrorAlert('No se pudo rehabilitar el árbol.');
    }
  }, [loadRecords]);

  // Reintento manual: vía SyncManager.retryTreeNow (resetea backoff/contador, sincroniza y registra el
  // resultado con la política). Funciona también para árboles en "necesita atención" (terminal o
  // reintentos agotados), dándoles un intento de cortesía.
  const handleSync = useCallback(async (id: number) => {
    setManualSyncingId(id);
    try {
      const result = await SyncManager.retryTreeNow(id);
      if (!result.ok && result.error) {
        setErrorAlert(`Error al sincronizar el árbol. ${result.error}`);
      }
    } finally {
      await loadRecords();
      setManualSyncingId(null);
    }
  }, [loadRecords]);

  // Exporta el registro a JSON portable (salida cuando el backend lo sigue rechazando). Marca la fila
  // como exportada → habilita el descarte manual. No borra nada.
  const handleExport = useCallback(async (id: number) => {
    try {
      const result = await exportLocalTreeToJson(id);
      if (!result.ok) {
        setErrorAlert(result.message || 'No se pudo exportar el registro.');
      } else if (!result.shared && result.message) {
        setErrorAlert(result.message);
      }
    } catch (error: any) {
      setErrorAlert(`No se pudo exportar el registro.${error?.message ? ` ${error.message}` : ''}`);
    } finally {
      await loadRecords();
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

  const isTreeReady = useCallback(
    (item: any): boolean => {
      if (item?.recordSource === 'local' || item?.localDraft) return true;
      const idA = resolveDetailCacheId(item);
      return idA ? readyTreeIds.has(idA) : false;
    },
    [readyTreeIds]
  );

  // `silent`: descarga lanzada al expandir "Más info"; sin conexión no se interrumpe al usuario con
  // una alerta (la tarjeta ya explica que la ficha es parcial), solo se avisan los errores reales.
  const handlePrepareTreeDetail = useCallback(
    async (item: any, options?: { silent?: boolean }): Promise<boolean> => {
      const idA = resolveDetailCacheId(item);
      const serverTreeId = resolveServerTreeId(item);
      if (!idA || !serverTreeId) {
        if (!options?.silent) setErrorAlert('El árbol no tiene identificador remoto; no se puede preparar para edición.');
        return false;
      }
      setPreparingTreeId(idA);
      try {
        const result = await prepareTreeDetail(serverTreeId, idA);
        if (!result.success) {
          if (options?.silent && result.error === 'NO_CONNECTION') return false;
          setErrorAlert(
            result.error === 'NO_CONNECTION'
              ? 'Conéctate a internet para descargar los datos completos de este árbol.'
              : result.error === 'DETAIL_INCOMPLETE'
                ? 'El servidor no devolvió todos los datos del árbol. Reintenta con buena conexión.'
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
    handleEnable,
    handleSync,
    handleExport,
    handleMarkReviewed,
    loadRecords,
    autoSync,
    isSyncing,
    syncingId,
    toggleAutoSync,
  };
}
