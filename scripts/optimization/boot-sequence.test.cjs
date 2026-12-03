'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { loadTypescript } = require('./load-typescript.cjs');
const { adaptToExpoSqlite, loadRuntimeMigration } = require('./schema-harness.cjs');

const { runSchemaSyncMigrations } = loadRuntimeMigration();

function createBootSequence(database, { versions = {}, selectedTenantId = null } = {}) {
  const state = { versions: { ...versions }, cleared: 0, warnings: [] };
  const adapter = { ...adaptToExpoSqlite(database), closeSync() {} };
  const LocalVersionStore = {
    peekAll: async () => ({ ...state.versions }),
    removeKeys: async (keys) => { for (const key of keys) delete state.versions[key]; },
    clear: async () => { state.versions = {}; state.cleared += 1; },
  };
  const guard = loadTypescript('src/db/dataMigrations/legacySchemaGuard.ts', {
    '@sync/LocalVersionStore': { LocalVersionStore },
  });
  const { purgeBundledData } = loadTypescript('src/db/dataMigrations/purgeBundledData.ts', {
    'expo-file-system/legacy': { cacheDirectory: 'file:///cache/', deleteAsync: async () => {} },
    '@sync/LocalVersionStore': { LocalVersionStore },
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => selectedTenantId } },
  });
  const databaseConfig = loadTypescript('src/modules/database/config.ts', {
    'expo-sqlite': { openDatabaseSync: () => adapter },
    'drizzle-orm/expo-sqlite': { drizzle: () => ({}) },
    '../../db/schema': {},
    '../../db/dataMigrations/legacySchemaGuard': guard,
  });
  // El mismo orden que App.tsx.
  const boot = async () => {
    await databaseConfig.initializeDatabase();
    runSchemaSyncMigrations(adapter);
    await purgeBundledData(adapter);
  };
  return { boot, state };
}

const tableNames = (database) => database
  .prepare(`SELECT name FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY name`)
  .all().map(({ name }) => name);
const count = (database, tableName) => database.prepare(`SELECT COUNT(*) AS total FROM ${tableName}`).get().total;

test('primer arranque sobre un archivo vacío: esquema completo, sin datos y con la marca', async () => {
  const database = new DatabaseSync(':memory:');
  const { boot } = createBootSequence(database);
  await boot();
  const tables = tableNames(database);
  for (const name of ['tb_arbol', 'tb_tenant', 'tb_user_tenant_local', 'tb_arbol_local', 'tb_meta_caracteristica', '_data_migration']) {
    assert.ok(tables.includes(name), `falta ${name}`);
  }
  assert.ok(!tables.includes('tb_usuario'));
  for (const name of ['tb_arbol', 'tb_familia', 'tb_especie', 'tb_tenant', 'tb_meta_caracteristica', 'tb_parroquia']) {
    assert.equal(count(database, name), 0, `${name} debe nacer vacía`);
  }
  assert.equal(count(database, '_data_migration'), 1);
});

test('el índice de tenant y habilitado existe tras el primer arranque', async () => {
  const database = new DatabaseSync(':memory:');
  await createBootSequence(database).boot();
  const indexes = database.prepare(`SELECT name FROM sqlite_master WHERE type = 'index'`).all().map(({ name }) => name);
  for (const name of ['idx_arbol_tenant_habilitado', 'idx_arbol_tenant_estado', 'idx_caracteristica_arbol_meta_habilitado', 'uk_user_tenant_local_user_tenant']) {
    assert.ok(indexes.includes(name), `falta ${name}`);
  }
});

test('reiniciar no cambia nada', async () => {
  const database = new DatabaseSync(':memory:');
  const { boot } = createBootSequence(database);
  await boot();
  const snapshot = () => JSON.stringify(database.prepare('SELECT name, sql FROM sqlite_master ORDER BY name').all());
  const before = snapshot();
  await boot();
  assert.equal(snapshot(), before);
});

test('un APK anterior a idSitioSeccion reconstruye el espejo sin tocar el trabajo local', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(`
    CREATE TABLE tb_arbol (idInterno INTEGER PRIMARY KEY, id_a TEXT, idSitio INTEGER);
    INSERT INTO tb_arbol VALUES (1, 'viejo', 3);
    CREATE TABLE tb_familia (id_f INTEGER PRIMARY KEY, nombre TEXT);
    INSERT INTO tb_familia VALUES (1, 'Antigua');
    CREATE TABLE tb_rol (id_r TEXT PRIMARY KEY);
    CREATE TABLE tb_usuario (id_u TEXT PRIMARY KEY, email TEXT, idRol TEXT REFERENCES tb_rol (id_r));
    INSERT INTO tb_rol VALUES ('r1');
    INSERT INTO tb_usuario VALUES ('u1', 'sintetico@purga.test', 'r1');
    CREATE TABLE tb_sitio_local (id_s INTEGER PRIMARY KEY AUTOINCREMENT, idArbol TEXT NOT NULL, nombre TEXT NOT NULL, acronimoSitio TEXT NOT NULL);
    INSERT INTO tb_sitio_local (idArbol, nombre, acronimoSitio) VALUES ('borrador', 'Sitio', 'S');
    CREATE TABLE tb_arbol_local (idInterno INTEGER PRIMARY KEY AUTOINCREMENT, id_a TEXT NOT NULL, codigo TEXT NOT NULL,
      colectorRegistro TEXT NOT NULL, idEspecie INTEGER NOT NULL, idSitio INTEGER NOT NULL);
    INSERT INTO tb_arbol_local (id_a, codigo, colectorRegistro, idEspecie, idSitio) VALUES ('borrador', 'C1', 'x', 1, 1);`);
  const { boot, state } = createBootSequence(database, { versions: { families: { version: '1' } } });
  await boot();
  assert.equal(count(database, 'tb_arbol'), 0);
  assert.equal(count(database, 'tb_familia'), 0);
  assert.equal(count(database, 'tb_arbol_local'), 1, 'el borrador sigue');
  assert.equal(state.cleared, 1, 'fuerza la descarga completa');
  assert.ok(!tableNames(database).includes('tb_usuario'));
  assert.ok(database.prepare('PRAGMA table_info(tb_arbol)').all().some(({ name }) => name === 'idSitioSeccion'));
});
