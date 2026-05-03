import type { TreeLocation } from '@components/MapComponent';
import { fetchLocalTreeLocations, isTenantDashboardLocalReady } from '@utils/mapService';
import { StorageService } from '@utils/storage';
import { TenantTreeDashboardService } from '@modules/map/data/tenantTreeDashboardService';
import { getLocalTrees } from './localTreeService';

export type RegisterMapTreeLocation = TreeLocation & {
  isNewRegistration?: boolean;
  source?: 'tenant' | 'local';
};

const pad2 = (value: number): string => String(value).padStart(2, '0');

const getLocalDateKey = (date = new Date()): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

const isRegisteredToday = (dateValue?: string | Date | null): boolean => {
  if (!dateValue) return false;

  if (dateValue instanceof Date) {
    return getLocalDateKey(dateValue) === getLocalDateKey();
  }

  const raw = String(dateValue).trim();
  if (!raw) return false;

  const dateKey = raw.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return dateKey === getLocalDateKey();
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return false;
  return getLocalDateKey(parsed) === getLocalDateKey();
};

const toFiniteCoordinate = (value: unknown): number | null => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const isValidLatLng = (lat: number | null, lng: number | null): boolean => (
  lat !== null &&
  lng !== null &&
  lat >= -90 &&
  lat <= 90 &&
  lng >= -180 &&
  lng <= 180 &&
  lat !== 0 &&
  lng !== 0
);

const resolveTenantId = async (tenantId?: number | null): Promise<number | null> => {
  if (typeof tenantId === 'number' && Number.isFinite(tenantId) && tenantId > 0) {
    return tenantId;
  }

  return StorageService.getSelectedTenantId();
};

const mapLocalTreeToLocation = (tree: any): RegisterMapTreeLocation | null => {
  const lat = toFiniteCoordinate(tree.lat);
  const lng = toFiniteCoordinate(tree.lng);

  if (!isValidLatLng(lat, lng) || lat === null || lng === null) return null;

  return {
    id: `local:${tree.id_a || tree.id}`,
    code: tree.acronimo || String(tree.id || ''),
    treeVerified: tree.estadoRegistro === 'Verificado',
    lat,
    lng,
    isNewRegistration: isRegisteredToday(tree.fechaRegistro),
    source: 'local',
  };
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

  const [tenantTrees, localTrees] = await Promise.all([
    getTenantTreeLocations(resolvedTenantId).catch(() => []),
    getLocalTrees(resolvedTenantId).catch(() => []),
  ]);

  const tenantLocations: RegisterMapTreeLocation[] = tenantTrees.map((tree) => ({
    ...tree,
    source: 'tenant',
    isNewRegistration: Boolean((tree as any).isNewRegistration),
  }));

  const localLocations = localTrees
    .map(mapLocalTreeToLocation)
    .filter((tree): tree is RegisterMapTreeLocation => Boolean(tree));

  return [...tenantLocations, ...localLocations];
};
