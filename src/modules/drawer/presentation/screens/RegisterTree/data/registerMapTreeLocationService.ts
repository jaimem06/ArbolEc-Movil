import type { TreeLocation } from '@components/MapComponent';
import {
  fetchLocalTreeLocations,
  fetchRegisterLocalTreeLocations,
  isTenantDashboardLocalReady,
  mergeTreeLocationsWithLocalMarkers,
} from '@utils/mapService';
import { StorageService } from '@utils/storage';
import { TenantTreeDashboardService } from '@modules/map/data/tenantTreeDashboardService';

export type RegisterMapTreeLocation = TreeLocation & {
  source?: 'tenant' | 'local';
};

const resolveTenantId = async (tenantId?: number | null): Promise<number | null> => {
  if (typeof tenantId === 'number' && Number.isFinite(tenantId) && tenantId > 0) {
    return tenantId;
  }
  return StorageService.getSelectedTenantId();
};

const getTenantTreeLocations = async (tenantId: number): Promise<TreeLocation[]> => {
  const canUseLocalTenantTrees = await isTenantDashboardLocalReady(tenantId).catch(() => false);
  if (canUseLocalTenantTrees) {
    return fetchLocalTreeLocations(tenantId);
  }

  try {
    const dashboardData = await TenantTreeDashboardService.fetchDashboardData();
    return dashboardData.locations;
  } catch {
    return fetchLocalTreeLocations(tenantId);
  }
};

export const getRegisterMapTreeLocations = async (
  tenantId?: number | null,
): Promise<RegisterMapTreeLocation[]> => {
  const resolvedTenantId = await resolveTenantId(tenantId);
  if (!resolvedTenantId) return [];

  const [tenantTrees, localDraftTrees] = await Promise.all([
    getTenantTreeLocations(resolvedTenantId).catch(() => []),
    fetchRegisterLocalTreeLocations(resolvedTenantId).catch(() => []),
  ]);

  const tenantLocations: RegisterMapTreeLocation[] = tenantTrees.map((tree) => ({
    ...tree,
    source: 'tenant' as const,
  }));

  const localLocations: RegisterMapTreeLocation[] = localDraftTrees.map((tree) => ({
    ...tree,
    source: 'local' as const,
  }));

  // Dedupe servidor↔local (una adopción pending_update existe en ambos lados) + synced primero
  // (capa inferior en Mapbox), locales al final (se pintan encima).
  return mergeTreeLocationsWithLocalMarkers(tenantLocations, localLocations) as RegisterMapTreeLocation[];
};
