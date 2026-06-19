import { useCallback, useState } from 'react';
import {
  getMirrorUpdatedAtMs,
  getTreeDetailCache,
  isDetailReady,
  prepareTreeDetail,
} from '../screens/RegisterTree/data/treeDetailService';
import { getServerTreeCodePayloadById, getServerTreeRegistrationById } from '../screens/RegisterTree/data/serverTreeService';
import { adoptRemoteTreeForEdit, isCrossTenantTreeError } from '../screens/RegisterTree/data/localTreeService';
import { RegisterTreeForm } from '../screens/RegisterTree/types';

export type TreeEditState = 'hidden' | 'checking' | 'download' | 'preparing' | 'ready';

/**
 * useMapTreeEdit — orquesta el flujo "descargar para editar" desde el detalle del mapa de Inicio,
 * replicando el de "Mis Registros → Sincronizados" pero para CUALQUIER árbol sincronizado del tenant.
 *
 * La lógica vive aquí (no en MapComponent/TreeDetailBottomSheet, que son genéricos y reutilizables).
 * El id del árbol del mapa es tb_arbol.id_a: la misma clave que usan la descarga (/feature),
 * la cache de detalle y el espejo, por lo que readiness/prepare/edit son consistentes.
 *
 * No aplica a borradores locales (ids 'local:') ni en modo público.
 */
export function useMapTreeEdit(
  navigation: any,
  publicMode: boolean,
  // Se invoca justo antes de navegar al editor (solo en éxito). Permite cerrar el mapa a pantalla
  // completa: un Modal de RN se renderiza sobre el stack y taparía la pantalla de edición.
  onBeforeEditNavigate?: () => void,
) {
  const [readyTreeIds, setReadyTreeIds] = useState<Set<string>>(new Set());
  const [checkedTreeIds, setCheckedTreeIds] = useState<Set<string>>(new Set());
  const [preparingTreeId, setPreparingTreeId] = useState<string | null>(null);
  const [errorAlert, setErrorAlert] = useState<string | null>(null);

  const isEditable = useCallback(
    (treeId: string): boolean => Boolean(treeId) && !treeId.startsWith('local:') && !publicMode,
    [publicMode],
  );

  const getEditState = useCallback(
    (treeId: string): TreeEditState => {
      if (!isEditable(treeId)) return 'hidden';
      if (preparingTreeId === treeId) return 'preparing';
      if (!checkedTreeIds.has(treeId)) return 'checking';
      return readyTreeIds.has(treeId) ? 'ready' : 'download';
    },
    [isEditable, preparingTreeId, checkedTreeIds, readyTreeIds],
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

  // Al abrir el detalle: ¿la cache local ya tiene el detalle completo y fresco para editar offline?
  const checkReadiness = useCallback(
    async (treeId: string): Promise<void> => {
      if (!isEditable(treeId)) return;
      try {
        const [cache, mirrorUpdatedAt] = await Promise.all([
          getTreeDetailCache(treeId),
          getMirrorUpdatedAtMs(treeId),
        ]);
        markChecked(treeId, isDetailReady(cache, mirrorUpdatedAt));
      } catch (error) {
        console.warn('[useMapTreeEdit] No se pudo calcular readiness de edición:', error);
        markChecked(treeId, false);
      }
    },
    [isEditable, markChecked],
  );

  // Descarga el detalle completo + fotos y llena la cache de lectura. Requiere conexión. No adopta.
  const prepare = useCallback(
    async (treeId: string): Promise<void> => {
      if (!isEditable(treeId)) return;
      setPreparingTreeId(treeId);
      try {
        const result = await prepareTreeDetail(treeId);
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
    [isEditable, markChecked, checkReadiness],
  );

  // Adopta el árbol synced como edición y abre el formulario con todos los datos (offline).
  const edit = useCallback(
    async (treeId: string): Promise<void> => {
      if (!isEditable(treeId)) return;
      try {
        const cache = await getTreeDetailCache(treeId);
        if (!cache || !cache.detailComplete) {
          setErrorAlert('Descarga primero los datos completos de este árbol para poder editarlo sin perder información.');
          markChecked(treeId, false);
          return;
        }

        // /feature no devuelve códigos ni estado de revisión; se reponen desde el espejo tb_arbol
        // (igual que Mis Registros). El estado/observaciones permiten al admin ver 'En revisión' y
        // las correcciones de la web al editar desde el mapa.
        const [codeSource, registration] = await Promise.all([
          getServerTreeCodePayloadById(treeId),
          getServerTreeRegistrationById(treeId),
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

        const localTreeId = await adoptRemoteTreeForEdit(treeId, initialData, codePayload, { mode: 'edit' });
        onBeforeEditNavigate?.();
        navigation.navigate('RegisterTree', {
          localTreeId,
          initialData,
          preserveCode: true,
          editSyncStatus: 'synced',
        });
      } catch (error: any) {
        console.error('[useMapTreeEdit] No se pudo abrir el editor del árbol:', error);
        setErrorAlert(
          isCrossTenantTreeError(error)
            ? 'Este árbol pertenece a otro tenant. Activa el tenant correcto para editarlo.'
            : 'No se pudo preparar la edición del árbol. Intenta nuevamente.',
        );
      }
    },
    [isEditable, markChecked, navigation, onBeforeEditNavigate],
  );

  return {
    getEditState,
    checkReadiness,
    prepare,
    edit,
    errorAlert,
    setErrorAlert,
  };
}
