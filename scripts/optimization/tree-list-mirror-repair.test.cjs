'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const drizzleOrm = require('drizzle-orm');
const { drizzle } = require('drizzle-orm/sqlite-proxy');
const { loadTypescript } = require('./load-typescript.cjs');

/**
 * Reparación del espejo sin inconvenientes (instalaciones que bajaron árboles antes del contrato v14):
 * una sola descarga completa de árboles por tenant y ejecución, solo con red, y solo cuando hace falta.
 */
function setup({ trees = 3, inconveniences = 0, online = true, syncError = null } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE tb_arbol (id_a TEXT, tenantId INTEGER, habilitado INTEGER);
    CREATE TABLE tb_inconveniente (id_i INTEGER PRIMARY KEY, idArbol TEXT, idTipoCategoria INTEGER);
  `);
  for (let i = 0; i < trees; i += 1) db.prepare('INSERT INTO tb_arbol VALUES (?, 7, 1)').run(`t${i}`);
  for (let i = 0; i < inconveniences; i += 1) db.prepare('INSERT INTO tb_inconveniente (idArbol, idTipoCategoria) VALUES (?, 60)').run('t0');
  const orm = drizzle(async (query, params, method) => {
    const stmt = db.prepare(query);
    stmt.setReturnArrays(true);
    if (method === 'run') { stmt.run(...params); return { rows: [] }; }
    const rows = stmt.all(...params);
    return { rows: method === 'get' ? rows[0] : rows };
  });
  const calls = { invalidate: [], sync: [] };
  const mod = loadTypescript('src/modules/drawer/presentation/screens/TreeList/data/inconvenienceMirrorRepair.ts', {
    '../../../../../database/config': { getDb: () => orm },
    'drizzle-orm': drizzleOrm,
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => 7 } },
    '@utils/networkService': { hasInternetConnection: async () => online },
    '@sync/LocalVersionStore': { LocalVersionStore: { invalidate: async (r) => { calls.invalidate.push(r); } } },
    '@sync/SyncCoordinator': { SyncCoordinator: { sync: async (scope) => {
      calls.sync.push(scope);
      // La descarga completa deja inconvenientes en el espejo.
      if (!syncError) db.prepare('INSERT INTO tb_inconveniente (idArbol, idTipoCategoria) VALUES (?, 60)').run('t0');
      return [{ resource: 'trees', synced: syncError ? 0 : trees, skipped: false, error: syncError ?? undefined }];
    } } },
  });
  return { db, calls, ...mod };
}

test('espejo con árboles y sin inconvenientes: invalida trees, sincroniza y queda reparado', async () => {
  const s = setup();
  try {
    assert.deepEqual(await s.getInconvenienceMirrorHealth(), { tenantId: 7, hasTrees: true, hasInconveniences: false });
    assert.equal(await s.ensureTreeMirrorUpToDate(), true);
    assert.deepEqual(s.calls.invalidate, ['trees']);
    assert.deepEqual(s.calls.sync, [['trees']]);
    assert.equal((await s.getInconvenienceMirrorHealth()).hasInconveniences, true);
    // Dentro de la ventana de 5 min no vuelve a consultar al servidor.
    assert.equal(await s.ensureTreeMirrorUpToDate(), false);
    assert.equal(s.calls.sync.length, 1);
  } finally { s.db.close(); }
});

test('espejo sano: sincroniza trees sin invalidar (el coordinador omite si la versión y el contrato no cambiaron)', async () => {
  const healthy = setup({ inconveniences: 2 });
  try {
    assert.equal(await healthy.ensureTreeMirrorUpToDate(), true);
    assert.deepEqual(healthy.calls.invalidate, []);
    assert.deepEqual(healthy.calls.sync, [['trees']]);
    assert.equal(await healthy.ensureTreeMirrorUpToDate({ force: true }), true, 'force salta la ventana de 5 min');
    assert.equal(healthy.calls.sync.length, 2);
  } finally { healthy.db.close(); }
  const offline = setup({ online: false });
  try {
    assert.equal(await offline.ensureTreeMirrorUpToDate(), false);
    assert.equal(offline.calls.sync.length, 0);
    assert.equal(offline.calls.invalidate.length, 0, 'sin red no se invalida: la próxima sync sería incremental igual');
  } finally { offline.db.close(); }
});

test('un fallo del sync se reporta como no actualizado', async () => {
  const s = setup({ syncError: 'HTTP 500' });
  try {
    assert.equal(await s.ensureTreeMirrorUpToDate(), false);
    assert.equal(s.calls.sync.length, 1);
  } finally { s.db.close(); }
});
