'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { loadTypescript } = require('./load-typescript.cjs');

const VERSIONS_KEY = '@arbolec:sync_versions';
const TREE_CONTRACT_KEY = '@arbolec:sync_contract:trees';
const FK_CONTRACT_KEY = '@arbolec:sync_contract:fk_chain';
const contracts = loadTypescript('src/sync/LocalVersionStore.ts', {
  '@react-native-async-storage/async-storage': {},
}, ['TREE_CONTRACT_VERSION', 'FK_CHAIN_CONTRACT_VERSION']).__test;
const version = { version: '1', count: 4, updatedAt: '2026-10-27T10:00:00Z' };

function setup({ android = false } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE tb_arbol (id_a TEXT, tenantId INTEGER, habilitado INTEGER, deleted_at TEXT);
    INSERT INTO tb_arbol VALUES ('a',7,1,NULL),('b',7,1,NULL),('disabled',7,0,NULL),('deleted',7,1,'date'),('cross',8,1,NULL);
    CREATE TABLE tb_arbol_local (tenantId INTEGER, habilitado INTEGER, sincronizado INTEGER, syncStatus TEXT,
      fromCorrection INTEGER DEFAULT 0, adoptedForEdit INTEGER DEFAULT 0, correccionGuardadaAt TEXT, remoteTreeId TEXT);
    INSERT INTO tb_arbol_local (tenantId,habilitado,sincronizado,syncStatus) VALUES
      (7,1,0,'pending_full'),(7,1,0,'pending_update'),(7,1,0,'pending_photos'),(7,1,0,'pending_draft'),
      (7,1,1,'synced'),(7,0,0,'pending_full'),(8,1,0,'pending_full');
    INSERT INTO tb_arbol_local (tenantId,habilitado,sincronizado,syncStatus,fromCorrection) VALUES (7,1,0,'pending_full',1);
    INSERT INTO tb_arbol_local (tenantId,habilitado,sincronizado,syncStatus,adoptedForEdit) VALUES (7,1,0,'pending_full',1);
    INSERT INTO tb_arbol_local (tenantId,habilitado,sincronizado,syncStatus,remoteTreeId) VALUES (7,1,0,'pending_update','cross');
    CREATE TABLE tb_sitio (id_s INTEGER, habilitado INTEGER);
    CREATE TABLE tb_sitio_tenant (idSitio INTEGER, tenantId INTEGER, habilitado INTEGER);
    INSERT INTO tb_sitio VALUES (1,1),(2,1),(3,0);
    INSERT INTO tb_sitio_tenant VALUES (1,7,1),(1,7,1),(2,8,1),(3,7,1);
    CREATE TABLE tb_familia (habilitado INTEGER);
    CREATE TABLE tb_especie (habilitado INTEGER);
    CREATE TABLE tb_pseudonimo (habilitado INTEGER);
    CREATE TABLE tb_tipo_categoria (habilitado INTEGER);
    INSERT INTO tb_familia VALUES (1),(1),(0);
    INSERT INTO tb_especie VALUES (1),(0);
    INSERT INTO tb_pseudonimo VALUES (1),(1),(1);
    INSERT INTO tb_tipo_categoria VALUES (1),(1),(1),(0);
    PRAGMA query_only = ON;
  `);
  const calls = { storage: 0, metadata: [], queries: [], packs: [], statuses: 0 };
  const state = {
    meta: { tenantId: 7, preparedAt: '2026-10-27T10:00:00Z', mapPackVersion: 'known' },
    selected: { tenantId: 7, tenantSlug: 'loja', tenantName: 'Loja', mapVersion: 'map-v1' },
    values: new Map([
      [VERSIONS_KEY, JSON.stringify({ 'trees:tenant:7': version })],
      [TREE_CONTRACT_KEY, contracts.TREE_CONTRACT_VERSION],
      [FK_CONTRACT_KEY, contracts.FK_CHAIN_CONTRACT_VERSION],
    ]),
    status: { state: android ? 'complete' : 73, percentage: 100, completedResourceSize: 8192 },
  };
  const pack = {
    metadata: {},
    status: async () => { calls.statuses++; if (state.statusError) throw new Error('native unavailable'); return state.status; },
  };
  const mapbox = {
    StyleURL: { SatelliteStreet: 'mapbox://styles/mapbox/satellite-streets-v12' },
    OfflinePackDownloadState: android ? { Complete: 'complete', Active: 'active', Inactive: 'inactive', Unknown: 'unkown' } : { Complete: 73, Active: 12, Inactive: 0 }, // Número deliberadamente no usual: usar el enum real.
    offlineManager: { getPack: async name => { calls.packs.push(name); if (state.packError) throw new Error('native unavailable'); return state.pack; } },
  };
  const offline = loadTypescript('src/utils/offlineMapService.ts', {
    '@rnmapbox/maps': mapbox,
    '@config/mapbox': { isMapboxAvailable: true },
    '@utils/lojaGeoConfig': {},
    '@utils/tenantMapConfig': { getTenantOfflinePackName: slug => `tenant_${slug}_offline` },
  });
  pack.metadata = { tenantId: 7, version: offline.getOfflineMapPackVersion('map-v1'), styleURL: offline.OFFLINE_MAP_CONFIG.STYLE_URL };
  state.pack = pack;
  const api = loadTypescript('src/modules/drawer/data/settingsOverviewService.ts', {
    '@react-native-async-storage/async-storage': {
      multiGet: async keys => { calls.storage++; if (state.storageError) throw new Error('unavailable'); return keys.map(key => [key, state.values.get(key) ?? null]); },
    },
    '@rnmapbox/maps': mapbox,
    '@modules/database/config': { expoDb: { getFirstAsync: async (sql, ...params) => {
      calls.queries.push({ sql, params });
      if (state.queryError?.(sql)) throw new Error('unavailable');
      if (state.queryOverride) return state.queryOverride;
      return db.prepare(sql).get(...params);
    } } },
    '@utils/storage': { StorageService: {
      getTenantPreparationMeta: async id => { calls.metadata.push(id); if (state.metaError) throw new Error('unavailable'); return state.meta; },
      getSelectedTenant: async () => { if (state.selectedError) throw new Error('unavailable'); return state.selected; },
    } },
    '@utils/offlineMapService': offline,
    '@sync/inventoryScope': { getInventoryTenantIds: async (id) => [id] },
  });
  return { db, api, state, calls, pack, close: () => db.close() };
}

test('snapshot de solo lectura conserva el scope por tenant y no carga filas, fotos ni otros tenants', async () => {
  const s = setup();
  try {
    const result = await s.api.getSettingsOfflineOverview(7);
    assert.deepEqual(result.counts, { inventoryTrees: 2, localPending: 3, drafts: 1, pendingPhotos: 1,
      families: 2, species: 1, commonNames: 3, sites: 1, categoryTypes: 3 });
    assert.equal(result.tenantId, 7);
    assert.equal(result.localReady, true);
    assert.equal(result.localScope, 'tenant-device');
    assert.equal(result.catalogsScope, 'shared');
    assert.deepEqual(result.issues, []);
    assert.equal(result.map.available, true);
    assert.equal(result.map.status, 'ready');
    assert.equal(result.map.sizeBytes, 8192);
    assert.equal(result.map.percentage, 100);
    assert.deepEqual(s.calls.metadata, [7]);
    assert.deepEqual(s.calls.packs, ['tenant_loja_offline']);
    assert.ok(s.calls.queries.every(({ sql }) => /^SELECT COUNT\(/.test(sql)));
    assert.ok(s.calls.queries.every(({ params }) => params.length === 0 || params[0] === 7));
    assert.ok(Number.isFinite(Date.parse(result.checkedAt)));
  } finally { s.close(); }
});

test('errores parciales conservan métricas útiles y dejan en null lo desconocido, sin inventar cero', async () => {
  const s = setup();
  try {
    s.state.queryError = sql => sql.includes('FROM tb_familia') || sql.includes('FROM tb_arbol WHERE');
    s.state.packError = true;
    const result = await s.api.getSettingsOfflineOverview(7);
    assert.equal(result.counts.inventoryTrees, null);
    assert.equal(result.counts.families, null);
    assert.equal(result.counts.species, 1);
    assert.equal(result.counts.localPending, 3);
    assert.equal(result.map.available, null);
    assert.equal(result.map.status, 'unknown');
    assert.equal(result.issues.length, 3);
  } finally { s.close(); }
});

for (const [kind, mutate, expected] of [
  ['pack ausente', s => { s.state.pack = undefined; }, 'missing'],
  ['descarga incompleta', s => { s.state.status = { state: 12, percentage: 45, completedResourceSize: 1024 }; }, 'incomplete'],
  ['versión antigua', s => { s.pack.metadata.version = 'old'; }, 'outdated'],
  ['otro estilo', s => { s.pack.metadata.styleURL = 'other'; }, 'outdated'],
]) {
  test(`mapa ${kind}: no afirma estar disponible`, async () => {
    const s = setup();
    try {
      mutate(s);
      const result = await s.api.getSettingsOfflineOverview(7);
      assert.equal(result.map.available, false);
      assert.equal(result.map.status, expected);
      if (expected === 'incomplete') assert.equal(result.map.percentage, 45);
    } finally { s.close(); }
  });
}

test('mapa de otro tenant, identidad ausente o fallo de status dejan disponibilidad desconocida', async () => {
  const s = setup();
  try {
    s.pack.metadata.tenantId = 8;
    assert.equal((await s.api.getSettingsOfflineOverview(7)).map.available, null);
    delete s.pack.metadata.tenantId;
    assert.equal((await s.api.getSettingsOfflineOverview(7)).map.available, null);
    s.pack.metadata.tenantId = 7;
    s.state.statusError = true;
    assert.equal((await s.api.getSettingsOfflineOverview(7)).map.available, null);
  } finally { s.close(); }
});

test('el snapshot no usa datos/versiones globales o de otro tenant para declarar listo el solicitado', async () => {
  const s = setup();
  try {
    s.state.values.set(VERSIONS_KEY, JSON.stringify({ trees: version, 'trees:tenant:8': version }));
    assert.equal((await s.api.getSettingsOfflineOverview(7)).localReady, false);
    s.state.values.set(VERSIONS_KEY, JSON.stringify({ 'trees:tenant:7': version }));
    s.state.selected = { tenantId: 8, tenantSlug: 'otra' };
    s.state.meta = { tenantId: 8, preparedAt: '2026-10-27T10:00:00Z' };
    const result = await s.api.getSettingsOfflineOverview(7);
    assert.equal(result.localReady, null);
    assert.equal(result.preparation, null);
    assert.equal(result.map.available, null);
    assert.equal(result.counts.inventoryTrees, 2);
    assert.equal(s.calls.packs.length, 1); // Solo la consulta inicial con contexto del tenant 7.
  } finally { s.close(); }
});

test('metadatos ausentes o contratos antiguos significan no preparado; fallos de lectura, desconocido', async () => {
  const s = setup();
  try {
    s.state.meta = null;
    assert.equal((await s.api.getSettingsOfflineOverview(7)).localReady, false);
    s.state.meta = { tenantId: 7, preparedAt: '2026-10-27T10:00:00Z' };
    s.state.values.set(TREE_CONTRACT_KEY, 'old');
    assert.equal((await s.api.getSettingsOfflineOverview(7)).localReady, false);
    s.state.values.set(TREE_CONTRACT_KEY, contracts.TREE_CONTRACT_VERSION);
    s.state.values.set(FK_CONTRACT_KEY, 'old');
    assert.equal((await s.api.getSettingsOfflineOverview(7)).localReady, false);
    s.state.storageError = true;
    assert.equal((await s.api.getSettingsOfflineOverview(7)).localReady, null);
    s.state.storageError = false;
    s.state.values.set(VERSIONS_KEY, '{broken');
    assert.equal((await s.api.getSettingsOfflineOverview(7)).localReady, null);
  } finally { s.close(); }
});

test('reutiliza una lectura simultánea del mismo tenant y luego vuelve a consultar, sin caché permanente', async () => {
  const s = setup();
  try {
    const first = s.api.getSettingsOfflineOverview(7);
    const second = s.api.getSettingsOfflineOverview(7);
    assert.equal(first, second);
    const [a, b] = await Promise.all([first, second]);
    assert.equal(a, b);
    assert.equal(s.calls.storage, 1);
    s.state.status = { state: 12, percentage: 10, completedResourceSize: 10 };
    const latest = await s.api.getSettingsOfflineOverview(7);
    assert.equal(s.calls.storage, 2);
    assert.equal(latest.map.available, false);
  } finally { s.close(); }
});

test('lecturas concurrentes de tenants distintos mantienen el scope y no comparten la promesa', async () => {
  const s = setup();
  try {
    const a = s.api.getSettingsOfflineOverview(7);
    const b = s.api.getSettingsOfflineOverview(8);
    assert.notEqual(a, b);
    const [seven, eight] = await Promise.all([a, b]);
    assert.equal(seven.counts.inventoryTrees, 2);
    assert.equal(eight.counts.inventoryTrees, 1);
    assert.equal(eight.counts.localPending, 1);
    assert.equal(eight.tenantId, 8);
    assert.equal(eight.map.available, null);
  } finally { s.close(); }
});

test('un resultado SQLite inválido permanece desconocido y no se convierte por coerción', async () => {
  const s = setup();
  try {
    s.state.queryOverride = { total: '0' };
    const result = await s.api.getSettingsOfflineOverview(7);
    assert.ok(Object.values(result.counts).every(value => value === null));
    assert.equal(result.issues.length, 9);
  } finally { s.close(); }
});

test('metadatos/progreso inválidos no generan una fecha de preparación o tamaño ficticios', async () => {
  const s = setup();
  try {
    s.state.meta.preparedAt = 42;
    s.state.status = { state: 73, percentage: Infinity, completedResourceSize: 1.5 };
    const result = await s.api.getSettingsOfflineOverview(7);
    assert.equal(result.preparation, null);
    assert.equal(result.localReady, null);
    assert.equal(result.map.available, true);
    assert.equal(result.map.percentage, null);
    assert.equal(result.map.sizeBytes, null);
    assert.equal(result.issues.length, 1);
  } finally { s.close(); }
});

test('rechaza tenant inválido antes de leer almacenamiento o SQLite', async () => {
  const s = setup();
  try {
    for (const id of [0, -1, NaN, Infinity, 7.5, '7']) await assert.rejects(s.api.getSettingsOfflineOverview(id), RangeError);
    assert.equal(s.calls.storage, 0);
    assert.deepEqual(s.calls.queries, []);
    assert.deepEqual(s.calls.metadata, []);
  } finally { s.close(); }
});

for (const complete of [true, false]) {
  test(`resumen Android interpreta estado textual ${complete ? 'complete' : 'active'}`, async () => {
    const s = setup({ android: true });
    try {
      if (!complete) s.state.status.state = 'active';
      const result = await s.api.getSettingsOfflineOverview(7);
      assert.equal(result.map.available, complete);
      assert.equal(result.map.status, complete ? 'ready' : 'incomplete');
      assert.deepEqual(result.issues, []);
    } finally { s.close(); }
  });
}
