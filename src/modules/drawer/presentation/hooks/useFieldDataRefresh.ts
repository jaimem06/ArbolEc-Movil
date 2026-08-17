import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { StorageService } from '@utils/storage';
import { hasInternetConnection } from '@utils/networkService';
import { Tenant } from '@modules/auth/data/authService';
import {
  TenantPreparationProgress,
  TenantPreparationService,
} from '@modules/auth/data/tenantPreparationService';

/**
 * useFieldDataRefresh — re-ejecuta la preparación offline del tenant para "traer datos nuevamente"
 * en modo prueba (descarga incremental de catálogos + árboles + paquete de mapa).
 *
 * Restringido SIEMPRE al tenant ya seleccionado (el del evento de prueba, fijado por TestModeModal):
 * lee `StorageService.getSelectedTenant()` y nunca recibe ni cambia la selección de tenant. No expone
 * ningún selector, de modo que el usuario no puede cambiarse de tenant ni preparar el de otro evento.
 *
 * Reutiliza `TenantPreparationService.prepareForField` (idempotente, incremental, dedupe por tenantId),
 * el mismo servicio que corre al ingresar en modo prueba. Tras completar, `tb_arbol` local queda con el
 * `eventId` actualizado, habilitando la edición por evento en el mapa de Inicio — sin este botón, si el
 * técnico entró a la sesión antes de que el backend estampara el evento, el gating quedaba en
 * solo-lectura sin forma de repararse desde la app.
 */
export function useFieldDataRefresh(onCompleted?: () => void) {
  const [refreshing, setRefreshing] = useState(false);
  const [progress, setProgress] = useState<TenantPreparationProgress | null>(null);

  const clearProgress = useCallback(() => setProgress(null), []);

  const refresh = useCallback(async () => {
    const selected = await StorageService.getSelectedTenant();
    if (!selected) {
      Alert.alert('Sin tenant activo', 'No hay un tenant de prueba activo para actualizar.');
      return;
    }

    const online = await hasInternetConnection();
    if (!online) {
      Alert.alert('Sin conexión', 'Conéctate a internet para actualizar los datos de campo.');
      return;
    }

    // Construir el tenant SIEMPRE desde la selección actual del evento; nunca desde otra fuente.
    const tenantForPrep: Tenant = {
      tenantId: selected.tenantId,
      tenantSlug: selected.tenantSlug,
      tenantName: selected.tenantName,
      cantonName: selected.cantonName ?? null,
      isPrimary: false,
      center: selected.center ?? null,
      zoom: selected.zoom ?? null,
      bounds: selected.bounds ?? null,
      boundaryGeoJson: selected.boundaryGeoJson ?? null,
      mapVersion: selected.mapVersion ?? null,
    };

    setRefreshing(true);
    setProgress({ stage: 'connection', label: 'Iniciando actualización', percentage: 0 });
    try {
      await TenantPreparationService.prepareForField(tenantForPrep, {
        onProgress: setProgress,
      });
      onCompleted?.();
    } catch (error: any) {
      setProgress({
        stage: 'error',
        label: 'Actualización incompleta',
        detail: error?.message || 'No se pudieron actualizar los datos de campo.',
      });
      Alert.alert(
        'Actualización incompleta',
        error?.message || 'No se pudieron actualizar los datos de campo.',
      );
    } finally {
      setRefreshing(false);
    }
  }, [onCompleted]);

  return { refresh, refreshing, progress, clearProgress };
}
