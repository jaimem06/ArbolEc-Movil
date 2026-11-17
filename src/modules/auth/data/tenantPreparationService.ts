import { Tenant, activateTenant, fetchMyTenants, getTenantIdFromToken } from './authService';
import { TenantLocalRepository, mapLocalSelectorOptionToTenant } from './tenantLocalRepository';
import { SelectedTenant, StorageService, TenantPreparationMeta } from '@utils/storage';
import { hasInternetConnection } from '@utils/networkService';
import {
  getOfflineMapPackVersion,
  OFFLINE_MAP_UNAVAILABLE_LABEL,
  OfflineMapService,
} from '@utils/offlineMapService';
import { preloadTenantLocationsForOffline } from '@utils/mapService';
import {
  ensureTenantBoundaryCached,
  getCurrentTenantMapConfig,
  syncTenantBoundaryFromApi,
} from '@utils/tenantMapConfig';
import { SyncCoordinatorProgress } from '@sync/SyncCoordinator';
import { refreshMetaFeatures } from '@sync/services/MetaFeatureCatalogService';
import { hasUsablePublicCatalogs } from '@sync/services/publicCatalogBootstrap';

export interface TenantPreparationResult {
  tenantId: number;
  preparedAt: string;
  locationsCount: number;
  mapPackVersion: string | null;
  mapPackReused: boolean;
}

export type TenantPreparationStage =
  | 'connection'
  | 'activeTenant'
  | 'mapConfig'
  | 'mapPack'
  | 'sync'
  | 'finalizing'
  | 'done'
  | 'error';

export interface TenantPreparationProgress {
  stage: TenantPreparationStage;
  label: string;
  detail?: string;
  percentage?: number;
  elapsedMs?: number;
  resource?: string;
  count?: number;
  indeterminate?: boolean;
}

interface TenantPreparationOptions {
  onProgress?: (progress: TenantPreparationProgress) => void;
}

const inFlightPreparations = new Map<number, Promise<TenantPreparationResult>>();

const SYNC_RESOURCE_LABELS: Record<string, string> = {
  families: 'familias',
  species: 'especies',
  pseudonyms: 'nombres comunes',
  sites: 'sitios',
  categories: 'categorías',
  category_types: 'tipos de categoría',
  zone_types: 'tipos de eje verde',
  site_types: 'tipos de emplazamiento',
  trees: 'árboles',
};

const clampPercentage = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));

const getSyncProgressPercentage = (progress: SyncCoordinatorProgress): number => {
  if (!progress.total || !progress.index) return 60;
  const base = 60;
  const range = 34;
  const completedBefore = Math.max(progress.index - 1, 0);
  const resourceShare = range / progress.total;
  const resourceStart = base + completedBefore * resourceShare;
  const count = Number(progress.count ?? 0);
  const totalCount = Number(progress.totalCount ?? 0);
  const recordRatio = totalCount > 0
    ? Math.max(0, Math.min(1, count / totalCount))
    : 0;

  if (progress.phase === 'resource-complete') {
    return clampPercentage(base + progress.index * resourceShare);
  }

  if (progress.repositoryPhase === 'fetching' && totalCount > 0) {
    return clampPercentage(resourceStart + resourceShare * recordRatio * 0.55);
  }

  if (progress.repositoryPhase === 'fetched') {
    return clampPercentage(resourceStart + resourceShare * 0.55);
  }

  if (progress.repositoryPhase === 'persisting' && totalCount > 0) {
    return clampPercentage(resourceStart + resourceShare * (0.55 + recordRatio * 0.4));
  }

  if (progress.repositoryPhase === 'persisted') {
    return clampPercentage(resourceStart + resourceShare * 0.95);
  }

  return clampPercentage(resourceStart + resourceShare * 0.25);
};

const buildSyncProgressMessage = (progress: SyncCoordinatorProgress): TenantPreparationProgress => {
  if (progress.phase === 'manifest') {
    return {
      stage: 'sync',
      label: 'Revisando cambios disponibles',
      percentage: 56,
    };
  }

  if (progress.phase === 'manifest-error') {
    return {
      stage: 'error',
      label: 'No se pudo revisar cambios',
      detail: 'Intenta preparar el tenant nuevamente.',
      percentage: 56,
    };
  }

  if (progress.phase === 'planning') {
    return {
      stage: 'sync',
      label: 'Comparando versiones locales',
      percentage: 58,
    };
  }

  if (progress.phase === 'offline') {
    return {
      stage: 'error',
      label: 'Sin conexión',
      detail: 'La sincronización offline se interrumpió.',
      percentage: 56,
    };
  }

  if (progress.phase === 'skipped') {
    return {
      stage: 'sync',
      label: 'Datos offline al día',
      detail: 'No se encontraron cambios nuevos.',
      percentage: 94,
    };
  }

  if (progress.phase === 'complete') {
    return {
      stage: 'sync',
      label: 'Datos offline sincronizados',
      percentage: 95,
    };
  }

  const resourceName = progress.resource
    ? SYNC_RESOURCE_LABELS[progress.resource] ?? progress.resource
    : 'recursos';
  const position = progress.total && progress.index
    ? `${progress.index}/${progress.total}`
    : '';

  if (progress.phase === 'resource-error') {
    return {
      stage: 'error',
      label: `No se pudo sincronizar ${resourceName}`,
      detail: progress.error,
      percentage: getSyncProgressPercentage(progress),
      resource: progress.resource,
    };
  }

  if (progress.phase === 'resource-complete') {
    return {
      stage: 'sync',
      label: `Sincronizado: ${resourceName}`,
      detail: `${position}${progress.count != null ? ` · ${progress.count} registros` : ''}`,
      percentage: getSyncProgressPercentage(progress),
      resource: progress.resource,
      count: progress.count,
    };
  }

  if (progress.repositoryPhase === 'fetching') {
    const downloadDetail = progress.totalCount
      ? `${position} · ${progress.count ?? 0}/${progress.totalCount} registros recibidos`
      : `${position} · esperando respuesta del servidor`;
    return {
      stage: 'sync',
      label: `Descargando ${resourceName}`,
      detail: progress.resource === 'trees' ? downloadDetail : position,
      percentage: getSyncProgressPercentage(progress),
      resource: progress.resource,
      count: progress.count,
      indeterminate: progress.resource === 'trees' && !progress.totalCount,
    };
  }

  if (progress.repositoryPhase === 'fetched') {
    return {
      stage: 'sync',
      label: `Recibido: ${resourceName}`,
      detail: `${position}${progress.count != null ? ` · ${progress.count} registros` : ''}`,
      percentage: getSyncProgressPercentage(progress),
      resource: progress.resource,
      count: progress.count,
    };
  }

  if (progress.repositoryPhase === 'persisting') {
    const persistDetail = progress.totalCount
      ? `${position} · ${progress.count ?? 0}/${progress.totalCount} registros guardados`
      : `${position}${progress.count != null ? ` · ${progress.count} registros` : ''}`;
    return {
      stage: 'sync',
      label: `Guardando ${resourceName}`,
      detail: progress.resource === 'trees' ? persistDetail : `${position}${progress.count != null ? ` · ${progress.count} registros` : ''}`,
      percentage: getSyncProgressPercentage(progress),
      resource: progress.resource,
      count: progress.count,
      indeterminate: progress.resource === 'trees' && !progress.totalCount,
    };
  }

  return {
    stage: 'sync',
    label: `Sincronizando ${resourceName}`,
    detail: position,
    percentage: getSyncProgressPercentage(progress),
    resource: progress.resource,
  };
};

export const normalizeTenantForStorage = (tenant: Tenant): SelectedTenant => ({
  tenantId: tenant.tenantId,
  tenantSlug: tenant.tenantSlug,
  tenantName: tenant.tenantName,
  cantonName: tenant.cantonName,
  isPrimary: tenant.isPrimary,
  center: tenant.center ?? null,
  zoom: tenant.zoom ?? null,
  bounds: tenant.bounds ?? null,
  boundaryGeoJson: null,
  mapVersion: tenant.mapVersion ?? null,
  ...(typeof tenant.canRegister === 'boolean' ? { canRegister: tenant.canRegister } : {}),
  ...(typeof tenant.canUpdate === 'boolean' ? { canUpdate: tenant.canUpdate } : {}),
});

/** Sin metacaracterísticas no se puede guardar un registro: solo sigue si ya hay alguna local. */
const refreshMeasurementCatalog = async (): Promise<void> => {
  try {
    await refreshMetaFeatures();
  } catch (error) {
    if (!(await hasUsablePublicCatalogs())) throw error;
    console.warn('[TenantPreparation] Se conservan las metacaracterísticas locales:', error);
  }
};

export const TenantPreparationService = {
  async saveActiveTenant(tenant: Tenant): Promise<void> {
    await StorageService.saveSelectedTenant(normalizeTenantForStorage(tenant));
  },

  /**
   * Resuelve y persiste el tenant activo a partir del `tenantId` embebido en el JWT (login).
   *
   * REGLA DURA: nunca dejar `selectedTenantId` sin su objeto `selectedTenant`. Varias pantallas leen el
   * OBJETO (InicioScreen para nombre/dashboard/mapa, tenantMapConfig, useMyRecords, SettingsScreen); si
   * falta, Inicio cae al selector público y si está desactualizado muestra el tenant anterior. Por eso
   * este método escribe objeto + id atómicamente (`saveSelectedTenant`) y limpia los caches de
   * mapa/dashboard, igual que hace Configuración al cambiar de tenant.
   *
   * Devuelve el Tenant, o `null` si no se pudo resolver por ninguna vía: en ese caso el caller NO debe
   * entrar a Inicio, sino guiar a Configuración.
   */
  async resolveAndSaveActiveTenant(tenantId: number): Promise<Tenant | null> {
    let tenant: Tenant | null = null;

    // 1) Fuente autoritativa (el login siempre es online).
    try {
      const tenants = await fetchMyTenants();
      tenant = tenants.find(t => t.tenantId === tenantId) ?? null;
      if (tenants.length > 0) {
        await TenantLocalRepository.saveCurrentUserAssignments(tenants).catch(() => {});
      }
    } catch (error) {
      console.warn('[TenantPreparation] No se pudo obtener /user-tenants/me:', error);
    }

    // 2) Fallback: snapshot local de asignaciones (por si la red falló justo aquí).
    if (!tenant) {
      try {
        const local = await TenantLocalRepository.listSelectorTenants();
        const match = local.find(t => t.tenantId === tenantId);
        tenant = match ? mapLocalSelectorOptionToTenant(match) : null;
      } catch (error) {
        console.warn('[TenantPreparation] No se pudo leer el snapshot local de tenants:', error);
      }
    }

    if (!tenant) return null;

    await StorageService.clearMapDataCaches();
    await this.saveActiveTenant(tenant);
    return tenant;
  },

  async getPreparationMeta(tenantId: number): Promise<TenantPreparationMeta | null> {
    return StorageService.getTenantPreparationMeta(tenantId);
  },

  async prepareForField(
    tenant: Tenant,
    options: TenantPreparationOptions = {},
  ): Promise<TenantPreparationResult> {
    const running = inFlightPreparations.get(tenant.tenantId);
    if (running) return running;

    const task = this.runPreparation(tenant, options).finally(() => {
      inFlightPreparations.delete(tenant.tenantId);
    });

    inFlightPreparations.set(tenant.tenantId, task);
    return task;
  },

  async runPreparation(
    tenant: Tenant,
    options: TenantPreparationOptions = {},
  ): Promise<TenantPreparationResult> {
    const startedAt = Date.now();
    let lastProgress: TenantPreparationProgress | null = null;
    const report = (progress: TenantPreparationProgress) => {
      lastProgress = progress;
      options.onProgress?.({
        ...progress,
        percentage: progress.percentage != null ? clampPercentage(progress.percentage) : undefined,
        elapsedMs: Date.now() - startedAt,
      });
    };

    const heartbeat = setInterval(() => {
      if (!lastProgress || lastProgress.stage === 'done' || lastProgress.stage === 'error') {
        return;
      }
      report(lastProgress);
    }, 1000);

    try {
      report({
        stage: 'connection',
        label: 'Verificando conexión',
        percentage: 5,
      });

      const online = await hasInternetConnection();
      if (!online) {
        report({
          stage: 'error',
          label: 'Sin conexión',
          detail: 'Necesitas conexión a internet para preparar el tenant.',
          percentage: 5,
        });
        throw new Error('Necesitas conexión a internet para preparar el tenant.');
      }

      // El claim de tenant vive SOLO en el JWT y lo inserta /auth/activate-tenant. La selección local
      // (StorageService) sobrevive al re-login, pero el token NO: al volver a iniciar sesión el JWT
      // llega sin tenantId aunque la UI muestre el tenant ya seleccionado. Preparar sin re-activar
      // hacía fallar los recursos con scope de tenant (/sync/site-tenants, /sync/site-sections) con
      // 400 "Token sin tenantId activo". Idempotente: si el token ya trae el tenant correcto, no llama
      // a la API.
      const tokenTenantId = await getTenantIdFromToken();
      if (tokenTenantId !== tenant.tenantId) {
        report({
          stage: 'connection',
          label: 'Activando tenant',
          percentage: 8,
        });
        const activated = await activateTenant(tenant.tenantId);
        if (!activated?.token) {
          const message =
            'No se pudo activar el tenant en el servidor. Vuelve a seleccionarlo o inicia sesión de nuevo.';
          report({
            stage: 'error',
            label: 'Tenant no activado',
            detail: message,
            percentage: 8,
          });
          throw new Error(message);
        }
      }

      report({
        stage: 'activeTenant',
        label: 'Guardando tenant activo',
        percentage: 10,
      });
      await this.saveActiveTenant(tenant);

      report({
        stage: 'mapConfig',
        label: 'Preparando configuración del mapa',
        percentage: 15,
      });
      if (tenant.tenantId) await ensureTenantBoundaryCached(tenant.tenantId);
      let mapConfig = await getCurrentTenantMapConfig();
      const mapPackVersion = getOfflineMapPackVersion(mapConfig.mapVersion);

      if (!mapConfig.boundaryGeoJson && tenant.tenantId) {
        report({
          stage: 'mapConfig',
          label: 'Descargando límites del tenant',
          percentage: 17,
        });
        const cachedBoundary = await syncTenantBoundaryFromApi(tenant.tenantId, { requireAreaBoundary: true });
        if (cachedBoundary) {
          mapConfig = { ...mapConfig, boundaryGeoJson: cachedBoundary };
        }
      }

      // Sin límite, el formulario no valida la ubicación en campo: «listo» sería falso.
      if (!mapConfig.boundaryGeoJson) {
        const message = 'No se pudo descargar el límite del tenant. Revisa la conexión y vuelve a preparar.';
        report({ stage: 'error', label: 'Límite no disponible', detail: message, percentage: 17 });
        throw new Error(message);
      }

      report({
        stage: 'mapPack',
        label: 'Preparando mapa offline',
        percentage: 20,
      });
      const mapPack = await OfflineMapService.prepareTenantOffline({
        tenantId: tenant.tenantId,
        slug: tenant.tenantSlug,
        center: mapConfig.center,
        bounds: mapConfig.bounds,
        boundaryGeoJson: mapConfig.boundaryGeoJson || undefined,
        version: mapConfig.mapVersion,
      }, (percentage, status) => {
        report({
          stage: 'mapPack',
          label: 'Preparando mapa offline',
          detail: status,
          percentage: 20 + (percentage * 0.35),
          indeterminate: percentage <= 0,
        });
      });

      const mapPackLabel = mapPack.skipped
        ? OFFLINE_MAP_UNAVAILABLE_LABEL
        : mapPack.reused
          ? 'Mapa offline ya estaba listo'
          : 'Mapa offline preparado';
      const preparedMapPackVersion = mapPack.skipped ? null : mapPackVersion;

      report({
        stage: 'sync',
        label: mapPackLabel,
        detail: 'Iniciando sincronización de datos.',
        percentage: 55,
      });

      const locationsCount = await preloadTenantLocationsForOffline(tenant.tenantId, {
        onSyncProgress: progress => report(buildSyncProgressMessage(progress)),
        failOnSyncError: true,
      });

      await refreshMeasurementCatalog();

      report({
        stage: 'finalizing',
        label: 'Cerrando preparación local',
        percentage: 98,
      });

      const preparedAt = new Date().toISOString();

      await StorageService.saveTenantPreparationMeta({
        tenantId: tenant.tenantId,
        preparedAt,
        mapPackVersion: preparedMapPackVersion,
        locationsCacheVersion: `${tenant.tenantId}-${locationsCount}-${preparedAt}`,
      });

      report({
        stage: 'done',
        label: 'Tenant listo para campo',
        detail: mapPack.skipped
          ? `${locationsCount} árboles sincronizados. ${OFFLINE_MAP_UNAVAILABLE_LABEL}.`
          : `${locationsCount} árboles visibles en mapa sin conexión.`,
        percentage: 100,
        count: locationsCount,
      });

      return {
        tenantId: tenant.tenantId,
        preparedAt,
        locationsCount,
        mapPackVersion: preparedMapPackVersion,
        mapPackReused: mapPack.reused,
      };
    } finally {
      clearInterval(heartbeat);
    }
  },
};
