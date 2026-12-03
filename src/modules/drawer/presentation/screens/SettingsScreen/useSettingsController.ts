import { useCallback, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import NetInfo from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { Paths } from 'expo-file-system';
import { showAlert, showConfirm } from '@components/Alerts';
import { StorageService } from '@utils/storage';
import { hasInternetConnection } from '@utils/networkService';
import { ensureTenantBoundaryCached } from '@utils/tenantMapConfig';
import { activateTenant, fetchMyTenants, setPrimaryTenant, type Tenant } from '@modules/auth/data/authService';
import { TenantLocalRepository, mapLocalSelectorOptionToTenant } from '@modules/auth/data/tenantLocalRepository';
import { TenantPreparationService } from '@modules/auth/data/tenantPreparationService';
import { useTenantPreparationStore, useTenantPermissionsStore, TenantPreparationBusyError } from '@store/index';
import { useCollabStore } from '@store/slices/collabSlice';
import { SyncManager } from '@services/SyncManager';
import { useSyncContext } from '@services/SyncProvider';
import { tryAcquireTenantChange } from '@services/tenantContextLock';
import { SyncCoordinator } from '@sync/SyncCoordinator';
import { SyncEventBus } from '@sync/SyncEventBus';
import { getSettingsOfflineOverview } from '../../../data/settingsOverviewService';
import { getTenantActionBlocker } from './settingsPolicy';

export type SettingsOverview = Awaited<ReturnType<typeof getSettingsOfflineOverview>>;
type Operation = { type: 'activate' | 'primary' | 'prepare'; tenantId: number } | null;
type Permission = { granted: boolean; canAskAgain: boolean } | null;

/**
 * Mientras corre una descarga (pull del SyncCoordinator tras el login o preparación del tenant),
 * los árboles entran por lotes a tb_arbol: los conteos se releen a este ritmo para que la pantalla
 * muestre el avance sin que el usuario tenga que recargarla.
 */
export const LIVE_OVERVIEW_INTERVAL_MS = 2500;

export function useSettingsController() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [activeTenant, setActiveTenant] = useState<Tenant | null>(null);
  const [activeTenantId, setActiveTenantId] = useState<number | null>(null);
  const [publicMode, setPublicMode] = useState(false);
  const [offline, setOffline] = useState(true);
  const [verifiedAssignments, setVerifiedAssignments] = useState(false);
  const [selectionMismatch, setSelectionMismatch] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [overview, setOverview] = useState<SettingsOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [operation, setOperation] = useState<Operation>(null);
  const [location, setLocation] = useState<Permission>(null);
  const [camera, setCamera] = useState<Permission>(null);
  const [freeSpace, setFreeSpace] = useState<number | null>(null);
  const [permissionBusy, setPermissionBusy] = useState<string | null>(null);
  const [savingSync, setSavingSync] = useState(false);
  const focused = useRef(false);
  const activeId = useRef<number | null>(null);
  const actionClaimed = useRef(false);
  const confirmationClaimed = useRef(false);
  const syncPreferenceClaimed = useRef(false);
  const permissionClaimed = useRef(false);
  const refreshTask = useRef<Promise<void> | null>(null);
  const overviewRequest = useRef(0);
  const liveTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const sync = useSyncContext();
  const preparationStatus = useTenantPreparationStore(s => s.status);
  const preparationTenantId = useTenantPreparationStore(s => s.tenantId);
  const preparationProgress = useTenantPreparationStore(s => s.progress);
  const collabBusy = useCollabStore(s => s.sessionActive || s.networkRole !== 'none' || s.treeQueue.length > 0);

  const readDevice = useCallback(async () => {
    const [gps, photo] = await Promise.allSettled([
      Location.getForegroundPermissionsAsync(), ImagePicker.getCameraPermissionsAsync(),
    ]);
    if (!focused.current) return;
    setLocation(gps.status === 'fulfilled' ? gps.value : null);
    setCamera(photo.status === 'fulfilled' ? photo.value : null);
    try { setFreeSpace(Paths.availableDiskSpace); } catch { setFreeSpace(null); }
  }, []);

  // silent: relectura de fondo durante una descarga; no muestra el spinner ni borra el resumen
  // anterior si falla, para que los conteos no parpadeen cada vez que entra un lote de árboles.
  const readOverview = useCallback(async (tenantId: number | null, options: { silent?: boolean } = {}) => {
    const request = ++overviewRequest.current;
    if (!tenantId) { setOverview(null); setOverviewLoading(false); return; }
    if (!options.silent) setOverviewLoading(true);
    try {
      const next = await getSettingsOfflineOverview(tenantId);
      if (focused.current && request === overviewRequest.current && activeId.current === tenantId) setOverview(next);
    } catch {
      if (focused.current && request === overviewRequest.current && !options.silent) setOverview(null);
    } finally {
      if (focused.current && request === overviewRequest.current && !options.silent) setOverviewLoading(false);
    }
  }, []);

  const stopLiveOverview = useCallback(() => {
    if (liveTimer.current) { clearInterval(liveTimer.current); liveTimer.current = null; }
  }, []);

  const startLiveOverview = useCallback(() => {
    if (liveTimer.current || !focused.current) return;
    liveTimer.current = setInterval(() => {
      if (!focused.current) { stopLiveOverview(); return; }
      void readOverview(activeId.current, { silent: true });
    }, LIVE_OVERVIEW_INTERVAL_MS);
  }, [readOverview, stopLiveOverview]);

  const refresh = useCallback((): Promise<void> => {
    if (refreshTask.current) return refreshTask.current;
    const task = (async () => {
      setRefreshing(true);
      setMessage(null);
      setVerifiedAssignments(false);
      try {
        const [context, selected, demo, online, local] = await Promise.all([
          StorageService.getSelectedTenantContext(), StorageService.getSelectedTenant(),
          StorageService.getPublicMode(), hasInternetConnection(),
          TenantLocalRepository.listSelectorTenants().catch(() => []),
        ]);
        if (!focused.current) return;
        activeId.current = context.tenantId;
        setActiveTenantId(context.tenantId);
        setSelectionMismatch(context.mismatch);
        setPublicMode(demo);
        setOffline(!online);
        const localTenants = local.map(mapLocalSelectorOptionToTenant);
        const saved = selected?.tenantId === context.tenantId
          ? { ...selected, cantonName: selected.cantonName ?? null, isPrimary: selected.isPrimary ?? false } as Tenant
          : null;
        setActiveTenant(localTenants.find(t => t.tenantId === context.tenantId) ?? saved);
        setTenants(demo ? (saved ? [saved] : []) : localTenants);
        setOverview(previous => previous?.tenantId === context.tenantId ? previous : null);
        setLoading(false);
        void readOverview(context.tenantId);
        void readDevice();
        if (context.mismatch) setMessage('La selección local está incompleta. Actualiza la lista y vuelve a activar el tenant antes de preparar el teléfono.');
        if (!online || demo) return;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
          const remote = await fetchMyTenants({ signal: controller.signal, throwOnError: true });
          if (!focused.current || activeId.current !== context.tenantId) return;
          setTenants(remote);
          setActiveTenant(remote.find(t => t.tenantId === context.tenantId) ?? saved);
          setVerifiedAssignments(true);
          await TenantLocalRepository.saveCurrentUserAssignments(remote);
          if (context.tenantId) void ensureTenantBoundaryCached(context.tenantId);
        } catch {
          if (focused.current) setMessage('No se pudo actualizar la lista con el servidor. Puedes consultar los datos guardados y volver a intentar.');
        } finally { clearTimeout(timer); }
      } catch {
        if (focused.current) setMessage('No se pudo leer la configuración. Desliza hacia abajo para volver a intentar.');
      } finally {
        if (focused.current) { setLoading(false); setRefreshing(false); }
      }
    })();
    refreshTask.current = task;
    void task.finally(() => { refreshTask.current = null; });
    return task;
  }, [readDevice, readOverview]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    void refresh();
    const net = NetInfo.addEventListener(state => {
      if (focused.current) setOffline(!state.isConnected || state.isInternetReachable === false);
    });
    const app = AppState.addEventListener('change', state => {
      if (state === 'active') { void readDevice(); void readOverview(activeId.current); }
    });
    const preparation = useTenantPreparationStore.subscribe((state, previous) => {
      if (state.status === previous.status) return;
      if (state.status === 'running') startLiveOverview();
      if (state.status === 'done' || state.status === 'error') {
        stopLiveOverview();
        void readOverview(activeId.current); void readDevice();
      }
    });
    if (useTenantPreparationStore.getState().status === 'running') startLiveOverview();
    const sending = SyncManager.subscribe(event => {
      if (event.type === 'syncEnd') void readOverview(activeId.current);
    });
    // Descarga servidor → teléfono (p. ej. la que lanza el login): los árboles entran por lotes,
    // así que se relee en vivo mientras dura y una vez más al terminar cada recurso y al completar.
    if (SyncCoordinator.isRunning) startLiveOverview();
    const pull = [
      SyncEventBus.subscribe('sync:start', () => startLiveOverview()),
      SyncEventBus.subscribe('sync:item-done', () => { void readOverview(activeId.current, { silent: true }); }),
      SyncEventBus.subscribe('sync:complete', () => { stopLiveOverview(); void readOverview(activeId.current, { silent: true }); }),
      SyncEventBus.subscribe('sync:error', () => { void readOverview(activeId.current, { silent: true }); }),
    ];
    return () => {
      focused.current = false; ++overviewRequest.current;
      stopLiveOverview();
      net(); app.remove(); preparation(); sending(); pull.forEach(unsubscribe => unsubscribe());
    };
  }, [refresh, readDevice, readOverview, startLiveOverview, stopLiveOverview]));

  const blocker = useCallback(() => {
    const collab = useCollabStore.getState();
    return getTenantActionBlocker({
      publicMode, offline, assignmentsVerified: verifiedAssignments,
      preparing: useTenantPreparationStore.getState().status === 'running',
      syncing: SyncManager.isBusy,
      collaborating: collab.sessionActive || collab.networkRole !== 'none' || collab.treeQueue.length > 0,
    });
  }, [publicMode, offline, verifiedAssignments]);

  const runAction = useCallback(async (type: NonNullable<Operation>['type'], tenant: Tenant, action: (signal: AbortSignal) => Promise<void>) => {
    if (actionClaimed.current) return;
    const reason = blocker();
    if (reason) { showAlert({ variant: 'warning', title: 'Acción no disponible', message: reason }); return; }
    if (!tenants.some(t => t.tenantId === tenant.tenantId)) return;
    const release = type === 'activate' ? tryAcquireTenantChange() : null;
    if (type === 'activate' && !release) {
      showAlert({ variant: 'warning', title: 'Sincronización en curso', message: 'Espera a que termine la actualización de datos antes de cambiar el tenant.' });
      return;
    }
    actionClaimed.current = true;
    setOperation({ type, tenantId: tenant.tenantId });
    let preparationDelegated = false;
    const controller = new AbortController();
    const timer = type === 'prepare' ? null : setTimeout(() => controller.abort(), 20000);
    try {
      if (!(await hasInternetConnection())) throw new Error('No hay conexión a Internet. Tus datos locales se conservan.');
      const currentReason = blocker();
      if (currentReason) throw new Error(currentReason);
      if (type === 'prepare') preparationDelegated = true;
      await action(controller.signal);
    } catch (error) {
      // El store ya muestra los errores de preparación en cualquier pantalla.
      if (type !== 'prepare' || !preparationDelegated || error instanceof TenantPreparationBusyError) {
        showAlert({ variant: 'error', title: 'No se pudo completar', message: error instanceof Error ? error.message : 'Inténtalo de nuevo.' });
      }
    } finally {
      if (timer) clearTimeout(timer);
      release?.();
      actionClaimed.current = false;
      setOperation(null);
      if (focused.current) void refresh();
    }
  }, [blocker, tenants, refresh]);

  const selectTenant = useCallback(async (tenant: Tenant) => {
    if (confirmationClaimed.current || actionClaimed.current) return;
    const reason = blocker();
    if (reason) { showAlert({ variant: 'warning', title: 'Cambio de tenant', message: reason }); return; }
    confirmationClaimed.current = true;
    try {
      if (!(await showConfirm({ title: 'Activar tenant', message: `Trabajarás en ${tenant.tenantName}. Los registros locales conservarán su tenant. Prepara este ámbito antes de salir a campo.`, confirmText: 'Activar', cancelText: 'Cancelar' }))) return;
      await runAction('activate', tenant, async signal => {
      const result = await activateTenant(tenant.tenantId, { signal });
      if (!result?.token) throw new Error('El servidor no pudo activar este tenant. Verifica tu asignación e inténtalo de nuevo.');
      // Guardar el contexto completo antes de invalidar las vistas evita priorizar un objeto anterior.
      await TenantPreparationService.saveActiveTenant(tenant);
      activeId.current = tenant.tenantId;
      await StorageService.clearMapDataCaches();
      useTenantPreparationStore.getState().dismissResult();
      // Los permisos (canRegister/canUpdate) son por tenant: releerlos para el recién activado.
      void useTenantPermissionsStore.getState().refresh();
      });
    } finally { confirmationClaimed.current = false; }
  }, [blocker, runAction]);

  const makePrimary = useCallback((tenant: Tenant) => runAction('primary', tenant, async signal => {
    if (!(await setPrimaryTenant(tenant.tenantId, { signal }))) throw new Error('No se pudo guardar el tenant principal. Revisa tu conexión y tus permisos.');
    showAlert({ variant: 'success', title: 'Tenant principal actualizado', message: `${tenant.tenantName} se seleccionará al volver a iniciar sesión. El tenant activo actual no cambia.` });
  }), [runAction]);

  const prepare = useCallback((tenant: Tenant) => runAction('prepare', tenant, async () => {
    await useTenantPreparationStore.getState().startPreparation(tenant);
  }), [runAction]);

  const changeAutoSync = useCallback(async (value: boolean) => {
    if (publicMode || syncPreferenceClaimed.current || actionClaimed.current || useTenantPreparationStore.getState().status === 'running') return;
    syncPreferenceClaimed.current = true;
    try {
      if (value && !(await showConfirm({ title: 'Activar envío automático', message: 'Los registros y sus fotos se enviarán al recuperar Internet, por Wi-Fi o datos móviles. Esta preferencia también se aplica en Mis Registros.', confirmText: 'Activar', cancelText: 'Cancelar' }))) return;
      if (actionClaimed.current || useTenantPreparationStore.getState().status === 'running') return;
      setSavingSync(true);
      await sync.toggleAutoSync(value);
    }
    catch { showAlert({ variant: 'error', title: 'Preferencia no guardada', message: 'No se pudo cambiar el envío automático. Inténtalo de nuevo.' }); }
    finally { syncPreferenceClaimed.current = false; setSavingSync(false); }
  }, [publicMode, sync.toggleAutoSync]);

  const configurePermission = useCallback(async (kind: 'location' | 'camera') => {
    if (permissionClaimed.current) return;
    permissionClaimed.current = true;
    setPermissionBusy(kind);
    try {
      const current = kind === 'location' ? location : camera;
      if (current?.granted || current?.canAskAgain === false) await Linking.openSettings();
      else if (kind === 'location') await Location.requestForegroundPermissionsAsync();
      else await ImagePicker.requestCameraPermissionsAsync();
      await readDevice();
    } catch { showAlert({ variant: 'warning', title: 'Permisos del teléfono', message: 'Abre Ajustes del teléfono y revisa los permisos de ArbolEC.' }); }
    finally { permissionClaimed.current = false; setPermissionBusy(null); }
  }, [location, camera, readDevice]);

  return {
    tenants, activeTenant, activeTenantId, publicMode, offline, loading, refreshing, message,
    verifiedAssignments, selectionMismatch, overview, overviewLoading, operation, location, camera, freeSpace,
    permissionBusy, savingSync, collabBusy, refresh, selectTenant, makePrimary, prepare,
    configurePermission, changeAutoSync, autoSync: sync.autoSync, isSyncing: sync.isSyncing,
    preparing: preparationStatus === 'running',
    progress: preparationTenantId === activeTenantId ? preparationProgress : null,
  };
}
