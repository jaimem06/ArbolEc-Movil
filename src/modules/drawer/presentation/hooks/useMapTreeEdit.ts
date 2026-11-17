import { useCallback, useState } from 'react';
import {
  getMirrorUpdatedAtMs,
  getTreeDetailCache,
  isDetailReady,
  prepareTreeDetail,
} from '../screens/RegisterTree/data/treeDetailService';
import {
  getServerTreeCodePayloadById,
  getServerTreeRegistrationById,
} from '../screens/RegisterTree/data/serverTreeService';
import {
  adoptRemoteTreeForEdit,
  deleteLocalTree,
  getLocalEditTargetByIdA,
  getLocalTrees,
  isCrossTenantTreeError,
  isServerBackedSyncStatus,
} from '../screens/RegisterTree/data/localTreeService';
import { disableServerTree } from '../screens/RegisterTree/data/treeStatusService';
import { useTenantPermissionsStore } from '@store/slices/tenantPermissionsSlice';
import { mapLocalRecordToForm } from '../screens/RegisterTree/utils/mapLocalRecordToForm';
import { RegisterTreeForm } from '../screens/RegisterTree/types';

// Estado del control de edición tal como lo consume TreeDetailBottomSheet (vía MapComponent).
export type MapTreeEditControlState = 'checking' | 'download' | 'preparing' | 'ready';

// Resultado de getEditState: 'hidden' (sin control) o el estado + si ofrece descarga.
export type MapTreeEditResult =
  | 'hidden'
  | { state: MapTreeEditControlState; downloadable: boolean };

const LOCAL_PREFIX = 'local:';

// Cómo editar el árbol detrás de un marcador del mapa, resuelto al abrir el detalle.
type ResolvedEditTarget =
  | { kind: 'remote'; remoteId: string }
  | { kind: 'localSynced'; remoteId: string }
  | { kind: 'localPending'; idInterno: number; syncStatus: string }
  | { kind: 'blocked'; remoteId: string }
  | { kind: 'unresolvable' };

const PENDING_PHOTOS_MESSAGE =
  'Este registro ya existe en el servidor y solo tiene fotos pendientes. Sincroniza las fotos antes de editarlo.';

/**
 * useMapTreeEdit — orquesta "descargar/editar" desde el detalle del mapa de Inicio para CUALQUIER
 * marcador del tenant (árbol sincronizado o marcador local de tus registros).
 *
 * La lógica vive aquí (no en MapComponent/TreeDetailBottomSheet, que son genéricos). Maneja tres
 * identificadores sin mezclarlos: el id del marcador (controlId, `local:uuid` o id del tenant), el
 * id remoto (remoteId, para /feature, cache, espejo y adopción) y el idInterno (para borradores
 * locales). El "kind" se resuelve al abrir el detalle (checkReadiness) consultando la fila local.
 *
 * En modo normal habilita edición para cualquier árbol del tenant. En modo público (mapa sin sesión)
 * queda todo en solo lectura.
 */
export function useMapTreeEdit(
  navigation: any,
  publicMode: boolean,
  // eventId de la sesión de prueba (null en modo normal). Discriminante para gatear en modo público.
  sessionEventId: number | null,
  // Resuelve el eventId de un árbol del mapa (null = real). Lo provee la screen desde mapLocations.
  getTreeEventId: (treeId: string) => number | null,
  // Se invoca justo antes de navegar al editor (solo en éxito). Permite cerrar el mapa a pantalla
  // completa: un Modal de RN se renderiza sobre el stack y taparía la pantalla de edición.
  onBeforeEditNavigate?: () => void,
  // Dueño de cada marcador y tenant activo: el mapa muestra todo el cantón, pero solo se edita lo
  // propio (la API exige permiso en el tenant del árbol). Sin dato, no se restringe.
  ownership?: { activeTenantId: number | null; getTreeTenantId: (treeId: string) => number | null },
) {
  const [readyTreeIds, setReadyTreeIds] = useState<Set<string>>(new Set());
  const [checkedTreeIds, setCheckedTreeIds] = useState<Set<string>>(new Set());
  const [preparingTreeId, setPreparingTreeId] = useState<string | null>(null);
  const [editTargets, setEditTargets] = useState<Map<string, ResolvedEditTarget>>(new Map());
  const [errorAlert, setErrorAlert] = useState<string | null>(null);

  // Permiso de actualizar en el tenant activo (API de permisos por asignación): sin él la API
  // responde 403 updateNotAllowed, así que el control de edición del mapa se oculta.
  const canUpdate = useTenantPermissionsStore((s) => s.canUpdate);

  // Modo normal: cualquier árbol del tenant es editable si la asignación lo permite. Modo público: solo lectura.
  const isEditable = useCallback(
    (treeId: string): boolean => {
      if (!treeId) return false;
      // Árbol de otro tenant del cantón: solo lectura.
      if (ownership?.activeTenantId != null) {
        const owner = ownership.getTreeTenantId(treeId);
        if (owner != null && owner !== ownership.activeTenantId) return false;
      }
      // Modo normal: cualquier árbol del tenant es editable si la asignación tiene canUpdate.
      if (!publicMode) return canUpdate;
      // Modo prueba: solo los árboles de la sesión de evento (mismo eventId). Los reales (eventId
      // null o de otro evento) quedan en solo lectura y sirven de guía en el mapa.
      return sessionEventId != null && getTreeEventId(treeId) === sessionEventId;
    },
    [publicMode, canUpdate, sessionEventId, getTreeEventId, ownership],
  );

  // Resuelve el "kind" de un marcador. Los ids sin prefijo son árboles remotos del tenant; los
  // `local:` se consultan en tb_arbol_local (incluye adopciones/pending_update que Mis Registros oculta).
  const resolveEditTarget = useCallback(
    async (controlId: string): Promise<ResolvedEditTarget> => {
      if (!controlId.startsWith(LOCAL_PREFIX)) {
        return { kind: 'remote', remoteId: controlId };
      }
      const idA = controlId.slice(LOCAL_PREFIX.length);
      const target = await getLocalEditTargetByIdA(idA);
      if (!target) return { kind: 'unresolvable' };
      if (target.syncStatus === 'pending_photos') return { kind: 'blocked', remoteId: target.remoteTreeId ?? idA };
      if (isServerBackedSyncStatus(target.syncStatus)) {
        // remoteTreeId primero (mismo criterio que resolveServerTreeId); fallback al id_a.
        return { kind: 'localSynced', remoteId: target.remoteTreeId ?? idA };
      }
      return { kind: 'localPending', idInterno: target.idInterno, syncStatus: target.syncStatus };
    },
    [],
  );

  const setEditTarget = useCallback((controlId: string, target: ResolvedEditTarget) => {
    setEditTargets(prev => {
      const next = new Map(prev);
      next.set(controlId, target);
      return next;
    });
  }, []);

  const getEditState = useCallback(
    (treeId: string): MapTreeEditResult => {
      if (!isEditable(treeId)) return 'hidden';
      const target = editTargets.get(treeId);
      if (!target) return { state: 'checking', downloadable: true };
      switch (target.kind) {
        case 'unresolvable':
          return 'hidden';
        case 'blocked':
        case 'localPending':
          // Solo Editar (sin descarga): borrador local o bloqueado por fotos pendientes.
          return { state: 'ready', downloadable: false };
        case 'remote':
        case 'localSynced': {
          if (preparingTreeId === treeId) return { state: 'preparing', downloadable: true };
          if (!checkedTreeIds.has(treeId)) return { state: 'checking', downloadable: true };
          return { state: readyTreeIds.has(treeId) ? 'ready' : 'download', downloadable: true };
        }
      }
    },
    [isEditable, editTargets, preparingTreeId, checkedTreeIds, readyTreeIds],
  );

  const markChecked = useCallback((treeId: string, ready: boolean) => {
    setCheckedTreeIds(prev => (prev.has(treeId) ? prev : new Set(prev).add(treeId)));
    setReadyTreeIds(prev => {
      if (ready === prev.has(treeId)) return prev;
      const next = new Set(prev);
      if (ready) next.add(treeId);
      else next.delete(treeId);
      return next;
    });
  }, []);

  // Al abrir el detalle: resolver el kind y, para remoto/localSynced, si la cache local ya tiene el
  // detalle completo y fresco para editar offline.
  const checkReadiness = useCallback(
    async (treeId: string): Promise<void> => {
      if (!isEditable(treeId)) return;
      try {
        const target = await resolveEditTarget(treeId);
        setEditTarget(treeId, target);
        if (target.kind === 'remote' || target.kind === 'localSynced') {
          const [cache, mirrorUpdatedAt] = await Promise.all([
            getTreeDetailCache(target.remoteId),
            getMirrorUpdatedAtMs(target.remoteId),
          ]);
          markChecked(treeId, isDetailReady(cache, mirrorUpdatedAt));
        }
      } catch (error) {
        console.warn('[useMapTreeEdit] No se pudo calcular readiness de edición:', error);
        setEditTarget(treeId, { kind: 'unresolvable' });
        markChecked(treeId, false);
      }
    },
    [isEditable, resolveEditTarget, setEditTarget, markChecked],
  );

  // Devuelve el remoteId si el target ya resuelto admite descarga remota; null en otro caso.
  const getDownloadRemoteId = useCallback(
    (treeId: string): string | null => {
      const target = editTargets.get(treeId);
      if (target && (target.kind === 'remote' || target.kind === 'localSynced')) return target.remoteId;
      return null;
    },
    [editTargets],
  );

  // Descarga el detalle completo + fotos y llena la cache de lectura. Requiere conexión. No adopta.
  const prepare = useCallback(
    async (treeId: string): Promise<void> => {
      if (!isEditable(treeId)) return;
      const remoteId = getDownloadRemoteId(treeId);
      if (!remoteId) return; // borrador local / bloqueado: no hay descarga
      setPreparingTreeId(treeId);
      try {
        const result = await prepareTreeDetail(remoteId);
        if (!result.success) {
          setErrorAlert(
            result.error === 'NO_CONNECTION'
              ? 'Conéctate a internet para descargar los datos completos de este árbol.'
              : result.error === 'DETAIL_INCOMPLETE'
                ? 'El servidor no devolvió todos los datos del árbol. Reintenta con buena conexión.'
                : result.message || 'No se pudo descargar el detalle del árbol. Intenta nuevamente.',
          );
          // prepareTreeDetail no toca la cache en fallos: recomputar readiness real para no degradar
          // a un árbol que ya era editable offline (p. ej. forzar Descargar sin conexión).
          await checkReadiness(treeId);
          return;
        }
        markChecked(treeId, true);
      } catch (error: any) {
        setErrorAlert(`No se pudo descargar el detalle del árbol.${error?.message ? ` ${error.message}` : ''}`);
        await checkReadiness(treeId);
      } finally {
        setPreparingTreeId(null);
      }
    },
    [isEditable, getDownloadRemoteId, markChecked, checkReadiness],
  );

  // Abre un borrador local en el editor (datos completos desde tb_arbol_local, sin descarga).
  const editLocalDraft = useCallback(
    async (controlId: string, idInterno: number, syncStatus: string): Promise<void> => {
      const idA = controlId.slice(LOCAL_PREFIX.length);
      const trees = await getLocalTrees();
      const item = trees.find(t => t.id_a === idA);
      if (!item) {
        setErrorAlert('No se encontró el borrador local de este árbol.');
        return;
      }
      const initialData = mapLocalRecordToForm(item);
      onBeforeEditNavigate?.();
      navigation.navigate('RegisterTree', {
        localTreeId: idInterno,
        initialData,
        preserveCode: false,
        editSyncStatus: syncStatus,
      });
    },
    [navigation, onBeforeEditNavigate],
  );

  // Adopta el árbol remoto/localSynced como edición y abre el formulario con datos frescos del backend.
  const editRemote = useCallback(
    async (remoteId: string): Promise<void> => {
      const cache = await getTreeDetailCache(remoteId);
      if (!cache || !cache.detailComplete) {
        setErrorAlert('Descarga primero los datos completos de este árbol para poder editarlo sin perder información.');
        return;
      }

      // /feature no devuelve códigos ni estado de revisión; se reponen desde el espejo tb_arbol
      // (igual que Mis Registros), para que el admin vea 'En revisión' y las correcciones de la web.
      const [codeSource, registration] = await Promise.all([
        getServerTreeCodePayloadById(remoteId),
        getServerTreeRegistrationById(remoteId),
      ]);
      const initialData: RegisterTreeForm = {
        ...cache.detalleForm,
        codigoTemporal: codeSource?.codigoTemporal ?? '',
        codigoFinal: codeSource?.codigoFinal ?? '',
        googleCode: codeSource?.googleCode ?? '',
        googleCodeSuffix: codeSource?.googleCodeSuffix ?? '',
        codeMode: codeSource?.codeMode || cache.detalleForm.codeMode || 'PLUS_CODE',
        ...(registration
          ? {
              estadoRegistro: registration.estadoRegistro,
              observacionesRevision: registration.observacionesRevision,
            }
          : {}),
      };

      const codePayload = {
        codigoTemporal: initialData.codigoTemporal,
        codigoFinal: initialData.codigoFinal,
        codigo: initialData.codigoFinal || initialData.codigoTemporal,
        googleCode: initialData.googleCode,
        googleCodeSuffix: initialData.googleCodeSuffix,
        codeMode: initialData.codeMode,
      };

      // Edición normal desde el mapa: no es una corrección.
      const localTreeId = await adoptRemoteTreeForEdit(remoteId, initialData, codePayload, { mode: 'edit' });
      onBeforeEditNavigate?.();
      navigation.navigate('RegisterTree', {
        localTreeId,
        initialData,
        preserveCode: true,
        editSyncStatus: 'synced',
      });
    },
    [navigation, onBeforeEditNavigate],
  );

  const edit = useCallback(
    async (treeId: string): Promise<void> => {
      if (!isEditable(treeId)) return;
      const target = editTargets.get(treeId);
      if (!target) return; // aún resolviendo; el botón Editar se habilita tras checkReadiness
      try {
        switch (target.kind) {
          case 'unresolvable':
            return;
          case 'blocked':
            setErrorAlert(PENDING_PHOTOS_MESSAGE);
            return;
          case 'localPending':
            await editLocalDraft(treeId, target.idInterno, target.syncStatus);
            return;
          case 'remote':
          case 'localSynced':
            await editRemote(target.remoteId);
            return;
        }
      } catch (error: any) {
        console.error('[useMapTreeEdit] No se pudo abrir el editor del árbol:', error);
        setErrorAlert(
          isCrossTenantTreeError(error)
            ? 'Este árbol pertenece a otro tenant. Activa el tenant correcto para editarlo.'
            : 'No se pudo preparar la edición del árbol. Intenta nuevamente.',
        );
      }
    },
    [isEditable, editTargets, editLocalDraft, editRemote],
  );

  // ¿El borrado de este marcador es un deshabilitado lógico en el servidor (exige motivo) o el
  // borrado físico de un borrador local que aún no existe en el servidor (sin motivo)? Lo consume
  // el diálogo de confirmación para pedir el motivo solo cuando aplica.
  const isServerBackedDelete = useCallback(
    (treeId: string): boolean => {
      const target = editTargets.get(treeId);
      if (!target) return false;
      return target.kind === 'remote' || target.kind === 'localSynced' || target.kind === 'blocked';
    },
    [editTargets],
  );

  // Elimina un árbol de prueba: deshabilitado lógico offline-first en el servidor (remoto/synced), o
  // borrado del borrador local si aún no existe en el servidor. Devuelve true si se aplicó o quedó
  // encolada (offline). El gating por eventId lo cubre isEditable.
  const disable = useCallback(
    async (treeId: string, reason?: string | null): Promise<boolean> => {
      if (!isEditable(treeId)) return false;
      const target = editTargets.get(treeId);
      if (!target) return false;
      try {
        switch (target.kind) {
          case 'unresolvable':
            return false;
          case 'localPending':
            // Borrador local aún no sincronizado: no existe en el servidor, se borra localmente.
            await deleteLocalTree(target.idInterno);
            return true;
          case 'blocked':
          case 'remote':
          case 'localSynced': {
            const outcome = await disableServerTree(target.remoteId, reason ?? null);
            if (outcome.rejected) {
              setErrorAlert(outcome.message || 'No tienes permiso para eliminar árboles de esta institución.');
              return false;
            }
            return true;
          }
        }
      } catch (error: any) {
        console.error('[useMapTreeEdit] No se pudo eliminar el árbol:', error);
        setErrorAlert(
          isCrossTenantTreeError(error)
            ? 'Este árbol pertenece a otro tenant. Actívalo para poder eliminarlo.'
            : 'No se pudo eliminar el árbol. Intenta nuevamente.',
        );
        return false;
      }
    },
    [isEditable, editTargets],
  );

  return {
    getEditState,
    checkReadiness,
    prepare,
    edit,
    disable,
    isServerBackedDelete,
    errorAlert,
    setErrorAlert,
  };
}
