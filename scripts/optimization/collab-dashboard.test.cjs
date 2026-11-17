'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

function collab() {
  return loadTypescript('src/modules/collab/CollabManager.ts', {
    'react-native-tcp-socket': {},
    'react-native': { AppState: { addEventListener: () => ({ remove() {} }) } },
  }).default;
}

for (const role of ['master', 'worker']) {
  test(`P2P ${role}: una serialización y el mismo mensaje completo para todos los destinatarios`, () => {
    const manager = collab();
    manager.role = role;
    const frames = [];
    const socket = { write: data => frames.push(data) };
    if (role === 'master') for (const id of ['a', 'b', 'c']) manager.clients.set(id, socket);
    else manager.client = socket;
    const payload = { type: 'STATE_UPDATE', senderId: 'peer-1', data: { photo: 'a'.repeat(100000), dap: 25 } };
    let serializations = 0;
    manager.sendMessage({ ...payload, toJSON() { serializations++; return payload; } });
    assert.equal(serializations, 1);
    assert.equal(frames.length, role === 'master' ? 3 : 1);
    assert.ok(frames.every(frame => frame === JSON.stringify(payload) + '###EOM###'));
  });
}

test('P2P: relay de actualizaciones conserva el remitente excluido', () => {
  const manager = collab();
  manager.role = 'master';
  const frames = { a: [], b: [] };
  for (const id of Object.keys(frames)) manager.clients.set(id, { write: data => frames[id].push(data) });
  const message = { type: 'OBS_SYNC', data: { observation: 'Test' } };
  manager.handleIncomingMessage(message, 'a');
  assert.deepEqual(frames.a, []);
  assert.deepEqual(frames.b, [JSON.stringify(message) + '###EOM###']);
});

const { __test: { buildDashboardMeta } } = loadTypescript('src/utils/mapService.ts', {
  '../config/apiConfig': {},
  '../modules/database/config': {},
  '../db/schema': {},
  '../db/schema/local_drafts': {},
  'drizzle-orm': {},
  '@react-native-community/netinfo': {},
  './storage': {},
  '@sync/SyncCoordinator': {},
  '@modules/map/data/publicTreeLocationService': {},
  '@modules/map/data/tenantTreeDashboardService': {},
  '@sync/LocalVersionStore': {},
  '@sync/inventoryScope': {},
  '@modules/drawer/presentation/screens/RegisterTree/data/serverTreeService': {},
  '@services/sessionGuard': { handleAccountDisabledResponse: () => false },
  './carbonEstimate': loadTypescript('src/utils/carbonEstimate.ts', {}),
}, ['buildDashboardMeta']);

function meta(rows) {
  const { generatedAt, ...result } = buildDashboardMeta(rows);
  assert.ok(Number.isFinite(Date.parse(generatedAt)));
  return result;
}
const base = { lat: -3.99, lng: -79.2, speciesName: 'Especie A', vivo: true, arbolVerificado: 1, biomasaValida: 1, biomasaCalculada: '10.125' };

test('dashboard: conserva totales, especies, booleanos estrictos y redondeo de biomasa', () => {
  assert.deepEqual(meta([
    base,
    { ...base, vivo: 0, arbolVerificado: false, speciesName: null, biomasaCalculada: '5.125' },
    { ...base, vivo: '1', arbolVerificado: 'true', biomasaValida: '1', biomasaCalculada: '100' },
    { ...base, lat: 90, lng: -180, speciesName: '', biomasaCalculada: '-5' },
    ...[null, NaN, Infinity, 91, -91].map(lat => ({ ...base, lat })),
    ...[null, NaN, Infinity, 181, -181].map(lng => ({ ...base, lng })),
  ]), {
    totalTrees: 4, totalSpecies: 2, aliveTrees: 2, deadTrees: 2, verifiedTrees: 2, unverifiedTrees: 2,
    totalBiomass: '15.25', averageBiomass: '7.63', treesWithBiomass: 2,
    speciesCounts: { 'Especie A': 2, 'Sin especie': 2 },
  });
});

test('dashboard: inventario vacío conserva ceros y biomasa sin división por cero', () => {
  assert.deepEqual(meta([]), {
    totalTrees: 0, totalSpecies: 0, aliveTrees: 0, deadTrees: 0, verifiedTrees: 0, unverifiedTrees: 0,
    totalBiomass: '0.00', averageBiomass: '0.00', treesWithBiomass: 0, speciesCounts: {},
  });
});

test('dashboard: 10.000 registros conservan conteos sin modificar las filas de entrada', () => {
  const rows = Array.from({ length: 10000 }, (_, i) => Object.freeze({
    ...base, speciesName: `Especie ${i % 100}`, vivo: i % 2 === 0,
    arbolVerificado: i % 4 === 0, biomasaCalculada: '2.5',
  }));
  const result = meta(Object.freeze(rows));
  assert.equal(result.totalTrees, 10000);
  assert.equal(result.totalSpecies, 100);
  assert.equal(result.aliveTrees, 5000);
  assert.equal(result.verifiedTrees, 2500);
  assert.equal(result.treesWithBiomass, 10000);
  assert.equal(result.totalBiomass, '25000.00');
  assert.equal(result.averageBiomass, '2.50');
  assert.ok(Object.values(result.speciesCounts).every(count => count === 100));
});
