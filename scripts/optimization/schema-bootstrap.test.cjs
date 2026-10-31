'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { adaptToExpoSqlite, loadRuntimeMigration, loadSchemaModules } = require('./schema-harness.cjs');

const { runSchemaSyncMigrations } = loadRuntimeMigration();

const TABLES_THE_APP_QUERIES = [
  'tb_arbol', 'tb_arbol_detalle_local', 'tb_arbol_local', 'tb_arbol_sync_skip', 'tb_canton', 'tb_canton_tenant',
  'tb_caracteristica', 'tb_caracteristica_local', 'tb_categoria', 'tb_especie', 'tb_familia', 'tb_inconveniente',
  'tb_inconveniente_local', 'tb_meta_caracteristica', 'tb_parroquia', 'tb_provincia', 'tb_pseudonimo',
  'tb_public_tree_location_cache', 'tb_sitio', 'tb_sitio_local', 'tb_sitio_seccion', 'tb_sitio_tenant', 'tb_tenant',
  'tb_tipo_categoria', 'tb_tipo_sitio', 'tb_tipo_zona', 'tb_tree_status_change_local',
];

const objectNames = (database, type) => database
  .prepare('SELECT name FROM sqlite_master WHERE type = ? AND name NOT LIKE \'sqlite_%\'')
  .all(type).map(({ name }) => name);

const columnInfo = (database, tableName) => Object.fromEntries(
  database.prepare(`PRAGMA table_info(${tableName})`).all().map((column) => [column.name, column]),
);

function freshDatabase() {
  const database = new DatabaseSync(':memory:');
  runSchemaSyncMigrations(adaptToExpoSqlite(database));
  return database;
}

test('una base vacía recibe todas las tablas que la app consulta', () => {
  const tables = objectNames(freshDatabase(), 'table');
  for (const tableName of TABLES_THE_APP_QUERIES) assert.ok(tables.includes(tableName), `falta ${tableName}`);
});

test('ninguna tabla de datos del APK vuelve a crearse', () => {
  const tables = objectNames(freshDatabase(), 'table');
  for (const tableName of ['tb_usuario', 'tb_rol', 'tb_tipo_solicitado', 'tb_favorito_arbol', 'tb_tree_photos']) {
    assert.ok(!tables.includes(tableName), `${tableName} no debe existir`);
  }
  assert.ok(!Object.keys(loadSchemaModules()['./schema/usuario']).includes('tb_usuario'));
});

test('las tablas nacen con los DEFAULT del esquema, sin FK', () => {
  const database = freshDatabase();
  assert.equal(columnInfo(database, 'tb_tipo_zona').color.dflt_value, `'#9E9E9E'`);
  assert.equal(columnInfo(database, 'tb_arbol').codeMode.dflt_value, `'PLUS_CODE'`);
  assert.equal(columnInfo(database, 'tb_familia').habilitado.dflt_value, '1');
  assert.equal(columnInfo(database, 'tb_arbol').vivo.type, 'INTEGER');
  assert.match(columnInfo(database, 'tb_arbol').fechaRegistro.dflt_value, /strftime/);
  database.exec(`INSERT INTO tb_tipo_zona (id_tz, nombre, slug) VALUES (1, 'Parque', 'parque')`);
  const [zone] = database.prepare('SELECT color, habilitado FROM tb_tipo_zona').all();
  assert.deepEqual({ ...zone }, { color: '#9E9E9E', habilitado: 1 });
  assert.equal(database.prepare(`SELECT COUNT(*) AS total FROM pragma_foreign_key_list('tb_arbol')`).get().total, 0);
});

test('los índices se crean sin chocar: su nombre es global en SQLite', () => {
  const indexes = objectNames(freshDatabase(), 'index');
  for (const name of ['id_a_UNIQUE', 'idx_inconveniente_idArbol', 'idx_pseudonimo_idEspecie', 'idx_arbol_tenant_habilitado', 'idArbol', 'idEspecie']) {
    assert.ok(indexes.includes(name), `falta el índice ${name}`);
  }
});

test('ON CONFLICT(id_a) funciona sobre una base recién creada', () => {
  const database = freshDatabase();
  const upsert = `INSERT INTO tb_arbol (id_a, colectorRegistro, idEspecie, idSitioSeccion, idUsuarioHabilito)
    VALUES ('a-1', 'x', 1, 1, 'u') ON CONFLICT(id_a) DO UPDATE SET colectorRegistro = 'y'`;
  database.exec(upsert);
  database.exec(upsert);
  assert.equal(database.prepare('SELECT colectorRegistro AS collector FROM tb_arbol').get().collector, 'y');
});

test('una segunda ejecución no cambia nada', () => {
  const database = freshDatabase();
  const snapshot = () => JSON.stringify(database.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY name').all());
  const before = snapshot();
  runSchemaSyncMigrations(adaptToExpoSqlite(database));
  assert.equal(snapshot(), before);
});

test('una tabla con la forma del seed recibe sus columnas sin perder filas', () => {
  const database = new DatabaseSync(':memory:');
  database.exec(`
    CREATE TABLE tb_tenant (id_t INTEGER PRIMARY KEY, slug TEXT NOT NULL, nombre TEXT NOT NULL, center_lng REAL NOT NULL,
      center_lat REAL NOT NULL, bounds_sw_lng REAL NOT NULL, bounds_sw_lat REAL NOT NULL, bounds_ne_lng REAL NOT NULL,
      bounds_ne_lat REAL NOT NULL, boundary_geojson TEXT);
    INSERT INTO tb_tenant VALUES (1, 'loja', 'Loja', -79, -4, -80, -5, -78, -3, '{"type":"Polygon"}');`);
  runSchemaSyncMigrations(adaptToExpoSqlite(database));
  assert.ok(columnInfo(database, 'tb_tenant').boundaryVersion, 'columna nueva');
  assert.equal(database.prepare('SELECT boundary_geojson AS boundary FROM tb_tenant').get().boundary, '{"type":"Polygon"}');
});

test('una columna nueva puede indexarse en la misma corrida', () => {
  const database = new DatabaseSync(':memory:');
  database.exec('CREATE TABLE tb_arbol_sync_skip (id_a TEXT)');
  database.exec('CREATE TABLE tb_arbol (idInterno INTEGER PRIMARY KEY, id_a TEXT NOT NULL)');
  runSchemaSyncMigrations(adaptToExpoSqlite(database));
  assert.ok(objectNames(database, 'index').includes('idx_arbol_tenant_estado'), 'el índice usa columnas añadidas por ALTER');
});

test('una tabla borrada con el hash igual se recrea con sus índices', () => {
  const database = freshDatabase();
  database.exec('DROP TABLE tb_pseudonimo');
  runSchemaSyncMigrations(adaptToExpoSqlite(database));
  assert.ok(objectNames(database, 'table').includes('tb_pseudonimo'));
  assert.ok(objectNames(database, 'index').includes('idx_pseudonimo_idEspecie'));
});
