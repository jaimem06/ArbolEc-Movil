'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const TENANT = { tenantId: 1, tenantSlug: 'loja', tenantName: 'Loja', cantonName: null, isPrimary: true };
const BOUNDARY = { type: 'Polygon', coordinates: [] };

function setup({ localBoundary = BOUNDARY, downloadedBoundary = null, metaRefresh = async () => 18, catalogsUsable = true } = {}) {
  const calls = { ensuredBoundary: [], metaRefreshes: 0, prepared: 0, stages: [] };
  const mapConfig = () => ({
    center: [-79, -4], bounds: [[-80, -5], [-78, -3]], boundaryGeoJson: localBoundary, mapVersion: 'v1',
  });
  const { TenantPreparationService } = loadTypescript('src/modules/auth/data/tenantPreparationService.ts', {
    './authService': { activateTenant: async () => ({}), fetchMyTenants: async () => [], getTenantIdFromToken: async () => TENANT.tenantId },
    './tenantLocalRepository': { TenantLocalRepository: {}, mapLocalSelectorOptionToTenant: (tenant) => tenant },
    '@utils/storage': { StorageService: {
      saveSelectedTenant: async () => {},
      saveTenantPreparationMeta: async () => { calls.prepared += 1; },
    } },
    '@utils/networkService': { hasInternetConnection: async () => true },
    '@utils/offlineMapService': {
      getOfflineMapPackVersion: (version) => version,
      OFFLINE_MAP_UNAVAILABLE_LABEL: 'sin mapa',
      OfflineMapService: { prepareTenantOffline: async () => ({ packName: 'p', reused: false }) },
    },
    '@utils/mapService': { preloadTenantLocationsForOffline: async () => 12 },
    '@utils/tenantMapConfig': {
      ensureTenantBoundaryCached: async (tenantId) => { calls.ensuredBoundary.push(tenantId); },
      getCurrentTenantMapConfig: async () => mapConfig(),
      syncTenantBoundaryFromApi: async () => downloadedBoundary,
    },
    '@sync/SyncCoordinator': {},
    '@sync/services/MetaFeatureCatalogService': {
      refreshMetaFeatures: async () => { calls.metaRefreshes += 1; return metaRefresh(); },
    },
    '@sync/services/publicCatalogBootstrap': { hasUsablePublicCatalogs: async () => catalogsUsable },
  });
  const prepare = () => TenantPreparationService.runPreparation(TENANT, {
    onProgress: ({ stage }) => calls.stages.push(stage),
  });
  return { prepare, calls };
}

test('con límite y metas la preparación termina y renueva el límite si hace falta', async () => {
  const { prepare, calls } = setup();
  const result = await prepare();
  assert.equal(result.locationsCount, 12);
  assert.deepEqual(calls.ensuredBoundary, [TENANT.tenantId]);
  assert.equal(calls.metaRefreshes, 1);
  assert.equal(calls.prepared, 1);
  assert.equal(calls.stages.at(-1), 'done');
});

test('sin límite no marca el tenant como listo para campo', async () => {
  const { prepare, calls } = setup({ localBoundary: null, downloadedBoundary: null });
  await assert.rejects(prepare(), /límite del tenant/);
  assert.equal(calls.prepared, 0);
  assert.ok(calls.stages.includes('error'));
  assert.ok(!calls.stages.includes('done'));
});

test('sin límite local pero con descarga correcta, sigue', async () => {
  const { prepare, calls } = setup({ localBoundary: null, downloadedBoundary: BOUNDARY });
  await prepare();
  assert.equal(calls.prepared, 1);
});

test('si fallan las metas y la tabla está vacía, la preparación falla', async () => {
  const { prepare, calls } = setup({
    metaRefresh: async () => { throw new Error('HTTP 503'); },
    catalogsUsable: false,
  });
  await assert.rejects(prepare(), /HTTP 503/);
  assert.equal(calls.prepared, 0);
});

test('si fallan las metas pero hay catálogo local, continúa', async () => {
  const { prepare, calls } = setup({ metaRefresh: async () => { throw new Error('HTTP 503'); } });
  await prepare();
  assert.equal(calls.prepared, 1);
});
