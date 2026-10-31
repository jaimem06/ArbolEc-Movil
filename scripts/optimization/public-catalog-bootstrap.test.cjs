'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const drizzleOrm = require('drizzle-orm');
const { loadTypescript } = require('./load-typescript.cjs');
const { adaptToExpoSqlite, createOrm, loadRuntimeMigration, loadSchemaModules } = require('./schema-harness.cjs');

const schemaModules = loadSchemaModules();
const { runSchemaSyncMigrations } = loadRuntimeMigration(schemaModules);
const SEVEN_PUBLIC_RESOURCES = ['families', 'species', 'pseudonyms', 'categories', 'category_types', 'zone_types', 'site_types'];
const ONLINE = { isConnected: true, isInternetReachable: true };
const OFFLINE = { isConnected: false, isInternetReachable: false };
const META_FEATURES_URL = 'https://api.test/app2/meta-feature';
const REMOTE_META = { id_mc: 2, key: 'longX', nombre: 'Longitud', tipo_dato: 'texto', u_medida: 'grados', habilitado: 1 };

const CATALOG_ROWS_SQL = `
  INSERT INTO tb_familia (id_f, nombre) VALUES (1, 'Fabaceae');
  INSERT INTO tb_especie (id_e, nombre_cientifico, idFamilia) VALUES (1, 'Inga edulis', 1);
  INSERT INTO tb_categoria (id_ctg, nombre) VALUES (1, 'Estado');
  INSERT INTO tb_tipo_categoria (id_ctgT, idCategoria, descripcion) VALUES (1, 1, 'Plaga');
  INSERT INTO tb_tipo_zona (id_tz, nombre, slug) VALUES (1, 'Parque', 'parque');
  INSERT INTO tb_tipo_sitio (id_ts, nombre, slug) VALUES (1, 'Acera', 'acera');`;
const META_ROW_SQL = `INSERT INTO tb_meta_caracteristica (id_mc, key, nombre, tipo_dato) VALUES (2, 'longX', 'Longitud', 'texto');`;
const allVersions = () => Object.fromEntries(SEVEN_PUBLIC_RESOURCES.map((resource) => [resource, { version: '1' }]));

function setup({ network = ONLINE, versions = {}, catalogRows = false, metaRow = false, syncImplementation, fetchImplementation } = {}) {
  const database = new DatabaseSync(':memory:');
  runSchemaSyncMigrations(adaptToExpoSqlite(database));
  if (catalogRows) database.exec(CATALOG_ROWS_SQL);
  if (metaRow) database.exec(META_ROW_SQL);
  const orm = createOrm(database);
  const calls = { sync: [], fetch: [] };
  const fetch = async (url, options = {}) => {
    calls.fetch.push({ url, options });
    if (fetchImplementation) return fetchImplementation();
    return { ok: true, status: 200, json: async () => ({ res: [REMOTE_META] }) };
  };
  const databaseConfig = { getDb: () => orm };
  const configModule = { API_CONFIG: { METADATA: { FEATURES: META_FEATURES_URL } } };
  const schemaMocks = {
    '@db/schema/caracteristica': schemaModules['./schema/caracteristica'],
    '@db/schema/categorias': schemaModules['./schema/categorias'],
    '@db/schema/especie': schemaModules['./schema/especie'],
    '@db/schema/familia': schemaModules['./schema/familia'],
    '@db/schema/sitio': schemaModules['./schema/sitio'],
  };
  const metaService = loadTypescript('src/sync/services/MetaFeatureCatalogService.ts', {
    'drizzle-orm': drizzleOrm,
    '@config/apiConfig': configModule,
    '@modules/database/config': databaseConfig,
    ...schemaMocks,
  }, []);
  // El servicio usa el fetch global del dispositivo.
  const previousFetch = globalThis.fetch;
  globalThis.fetch = fetch;
  const service = loadTypescript('src/sync/services/publicCatalogBootstrap.ts', {
    '@react-native-community/netinfo': { __esModule: true, default: { fetch: async () => network } },
    'drizzle-orm': drizzleOrm,
    '@modules/database/config': databaseConfig,
    '../LocalVersionStore': { LocalVersionStore: { getAll: async () => versions } },
    '../SyncCoordinator': {
      SyncCoordinator: {
        sync: async (scope) => {
          calls.sync.push(scope);
          if (syncImplementation) return syncImplementation(database);
          if (!catalogRows) database.exec(CATALOG_ROWS_SQL);
          return [];
        },
      },
    },
    './MetaFeatureCatalogService': metaService,
    ...schemaMocks,
  });
  return { ...service, ...metaService, database, calls, restore: () => { globalThis.fetch = previousFetch; } };
}

const withSetup = (options, run) => async () => {
  const context = setup(options);
  try {
    await run(context);
  } finally {
    context.restore();
  }
};

test('sin red no llama a nada', withSetup({ network: OFFLINE }, async ({ ensurePublicCatalogs, calls }) => {
  await ensurePublicCatalogs();
  assert.deepEqual(calls, { sync: [], fetch: [] });
}));

test('con todas las versiones y las metas tampoco', withSetup({ versions: allVersions(), catalogRows: true, metaRow: true }, async ({ ensurePublicCatalogs, calls }) => {
  await ensurePublicCatalogs();
  assert.deepEqual(calls, { sync: [], fetch: [] });
}));

test('si falta una versión descarga exactamente los 7 recursos públicos y las metas', withSetup({
  versions: { ...allVersions(), species: undefined }, catalogRows: true, metaRow: true,
}, async ({ ensurePublicCatalogs, calls, PUBLIC_CATALOG_RESOURCES }) => {
  await ensurePublicCatalogs();
  assert.deepEqual([...calls.sync], [PUBLIC_CATALOG_RESOURCES]);
  assert.deepEqual([...PUBLIC_CATALOG_RESOURCES], SEVEN_PUBLIC_RESOURCES);
  assert.ok(!PUBLIC_CATALOG_RESOURCES.includes('sites'), 'GET /site no filtra tenants privados');
  assert.equal(calls.fetch.length, 1);
  assert.equal(calls.fetch[0].url, META_FEATURES_URL);
  assert.equal(calls.fetch[0].options.headers, undefined, 'sin Authorization');
}));

test('si solo faltan las metas también descarga', withSetup({ versions: allVersions(), catalogRows: true }, async ({ ensurePublicCatalogs, calls, database }) => {
  await ensurePublicCatalogs();
  assert.equal(calls.sync.length, 1);
  assert.equal(database.prepare('SELECT nombre FROM tb_meta_caracteristica WHERE id_mc = 2').get().nombre, 'Longitud');
}));

test('las llamadas simultáneas comparten una sola descarga', withSetup({}, async ({ ensurePublicCatalogs, calls }) => {
  await Promise.all([ensurePublicCatalogs(), ensurePublicCatalogs(), ensurePublicCatalogs()]);
  assert.equal(calls.sync.length, 1);
}));

test('un fallo no rompe el arranque y deja reintentar', withSetup({ syncImplementation: () => { throw new Error('manifest caído'); } }, async ({ ensurePublicCatalogs, calls }) => {
  await ensurePublicCatalogs();
  await ensurePublicCatalogs();
  assert.equal(calls.sync.length, 2);
}));

test('primer arranque sin catálogos ni red: bloquea', withSetup({ network: OFFLINE }, async ({ runFirstRunSetup, calls }) => {
  assert.equal(await runFirstRunSetup(), 'offline');
  assert.deepEqual(calls.sync, []);
}));

test('primer arranque con red: descarga y abre', withSetup({}, async ({ runFirstRunSetup, database }) => {
  assert.equal(await runFirstRunSetup(), 'ready');
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM tb_especie').get().total, 1);
}));

test('con red pero con el servidor caído: bloquea con reintento', withSetup({
  syncImplementation: () => [], fetchImplementation: () => ({ ok: false, status: 503 }),
}, async ({ runFirstRunSetup }) => {
  assert.equal(await runFirstRunSetup(), 'failed');
}));

test('una instalación con catálogos nunca se bloquea, aunque esté sin red y sin versiones', withSetup({
  network: OFFLINE, catalogRows: true, metaRow: true,
}, async ({ runFirstRunSetup }) => {
  assert.equal(await runFirstRunSetup(), 'ready');
}));

test('una especie sin metas no cuenta como catálogo completo', withSetup({ network: OFFLINE, catalogRows: true }, async ({ runFirstRunSetup }) => {
  assert.equal(await runFirstRunSetup(), 'offline');
}));

test('reintenta al recuperar la red sin repetir en bucle', withSetup({}, async ({ shouldRetryFirstRun }) => {
  assert.equal(shouldRetryFirstRun(false, true), true, 'vuelve la red');
  assert.equal(shouldRetryFirstRun(null, true), true, 'la red volvió antes de suscribirse');
  assert.equal(shouldRetryFirstRun(true, true), false, 'misma conexión tras un fallo: sin bucle');
  assert.equal(shouldRetryFirstRun(false, false), false);
  assert.equal(shouldRetryFirstRun(true, false), false);
}));

test('isInternetReachable desconocido cuenta como en línea', withSetup({}, async ({ isOnline }) => {
  assert.equal(isOnline({ isConnected: true, isInternetReachable: null }), true);
  assert.equal(isOnline({ isConnected: true, isInternetReachable: false }), false);
}));

test('un catálogo de metas vacío se trata como error', withSetup({ fetchImplementation: () => ({ ok: true, json: async () => ({ res: [] }) }) }, async ({ refreshMetaFeatures }) => {
  await assert.rejects(refreshMetaFeatures(), /vacío/);
}));
