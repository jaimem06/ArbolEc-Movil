const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

function setup({ complete = true, downloadFails = false, statusFails = false, android = false, creationThrows = false, invalidState = false, mapboxAvailable = true } = {}) {
  const calls = [];
  let packs = [];
  const native = { StyleURL: { SatelliteStreet: 'mapbox://styles/mapbox/satellite-streets-v12' }, OfflinePackDownloadState: android ? { Complete: 'complete', Active: 'active', Inactive: 'inactive', Unknown: 'unkown' } : { Complete: 73, Active: 9, Inactive: 0 }, offlineManager: {
    getPacks: async () => packs,
    deletePack: async name => { calls.push(`delete:${name}`); packs = packs.filter(p => p.metadata.name !== name); },
    createPack: async (options, progress, error) => {
      calls.push('download');
      if (creationThrows) throw new Error('Fallo nativo al crear el paquete');
      if (downloadFails) { error(null, new Error('Sin red')); return; }
      packs.push({ metadata: options.metadata });
      progress(null, { state: native.OfflinePackDownloadState.Complete, percentage: 100 });
    },
  } };
  const mod = loadTypescript('src/utils/offlineMapService.ts', {
    '@rnmapbox/maps': native,
    '@config/mapbox': { isMapboxAvailable: mapboxAvailable },
    '@utils/lojaGeoConfig': { getGeoJsonBounds: () => [[1, 1], [0, 0]] },
    '@utils/tenantMapConfig': { getTenantOfflinePackName: slug => `tenant_${slug}_offline` },
  });
  const version = mod.getOfflineMapPackVersion('v1');
  packs = [{ metadata: { name: 'tenant_uno_offline', tenantId: 1, version, styleURL: native.StyleURL.SatelliteStreet }, status: async () => {
    if (statusFails) throw new Error('Estado no disponible');
    return { state: invalidState ? 'invalid-value' : complete ? native.OfflinePackDownloadState.Complete : native.OfflinePackDownloadState.Active };
  } }, { metadata: { name: 'tenant_anterior_offline' } }];
  return { calls, run: () => mod.OfflineMapService.prepareTenantOffline({ tenantId: 1, slug: 'uno', center: [0, 0], bounds: [[0, 0], [1, 1]], version: 'v1' }) };
}

test('mapa completo y compatible se reutiliza sin otra descarga', async () => {
  const s = setup();
  assert.equal((await s.run()).reused, true);
  assert.deepEqual(s.calls, ['delete:tenant_anterior_offline']);
});
test('mapa parcial se vuelve a descargar y se limpia el anterior solo al completar', async () => {
  const s = setup({ complete: false });
  assert.equal((await s.run()).reused, false);
  assert.deepEqual(s.calls, ['delete:tenant_uno_offline', 'download', 'delete:tenant_anterior_offline']);
});
test('descarga fallida conserva el mapa del tenant anterior', async () => {
  const s = setup({ complete: false, downloadFails: true });
  await assert.rejects(s.run(), /Sin red/);
  assert.deepEqual(s.calls, ['delete:tenant_uno_offline', 'download']);
});
test('estado nativo desconocido no borra un paquete potencialmente válido', async () => {
  const s = setup({ statusFails: true });
  await assert.rejects(s.run(), /Estado no disponible/);
  assert.deepEqual(s.calls, []);
});

for (const complete of [true, false]) {
  test(`Android entrega estados de texto: ${complete ? 'reutiliza completo' : 'recupera incompleto'}`, async () => {
    const s = setup({ android: true, complete });
    assert.equal((await s.run()).reused, complete);
    assert.equal(s.calls.includes('download'), !complete);
  });
}
test('estado ajeno al enum se informa sin eliminar el mapa', async () => {
  const s = setup({ android: true, invalidState: true });
  await assert.rejects(s.run(), /comprobar el estado/);
  assert.deepEqual(s.calls, []);
});
test('rechazo de createPack llega al caller y conserva otros mapas', async () => {
  const s = setup({ android: true, complete: false, creationThrows: true });
  await assert.rejects(s.run(), /Fallo nativo/);
  assert.deepEqual(s.calls, ['delete:tenant_uno_offline', 'download']);
});
test('sin token público de Mapbox omite el mapa sin fallar y no borra ni descarga nada', async () => {
  const s = setup({ complete: false, mapboxAvailable: false });
  const result = await s.run();
  assert.equal(result.skipped, true);
  assert.equal(result.reused, false);
  assert.deepEqual(s.calls, []);
});
test('sin token público un mapa completo ya descargado se sigue reutilizando', async () => {
  const s = setup({ mapboxAvailable: false });
  assert.equal((await s.run()).reused, true);
  assert.equal(s.calls.includes('download'), false);
});
