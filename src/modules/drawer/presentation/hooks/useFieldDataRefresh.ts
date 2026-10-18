import { useCallback } from 'react';
import { Alert } from 'react-native';
import { StorageService } from '@utils/storage';
import { hasInternetConnection } from '@utils/networkService';
import { Tenant } from '@modules/auth/data/authService';
import { useTenantPreparationStore, TenantPreparationBusyError } from '@store/index';

/**
 * useFieldDataRefresh — re-ejecuta la preparación offline del tenant para "traer datos nuevamente"
 * en modo prueba (descarga incremental de catálogos + árboles + paquete de mapa).
 *
 * Restringido SIEMPRE al tenant ya seleccionado (el del evento de prueba, fijado por TestModeModal):
 * lee `StorageService.getSelectedTenant()` y nunca recibe ni cambia la selección de tenant. No expone
 * ningún selector, de modo que el usuario no puede cambiarse de tenant ni preparar el de otro evento.
 *
 * Corre por el store global de preparación (`useTenantPreparationStore`), el mismo que usa
 * Configuración: el usuario puede navegar mientras se actualiza, la franja global muestra el
 * progreso y no se lanza en paralelo con otra preparación. Tras completar, `tb_arbol` local queda con
 * el `eventId` actualizado, habilitando la edición por evento en el mapa de Inicio — sin este botón,
 * si el técnico entró a la sesión antes de que el backend estampara el evento, el gating quedaba en
 * solo-lectura sin forma de repararse desde la app.
 */
export function useFieldDataRefresh(onCompleted?: () => void) {
  const refreshing = useTenantPreparationStore((s) => s.status === 'running');
  const progress = useTenantPreparationStore((s) => s.progress);
  const startPreparation = useTenantPreparationStore((s) => s.startPreparation);
  const clearProgress = useTenantPreparationStore((s) => s.dismissResult);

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

    try {
      // El error lo avisa el store con un modal; aquí solo se recarga al completar.
      await startPreparation(tenantForPrep, { errorTitle: 'Actualización incompleta' });
      onCompleted?.();
    } catch (error) {
      if (error instanceof TenantPreparationBusyError) {
        Alert.alert('Actualización en curso', error.message);
      }
    }
  }, [onCompleted, startPreparation]);

  return { refresh, refreshing, progress, clearProgress };
}
