import NetInfo from '@react-native-community/netinfo';
import { inArray } from 'drizzle-orm';

import { API_CONFIG } from '@config/apiConfig';
import SecureStorage from '@modules/auth/data/secureStorage';
import { getDb } from '@modules/database/config';
import { tb_especie } from '@db/schema';
import type { DashboardData, DashboardMeta, TreeLocation } from '@utils/mapService';

interface TenantTreeDashboardFetchOptions {
  forceRefresh?: boolean;
}

interface RemoteTenantTree {
  id_a: string;
  codigo: string | null;
  arbolVerificado: boolean | number | null;
  vivo: boolean | number | null;
  idEspecie: number | null;
  biomasaCalculada: number | null;
  biomasaValida: boolean | number | null;
  lat: number | null;
  lng: number | null;
}

interface TenantTreePageResponse {
  trees?: RemoteTenantTree[];
  total?: number;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
    nextPage: number | null;
  };
}

const PAGE_LIMIT = 500;
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 700;
const RETRYABLE_HTTP_STATUS = new Set([408, 429]);

const sleep = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));

const toBoolean = (value: unknown): boolean =>
  value === true || value === 1;

const isValidCoordinate = (lat: unknown, lng: unknown): boolean => {
  if (lat === null || lat === undefined || lng === null || lng === undefined) {
    return false;
  }

  if (lat === '' || lng === '') {
    return false;
  }

  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  return (
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180
  );
};

const buildPageUrl = (page: number): string => {
  const separator = API_CONFIG.TREE.TENANT_LOCATIONS.includes('?') ? '&' : '?';
  return `${API_CONFIG.TREE.TENANT_LOCATIONS}${separator}page=${page}&limit=${PAGE_LIMIT}`;
};

const fetchPageWithRetry = async (
  url: string,
  headers: Record<string, string>,
): Promise<TenantTreePageResponse> => {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      let response: Response;
      try {
        response = await fetch(url, { headers });
      } catch (error: any) {
        throw new Error(
          `Network request failed. URL: ${url}. ` +
          `Si usa Android con backend local, confirme adb reverse tcp:4000 tcp:4000 o use la IP LAN/HTTPS. ` +
          `Detalle: ${error?.message ?? error}`
        );
      }

      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        (error as any).retryable = response.status >= 500 || RETRYABLE_HTTP_STATUS.has(response.status);
        throw error;
      }

      return await response.json() as TenantTreePageResponse;
    } catch (error: any) {
      lastError = error;
      if (error?.retryable === false || attempt === MAX_RETRIES) {
        throw error;
      }
      await sleep(RETRY_DELAY_MS * attempt);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('No se pudieron cargar árboles del tenant.');
};

const fetchRemoteTrees = async (): Promise<RemoteTenantTree[]> => {
  const netState = await NetInfo.fetch();
  const online = Boolean(netState.isConnected) && netState.isInternetReachable !== false;
  if (!online) {
    throw new Error('Necesitas conexión a internet para cargar los árboles del tenant.');
  }

  const token = await SecureStorage.getToken();
  if (!token) {
    throw new Error('No hay sesión activa para cargar los árboles del tenant.');
  }

  const headers = { Authorization: `Bearer ${token}` };
  const records: RemoteTenantTree[] = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const data = await fetchPageWithRetry(buildPageUrl(page), headers);
    const pageRecords = Array.isArray(data.trees) ? data.trees : [];
    records.push(...pageRecords);

    const pagination = data.pagination;
    const total = Number(data.total ?? pagination?.total ?? records.length);
    hasMore = pagination
      ? pagination.hasMore
      : pageRecords.length === PAGE_LIMIT && records.length < total;
    page = pagination?.nextPage ?? page + 1;
  }

  return records;
};

const toLocations = (records: RemoteTenantTree[]): TreeLocation[] =>
  records.reduce<TreeLocation[]>((acc, record) => {
    if (!record.id_a || !isValidCoordinate(record.lat, record.lng)) return acc;

    acc.push({
      id: record.id_a,
      code: record.codigo ?? '',
      treeVerified: toBoolean(record.arbolVerificado),
      lat: Number(record.lat),
      lng: Number(record.lng),
    });

    return acc;
  }, []);

const getSpeciesNamesById = async (
  records: RemoteTenantTree[],
): Promise<Map<number, string>> => {
  const speciesIds = Array.from(new Set(
    records
      .map(record => record.idEspecie)
      .filter((id): id is number => typeof id === 'number' && Number.isFinite(id))
  ));

  if (speciesIds.length === 0) return new Map();

  const rows = await getDb()
    .select({
      id: tb_especie.id_e,
      name: tb_especie.nombre_cientifico,
    })
    .from(tb_especie)
    .where(inArray(tb_especie.id_e, speciesIds));

  return new Map(rows.map(row => [row.id, row.name ?? `Especie ${row.id}`]));
};

/**
 * Métricas sobre TODOS los árboles activos que devuelve el backend.
 *
 * OJO: no filtrar por coordenadas válidas. `locations` (lo pintable en el mapa)
 * sí las exige, pero un árbol sin lat/lng está registrado y debe contarse — al
 * contar sobre `locations` el total quedaba por debajo del real.
 */
const buildMeta = async (
  records: RemoteTenantTree[],
): Promise<DashboardMeta> => {
  const speciesNamesById = await getSpeciesNamesById(records);
  const speciesCounts = records.reduce<Record<string, number>>((acc, record) => {
    const id = record.idEspecie;
    const key = id != null
      ? speciesNamesById.get(id) ?? `Especie ${id}`
      : 'Sin especie';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const aliveTrees = records.filter(record => toBoolean(record.vivo)).length;
  const verifiedTrees = records.filter(record => toBoolean(record.arbolVerificado)).length;
  const treesWithBiomass = records.filter(record =>
    toBoolean(record.biomasaValida) && Number(record.biomasaCalculada) > 0
  );
  const totalBiomass = treesWithBiomass.reduce(
    (sum, record) => sum + Number(record.biomasaCalculada || 0),
    0,
  );

  return {
    generatedAt: new Date().toISOString(),
    totalTrees: records.length,
    totalSpecies: Object.keys(speciesCounts).length,
    aliveTrees,
    deadTrees: records.length - aliveTrees,
    verifiedTrees,
    unverifiedTrees: records.length - verifiedTrees,
    totalBiomass: totalBiomass.toFixed(2),
    averageBiomass: treesWithBiomass.length > 0
      ? (totalBiomass / treesWithBiomass.length).toFixed(2)
      : '0.00',
    treesWithBiomass: treesWithBiomass.length,
    speciesCounts,
  };
};

export const TenantTreeDashboardService = {
  async fetchDashboardData(
    options: TenantTreeDashboardFetchOptions = {},
  ): Promise<DashboardData> {
    void options;
    const records = await fetchRemoteTrees();

    return {
      locations: toLocations(records),
      meta: await buildMeta(records),
    };
  },
};
