'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { loadTypescript } = require('./load-typescript.cjs');
const { adaptToExpoSqlite, loadRuntimeMigration, USER_TENANT_LOCAL_DDL } = require('./schema-harness.cjs');

const { runSchemaSyncMigrations } = loadRuntimeMigration();

// Texto sintético: no corresponde a ninguna cuenta real.
const PERSONAL_MARKER = 'correo-sintetico-unico@purga.test';
const OWN_TENANT = 1;
const FOREIGN_TENANT = 2;
const ADOPTED_TENANT = 3;

function bundledLeftoversSql() {
  return `
    CREATE TABLE tb_rol (id_r TEXT PRIMARY KEY, tipo TEXT);
    CREATE TABLE tb_tipo_solicitado (id_ts TEXT PRIMARY KEY, nombre TEXT);
    CREATE TABLE tb_usuario (id_u TEXT PRIMARY KEY, nombre TEXT NOT NULL, apellido TEXT NOT NULL, email TEXT NOT NULL,
      celular TEXT, contrasena TEXT NOT NULL, foto TEXT, idRol TEXT REFERENCES tb_rol (id_r));
    CREATE TABLE tb_favorito_arbol (id_fv INTEGER PRIMARY KEY, idArbol TEXT, idUsuario TEXT REFERENCES tb_usuario (id_u));
    CREATE TABLE __drizzle_migrations (id INTEGER PRIMARY KEY, hash TEXT);
    CREATE TABLE tb_tree_photos (id_tp INTEGER PRIMARY KEY, idArbol TEXT);
    CREATE TABLE tb_formula (id_formula INTEGER PRIMARY KEY);
    CREATE VIEW vw_location AS SELECT id_a FROM tb_arbol;
    INSERT INTO tb_rol VALUES ('r1', 'admin');
    INSERT INTO tb_usuario VALUES ('u1', 'Nombre', 'Apellido', '${PERSONAL_MARKER}', '0990000000', '$2a$10$hashsintetico', NULL, 'r1');
    INSERT INTO tb_favorito_arbol VALUES (1, 'propio', 'u1');
    INSERT INTO tb_tree_photos VALUES (1, 'ajeno');`;
}

function mirrorRowsSql() {
  const tree = (id, tenantId) => `('${id}', 'x', 1, 1, 'u1', ${tenantId ?? 'NULL'}, 7, 'alta')`;
  return `
    INSERT INTO tb_tenant (id_t, slug, nombre, center_lng, center_lat, bounds_sw_lng, bounds_sw_lat, bounds_ne_lng, bounds_ne_lat, boundary_geojson)
      VALUES (${FOREIGN_TENANT}, 'ajeno', 'Ajeno', 0, 0, 0, 0, 0, 0, '{}');
    INSERT INTO tb_sitio_tenant (id_st, idSitio, tenantId, idTipoZona, acronimoSitio) VALUES (10, 1, ${OWN_TENANT}, 1, 'P'), (20, 1, ${FOREIGN_TENANT}, 1, 'A'), (21, 1, ${FOREIGN_TENANT}, 1, 'B');
    INSERT INTO tb_sitio_seccion (id_ss, idSitioTenant, codigo, acronimoSeccion) VALUES (100, 10, 'P.S1', 'S1'), (200, 20, 'A.S1', 'S1'), (210, 21, 'B.S1', 'S1');
    INSERT INTO tb_arbol (id_a, colectorRegistro, idEspecie, idSitioSeccion, idUsuarioHabilito, tenantId, idParroquia, prioridadAtencion)
      VALUES ${[tree('propio', OWN_TENANT), tree('ajeno', FOREIGN_TENANT), tree('sin-tenant', null), tree('adoptado', ADOPTED_TENANT), tree('con-cola', FOREIGN_TENANT)].join(', ')};
    UPDATE tb_arbol SET idSitioSeccion = 200 WHERE id_a = 'con-cola';
    INSERT INTO tb_caracteristica (idArbol, idMetaCaracteristica, valor) VALUES ('propio', 2, '-79'), ('propio', 8, 'copa'), ('ajeno', 2, '-79');
    INSERT INTO tb_inconveniente (idArbol, idTipoCategoria) VALUES ('propio', 1), ('ajeno', 1);
    INSERT INTO tb_provincia (id_pv, nombre) VALUES (1, 'Loja');
    INSERT INTO tb_canton (id_ca, nombre, idProvincia) VALUES (1, 'Loja', 1);
    INSERT INTO tb_canton_tenant (id_canton, id_tenant) VALUES (1, 1);
    INSERT INTO tb_parroquia (id_pa, nombre, idCanton) VALUES (7, 'El Valle', 1);`;
}

function localWorkSql() {
  return `
    INSERT INTO tb_sitio_local (id_s, idArbol, nombre, acronimoSitio) VALUES (1, 'nuevo', 'Sitio', 'S');
    INSERT INTO tb_arbol_local (id_a, codigo, colectorRegistro, idEspecie, idSitio, tenantId, remoteTreeId)
      VALUES ('nuevo', 'C1', 'x', 1, 1, ${OWN_TENANT}, NULL), ('local-adoptado', 'C2', 'x', 1, 1, NULL, 'adoptado');
    INSERT INTO tb_caracteristica_local (idArbol, contenido) VALUES ('nuevo', '{}');
    INSERT INTO tb_inconveniente_local (idArbol, contenido) VALUES ('nuevo', '{}');
    INSERT INTO tb_tree_status_change_local (treeId, tenantId, action) VALUES ('con-cola', NULL, 'disable');`;
}

function createInstallation({ versions = {}, selectedTenantId = OWN_TENANT, readVersionsFails = false, cacheDeleteFailures = 0, extraSql = '' } = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'arbolec-purga-'));
  const databasePath = path.join(directory, 'arbolec.db');
  const database = new DatabaseSync(databasePath);
  database.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  database.exec(USER_TENANT_LOCAL_DDL);
  runSchemaSyncMigrations(adaptToExpoSqlite(database));
  database.exec(bundledLeftoversSql());
  database.exec(mirrorRowsSql());
  database.exec(localWorkSql());
  database.exec(extraSql);

  const state = { versions: { ...versions }, deletedFiles: [], cacheDeleteFailures };
  const LocalVersionStore = {
    peekAll: async () => {
      if (readVersionsFails) throw new Error('AsyncStorage no disponible');
      return { ...state.versions };
    },
    removeKeys: async (keys) => { for (const key of keys) delete state.versions[key]; },
  };
  const { purgeBundledData } = loadTypescript('src/db/dataMigrations/purgeBundledData.ts', {
    'expo-file-system/legacy': {
      cacheDirectory: 'file:///cache/',
      deleteAsync: async (uri) => {
        if (state.cacheDeleteFailures > 0) {
          state.cacheDeleteFailures -= 1;
          throw new Error('disco no disponible');
        }
        state.deletedFiles.push(uri);
      },
    },
    '@sync/LocalVersionStore': { LocalVersionStore },
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => selectedTenantId } },
  });
  return {
    database,
    databasePath,
    state,
    purge: () => purgeBundledData(adaptToExpoSqlite(database)),
    cleanup: () => {
      database.close();
      fs.rmSync(directory, { recursive: true, force: true });
    },
  };
}

function withInstallation(options, run) {
  return async () => {
    const installation = createInstallation(options);
    try {
      await run(installation);
    } finally {
      installation.cleanup();
    }
  };
}

const ids = (database, query) => database.prepare(query).all().map((row) => Object.values(row)[0]).sort();
const count = (database, tableName) => database.prepare(`SELECT COUNT(*) AS total FROM ${tableName}`).get().total;
const tables = (database) => ids(database, `SELECT name FROM sqlite_master WHERE type IN ('table', 'view')`);
const isMarked = (database) => tables(database).includes('_data_migration')
  && count(database, `_data_migration WHERE id = 'f0_bundled_data_v1'`) === 1;

test('borra usuarios, roles, tablas sin uso y la vista', withInstallation({}, async ({ database, purge }) => {
  await purge();
  const remaining = tables(database);
  for (const name of ['tb_usuario', 'tb_rol', 'tb_tipo_solicitado', 'tb_favorito_arbol', 'tb_tree_photos', 'tb_formula', '__drizzle_migrations', 'vw_location']) {
    assert.ok(!remaining.includes(name), `${name} debe desaparecer`);
  }
}));

test('las tablas de trabajo local quedan idénticas', withInstallation({}, async ({ database, purge }) => {
  const LOCAL_TABLES = ['tb_arbol_local', 'tb_sitio_local', 'tb_caracteristica_local', 'tb_inconveniente_local', 'tb_tree_status_change_local', 'tb_arbol_detalle_local', 'tb_arbol_sync_skip', 'tb_user_tenant_local'];
  const snapshot = () => JSON.stringify(LOCAL_TABLES.map((name) => database.prepare(`SELECT * FROM ${name}`).all()));
  const before = snapshot();
  await purge();
  assert.equal(snapshot(), before);
}));

test('conserva los árboles en alcance y los que tienen trabajo local; borra el resto', withInstallation({}, async ({ database, purge }) => {
  await purge();
  assert.deepEqual(ids(database, 'SELECT id_a FROM tb_arbol'), ['adoptado', 'con-cola', 'propio']);
  assert.deepEqual(ids(database, 'SELECT idArbol FROM tb_caracteristica'), ['propio']);
}));

test('sin tenant seleccionado conserva los sincronizados y los que tienen trabajo local', withInstallation({
  versions: { [`trees:tenant:${FOREIGN_TENANT}`]: { version: '1' } }, selectedTenantId: null,
}, async ({ database, purge }) => {
  await purge();
  assert.deepEqual(ids(database, 'SELECT id_a FROM tb_arbol'), ['adoptado', 'ajeno', 'con-cola', 'propio']);
}));

test('un tenant asignado en tb_user_tenant_local conserva su espejo', withInstallation({
  selectedTenantId: null,
  extraSql: `INSERT INTO tb_user_tenant_local (userId, tenantId, tenantSlug, tenantName) VALUES ('u9', ${FOREIGN_TENANT}, 'ajeno', 'Ajeno');`,
}, async ({ database, purge }) => {
  await purge();
  assert.ok(ids(database, 'SELECT id_a FROM tb_arbol').includes('ajeno'));
}));

test('borra secciones y sitio-tenants ajenos sin árboles; respeta los referenciados', withInstallation({}, async ({ database, purge }) => {
  await purge();
  assert.deepEqual(ids(database, 'SELECT id_ss FROM tb_sitio_seccion'), [100, 200]);
  assert.deepEqual(ids(database, 'SELECT id_st FROM tb_sitio_tenant'), [10, 20]);
}));

test('vacía los restos del seed y conserva prioridadAtencion', withInstallation({}, async ({ database, purge, state }) => {
  await purge();
  for (const tableName of ['tb_inconveniente', 'tb_parroquia', 'tb_canton', 'tb_provincia', 'tb_canton_tenant']) {
    assert.equal(count(database, tableName), 0, tableName);
  }
  assert.equal(count(database, 'tb_caracteristica WHERE idMetaCaracteristica = 8'), 0);
  assert.equal(count(database, 'tb_arbol WHERE idParroquia IS NOT NULL'), 0);
  // El sync no la trae y una edición sin red la reenvía: anularla la borraría en el servidor.
  assert.equal(database.prepare(`SELECT prioridadAtencion AS priority FROM tb_arbol WHERE id_a = 'propio'`).get().priority, 'alta');
  assert.deepEqual(state.deletedFiles, ['file:///cache/data_sqlite.sql']);
}));

test('sin red no toca tb_tenant: el límite del seed sigue sirviendo', withInstallation({}, async ({ database, purge }) => {
  await purge();
  assert.equal(count(database, 'tb_tenant'), 1);
}));

test('invalida las versiones de los tenants borrados, no las de los conservados', withInstallation({
  versions: {
    [`site_tenants:tenant:${FOREIGN_TENANT}`]: { version: '1' },
    [`site_sections:tenant:${FOREIGN_TENANT}`]: { version: '1' },
    [`site_tenants:tenant:${OWN_TENANT}`]: { version: '1' },
    [`trees:tenant:${OWN_TENANT}`]: { version: '1' },
    families: { version: '1' },
  },
}, async ({ purge, state }) => {
  await purge();
  assert.deepEqual(Object.keys(state.versions).sort(), ['families', `site_tenants:tenant:${OWN_TENANT}`, `trees:tenant:${OWN_TENANT}`].sort());
}));

test('deja la marca y una segunda ejecución no hace nada', withInstallation({}, async ({ database, purge, state }) => {
  await purge();
  assert.ok(isMarked(database));
  state.deletedFiles.length = 0;
  database.exec(`INSERT INTO tb_inconveniente (idArbol, idTipoCategoria) VALUES ('propio', 2)`);
  await purge();
  assert.equal(count(database, 'tb_inconveniente'), 1);
  assert.deepEqual(state.deletedFiles, []);
}));

test('si no puede leer las versiones aborta sin borrar ni marcar', withInstallation({ readVersionsFails: true }, async ({ database, purge }) => {
  await purge();
  assert.ok(!isMarked(database));
  assert.ok(tables(database).includes('tb_usuario'));
  assert.equal(count(database, 'tb_arbol'), 5);
}));

test('un fallo a medias no deja la marca y el siguiente arranque termina la purga', withInstallation({ cacheDeleteFailures: 1 }, async ({ database, purge, state }) => {
  await purge();
  assert.ok(!isMarked(database), 'sin marca: la purga no terminó');
  assert.deepEqual(state.deletedFiles, []);
  await purge();
  assert.ok(isMarked(database));
  assert.deepEqual(state.deletedFiles, ['file:///cache/data_sqlite.sql']);
}));

test('deja las FK íntegras', withInstallation({}, async ({ database, purge }) => {
  await purge();
  assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
  assert.equal(database.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
}));

test('con otra FK hacia la identidad anonimiza en vez de borrar', withInstallation({
  extraSql: `CREATE TABLE tb_inesperada (id INTEGER PRIMARY KEY, idUsuario TEXT REFERENCES tb_usuario (id_u));
             INSERT INTO tb_inesperada VALUES (1, 'u1');`,
}, async ({ database, purge }) => {
  await purge();
  const user = database.prepare('SELECT * FROM tb_usuario').get();
  assert.deepEqual(
    { nombre: user.nombre, apellido: user.apellido, email: user.email, celular: user.celular, contrasena: user.contrasena },
    { nombre: '', apellido: '', email: 'u1', celular: null, contrasena: '' },
  );
  assert.ok(isMarked(database));
}));

test('el texto borrado ya no aparece en el archivo ni en el WAL', withInstallation({}, async ({ databasePath, purge }) => {
  const readAllBytes = () => ['', '-wal']
    .map((suffix) => `${databasePath}${suffix}`)
    .filter((filePath) => fs.existsSync(filePath))
    .map((filePath) => fs.readFileSync(filePath));
  assert.ok(readAllBytes().some((bytes) => bytes.includes(PERSONAL_MARKER)), 'control: el dato está antes de purgar');
  await purge();
  assert.ok(!readAllBytes().some((bytes) => bytes.includes(PERSONAL_MARKER)));
}));
