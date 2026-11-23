'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');
const VERSIONS = '@arbolec:sync_versions';
const TREES = '@arbolec:sync_contract:trees';
const FK = '@arbolec:sync_contract:fk_chain';
const version = { version: '1', updatedAt: '2026-10-18', count: 10 };

function setup(versions = {}, contracts = {}) {
  const data = new Map([[VERSIONS, JSON.stringify(versions)], [TREES, 'tenant_locations_v16'], [FK, 'v2']]);
  Object.entries(contracts).forEach(([key, value]) => data.set(key, value));
  const calls = [];
  const storage = {
    multiGet: async keys => { calls.push(['multiGet', keys]); return keys.map(key => [key, data.get(key) ?? null]); },
    multiSet: async entries => { calls.push(['multiSet', entries]); entries.forEach(([key, value]) => data.set(key, value)); },
    setItem: async (key, value) => { calls.push(['setItem', key]); data.set(key, value); },
    getItem: async key => data.get(key) ?? null,
    removeItem: async key => { data.delete(key); },
  };
  const { LocalVersionStore: store } = loadTypescript('src/sync/LocalVersionStore.ts', {
    '@react-native-async-storage/async-storage': storage,
  });
  return { store, data, storage, calls };
}

test('lee versiones y ambos contratos en una llamada, sin escrituras cuando están vigentes', async () => {
  const versions = { species: version, 'trees:tenant:7': version, 'trees:tenant:8': version };
  const s = setup(versions);
  assert.deepEqual(await s.store.getAll(), versions);
  assert.deepEqual(s.calls, [['multiGet', [VERSIONS, TREES, FK]]]);
});

test('v12 fuerza recuperar fotos una vez sin eliminar versiones de otros catálogos', async () => {
  const s = setup({ 'trees:tenant:7': version, species: version }, { [TREES]: 'tenant_locations_v15' });
  assert.deepEqual(await s.store.getAll(), { species: version });
  assert.equal(s.data.get(TREES), 'tenant_locations_v16');
  await s.store.getAll();
  assert.equal(s.calls.filter(call => call[0] === 'multiSet').length, 1);
});

for (const [name, contracts, expectedKeys] of [
  ['árboles', { [TREES]: 'old' }, ['species', 'species:tenant:7', 'categories', 'trees_extra']],
  ['cadena FK', { [FK]: 'old' }, ['categories', 'trees_extra']],
  ['ambos contratos', { [TREES]: null, [FK]: null }, ['categories', 'trees_extra']],
]) {
  test(`migración de ${name}: invalida recursos exactos y por tenant antes de actualizar contratos`, async () => {
    const versions = Object.fromEntries([
      'families', 'sites', 'site_tenants', 'site_sections', 'trees', 'trees:tenant:7', 'trees:tenant:8',
      'species', 'species:tenant:7', 'categories', 'trees_extra',
    ].map(key => [key, version]));
    const s = setup(versions, contracts);
    const result = await s.store.getAll();
    const expected = Object.fromEntries(expectedKeys.map(key => [key, version]));
    // El contrato de árboles no invalida el resto de la cadena FK.
    if (name === 'árboles') for (const key of ['families', 'sites', 'site_tenants', 'site_sections']) expected[key] = version;
    assert.deepEqual(result, expected);
    assert.deepEqual(JSON.parse(s.data.get(VERSIONS)), expected);
    assert.equal(s.data.get(TREES), 'tenant_locations_v16');
    assert.equal(s.data.get(FK), 'v2');
    assert.deepEqual(s.calls.map(call => call[0]), ['multiGet', 'setItem', 'multiSet']);
    await s.store.getAll();
    assert.equal(s.calls.filter(call => call[0] === 'multiSet').length, 1);
  });
}

test('invalidar un recurso elimina sus versiones por tenant y conserva los demás recursos', async () => {
  const s = setup({ trees: version, 'trees:tenant:7': version, species: version });
  await s.store.invalidate('trees');
  assert.deepEqual(await s.store.getAll(), { species: version });
  await s.store.invalidateResources(['species']);
  assert.deepEqual(await s.store.getAll(), {});
  await s.store.setAll({ categories: version });
  assert.deepEqual(await s.store.get('categories'), version);
  assert.equal(await s.store.get('trees'), null);
  await s.store.clear();
  assert.deepEqual(await s.store.getAll(), {});
});

test('un fallo al guardar la invalidación nunca marca los contratos como migrados', async () => {
  const versions = { trees: version, species: version };
  const s = setup(versions, { [TREES]: 'old', [FK]: 'old' });
  const original = s.storage.setItem;
  s.storage.setItem = async () => { throw new Error('disk full'); };
  assert.deepEqual(await s.store.getAll(), {});
  assert.equal(s.data.get(TREES), 'old');
  assert.equal(s.data.get(FK), 'old');
  assert.deepEqual(JSON.parse(s.data.get(VERSIONS)), versions);
  assert.equal(s.calls.some(call => call[0] === 'multiSet'), false);
  s.storage.setItem = original;
  assert.deepEqual(await s.store.getAll(), {});
  assert.equal(s.data.get(TREES), 'tenant_locations_v16');
  assert.equal(s.data.get(FK), 'v2');
});

test('datos corruptos o almacenamiento fallido conservan el fallback sin bloquear futuras lecturas', async () => {
  const s = setup();
  s.data.set(VERSIONS, '{invalid');
  assert.deepEqual(await s.store.getAll(), {});
  s.data.set(VERSIONS, JSON.stringify({ trees: version }));
  s.data.set(TREES, 'old');
  const original = s.storage.multiSet;
  s.storage.multiSet = async () => { throw new Error('disk full'); };
  assert.deepEqual(await s.store.getAll(), {});
  s.storage.multiSet = original;
  assert.deepEqual(await s.store.getAll(), {});
  s.storage.multiGet = async () => { throw new Error('unavailable'); };
  assert.deepEqual(await s.store.getAll(), {});
});

test('un backend sin inconveniences programa UNA descarga completa por contrato, no una por arranque', async () => {
  const LEGACY = '@arbolec:sync_contract:trees_legacy';
  const s = setup({ 'trees:tenant:7': version, species: version });
  assert.equal(await s.store.requestTreeContractRepull(), true);
  assert.equal(s.data.get(TREES), 'tenant_locations_v16:pendiente');
  assert.equal(s.data.get(LEGACY), 'tenant_locations_v16');
  // La próxima lectura invalida los árboles (descarga completa) y vuelve a fijar el contrato.
  assert.deepEqual(await s.store.getAll(), { species: version });
  assert.equal(s.data.get(TREES), 'tenant_locations_v16');
  // Siguiente arranque contra el mismo backend antiguo: ya no se repite.
  s.data.set(VERSIONS, JSON.stringify({ 'trees:tenant:7': version, species: version }));
  assert.equal(await s.store.requestTreeContractRepull(), false);
  assert.equal(s.data.get(TREES), 'tenant_locations_v16');
  assert.deepEqual(await s.store.getAll(), { 'trees:tenant:7': version, species: version });
  // El backend se actualiza: una descarga completa más para rellenar el espejo, y la marca desaparece.
  assert.equal(await s.store.completeTreeContractRepull(), true);
  assert.equal(s.data.has(LEGACY), false);
  assert.deepEqual(await s.store.getAll(), { species: version });
  assert.equal(await s.store.completeTreeContractRepull(), false, 'sin marca no hay nada que completar');
});
