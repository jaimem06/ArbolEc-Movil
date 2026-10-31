'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const drizzleOrm = require('drizzle-orm');
const { loadTypescript } = require('./load-typescript.cjs');
const { adaptToExpoSqlite, createOrm, loadRuntimeMigration, loadSchemaModules, USER_TENANT_LOCAL_DDL } = require('./schema-harness.cjs');

const schemaModules = loadSchemaModules();
const { runSchemaSyncMigrations } = loadRuntimeMigration(schemaModules);
const USER_ID = 'usuario-1';
const OLD_BOUNDARY = JSON.stringify({ type: 'Polygon', coordinates: [[[-80, -5], [-78, -5], [-78, -3], [-80, -5]]] });
const NEW_BOUNDARY = { type: 'Polygon', coordinates: [[[-81, -6], [-77, -6], [-77, -2], [-81, -6]]] };

const tenantFrom = (tenantId, overrides = {}) => ({
  tenantId,
  tenantSlug: `tenant-${tenantId}`,
  tenantName: `Tenant ${tenantId}`,
  cantonName: null,
  isPrimary: false,
  center: [-79, -4],
  zoom: 13,
  bounds: [[-80, -5], [-78, -3]],
  mapVersion: 'v1',
  ...overrides,
});

function setup({ selectedTenantId = null, selectedTenant = null, remoteBoundary = NEW_BOUNDARY, seedTenantSql = '' } = {}) {
  const database = new DatabaseSync(':memory:');
  database.exec(USER_TENANT_LOCAL_DDL);
  runSchemaSyncMigrations(adaptToExpoSqlite(database));
  database.exec(seedTenantSql);
  const orm = createOrm(database);
  const usuario = schemaModules['./schema/usuario'];
  const geografia = schemaModules['./schema/geografia'];
  const calls = { boundaryFetches: 0 };
  const StorageService = {
    getToken: async () => 'token',
    getSelectedTenantId: async () => selectedTenantId,
    getSelectedTenant: async () => selectedTenant,
    getPublicMode: async () => false,
  };
  const databaseConfig = { db: orm, getDb: () => orm };
  const repository = loadTypescript('src/modules/auth/data/tenantLocalRepository.ts', {
    'drizzle-orm': drizzleOrm,
    '@modules/database/config': databaseConfig,
    '../../../db/schema/usuario': usuario,
    '../../../db/schema/geografia': geografia,
    './authService': { decodeJWT: () => ({ user: { id: USER_ID } }), fetchMyTenants: async () => [] },
    '@utils/storage': { StorageService },
  });
  const mapConfig = loadTypescript('src/utils/tenantMapConfig.ts', {
    'drizzle-orm': drizzleOrm,
    '@modules/database/config': databaseConfig,
    '../db/schema/usuario': usuario,
    '../db/schema/geografia': geografia,
    '@utils/storage': { StorageService },
    '@utils/geoBoundaryUtils': { normalizeAreaBoundaryGeoJson: (boundary) => boundary },
    '@utils/lojaGeoConfig': {
      LOJA_BOUNDARY_LAYER_STYLES: {},
      LOJA_GEOJSON: {},
      getGeoJsonBounds: (boundary) => {
        const points = (boundary.coordinates?.[0] ?? [[-79, -4]]);
        const longitudes = points.map(([lng]) => lng);
        const latitudes = points.map(([, lat]) => lat);
        return [[Math.max(...longitudes), Math.max(...latitudes)], [Math.min(...longitudes), Math.min(...latitudes)]];
      },
      getGeoJsonCenter: () => [-79, -4],
    },
    '@modules/auth/data/authService': {
      fetchTenantBoundary: async () => {
        calls.boundaryFetches += 1;
        return remoteBoundary;
      },
    },
  });
  return { ...repository, ...mapConfig, database, calls };
}

const tenantRows = (database) => database.prepare('SELECT * FROM tb_tenant ORDER BY id_t').all();

test('guardar asignaciones crea la fila durable del tenant', async () => {
  const { TenantLocalRepository, database } = setup();
  assert.equal(await TenantLocalRepository.saveCurrentUserAssignments([tenantFrom(1)]), 1);
  const [row] = tenantRows(database);
  assert.equal(row.slug, 'tenant-1');
  assert.equal(row.center_lng, -79);
  assert.equal(row.bounds_ne_lat, -3);
  assert.equal(row.zoom, 13);
  assert.equal(row.habilitado, 1);
  assert.equal(row.fecha_actualizo, 'v1');
  assert.ok(row.fecha_registro, 'fecha explícita: el tb_tenant antiguo la exige');
});

test('un refresco, aunque cambie la versión, nunca borra el límite que hay', async () => {
  const { TenantLocalRepository, database } = setup({
    seedTenantSql: `INSERT INTO tb_tenant (id_t, slug, nombre, center_lng, center_lat, bounds_sw_lng, bounds_sw_lat, bounds_ne_lng, bounds_ne_lat, boundary_geojson, fecha_actualizo)
      VALUES (1, 'tenant-1', 'Tenant 1', 0, 0, 0, 0, 0, 0, '${OLD_BOUNDARY}', '2026-03-20 10:00:00');`,
  });
  await TenantLocalRepository.saveCurrentUserAssignments([tenantFrom(1, { mapVersion: '2026-10-01T00:00:00.000Z' })]);
  const [row] = tenantRows(database);
  assert.equal(row.boundary_geojson, OLD_BOUNDARY, 'sigue sirviendo sin red');
  assert.equal(row.fecha_actualizo, '2026-10-01T00:00:00.000Z');
});

test('el límite de la asignación sobrevive a un refresco', async () => {
  const { TenantLocalRepository, database } = setup();
  await TenantLocalRepository.saveCurrentUserAssignments([tenantFrom(1, { center: null, bounds: null })]);
  database.exec(`UPDATE tb_user_tenant_local SET boundary_geojson = '${OLD_BOUNDARY}', boundaryVersion = 'v1'`);
  await TenantLocalRepository.saveCurrentUserAssignments([tenantFrom(1, { center: null, bounds: null })]);
  const row = database.prepare('SELECT boundary_geojson AS boundary, boundaryVersion AS version FROM tb_user_tenant_local').get();
  assert.deepEqual({ ...row }, { boundary: OLD_BOUNDARY, version: 'v1' });
});

test('un centro o unos límites nulos no rompen el guardado', async () => {
  const { TenantLocalRepository, database } = setup();
  const saved = await TenantLocalRepository.saveCurrentUserAssignments([
    tenantFrom(1, { center: [null, null] }),
    tenantFrom(2, { bounds: null }),
    tenantFrom(3),
  ]);
  assert.equal(saved, 3);
  assert.deepEqual(tenantRows(database).map((row) => row.id_t), [3]);
});

test('la limpieza quita tenants ajenos y respeta el seleccionado', async () => {
  const seedTenantSql = `INSERT INTO tb_tenant (id_t, slug, nombre, center_lng, center_lat, bounds_sw_lng, bounds_sw_lat, bounds_ne_lng, bounds_ne_lat)
    VALUES (2, 'ajeno', 'Ajeno', 0, 0, 0, 0, 0, 0), (9, 'evento', 'Evento', 0, 0, 0, 0, 0, 0);`;
  const { TenantLocalRepository, database } = setup({ selectedTenantId: 9, seedTenantSql });
  await TenantLocalRepository.saveCurrentUserAssignments([tenantFrom(1)]);
  assert.deepEqual(tenantRows(database).map((row) => row.id_t), [1, 9]);
});

test('sin tenant seleccionado la limpieza sigue funcionando', async () => {
  const { TenantLocalRepository, database } = setup({
    seedTenantSql: `INSERT INTO tb_tenant (id_t, slug, nombre, center_lng, center_lat, bounds_sw_lng, bounds_sw_lat, bounds_ne_lng, bounds_ne_lat)
      VALUES (2, 'ajeno', 'Ajeno', 0, 0, 0, 0, 0, 0);`,
  });
  await TenantLocalRepository.saveCurrentUserAssignments([tenantFrom(1)]);
  assert.deepEqual(tenantRows(database).map((row) => row.id_t), [1]);
});

test('sin asignaciones locales el selector queda vacío, sin tenants del seed', async () => {
  const { TenantLocalRepository } = setup({
    seedTenantSql: `INSERT INTO tb_tenant (id_t, slug, nombre, center_lng, center_lat, bounds_sw_lng, bounds_sw_lat, bounds_ne_lng, bounds_ne_lat)
      VALUES (2, 'emac', 'EMAC', 0, 0, 0, 0, 0, 0);`,
  });
  assert.deepEqual([...await TenantLocalRepository.listSelectorTenants()], []);
});

test('el límite descargado crea la fila que falte: sesión de evento', async () => {
  const { syncTenantBoundaryFromApi, database } = setup({
    selectedTenantId: 5,
    selectedTenant: { tenantId: 5, tenantSlug: 'evento', tenantName: 'Evento', mapVersion: 'v7' },
  });
  assert.ok(await syncTenantBoundaryFromApi(5));
  const [row] = tenantRows(database);
  assert.equal(row.id_t, 5);
  assert.equal(row.nombre, 'Evento');
  assert.equal(row.boundary_geojson, JSON.stringify(NEW_BOUNDARY));
  assert.equal(row.boundaryVersion, 'v7');
  assert.equal(row.bounds_sw_lng, -81);
});

test('una descarga fallida deja intacto el límite anterior', async () => {
  const { TenantLocalRepository, ensureTenantBoundaryCached, database, calls } = setup({
    remoteBoundary: null,
    selectedTenantId: 1,
    selectedTenant: { tenantId: 1, tenantSlug: 'tenant-1', tenantName: 'Tenant 1', mapVersion: 'v2' },
  });
  await TenantLocalRepository.saveCurrentUserAssignments([tenantFrom(1, { mapVersion: 'v2' })]);
  database.exec(`UPDATE tb_tenant SET boundary_geojson = '${OLD_BOUNDARY}', boundaryVersion = 'v1'`);
  await ensureTenantBoundaryCached(1);
  assert.equal(calls.boundaryFetches, 1);
  const [row] = tenantRows(database);
  assert.equal(row.boundary_geojson, OLD_BOUNDARY);
  assert.equal(row.boundaryVersion, 'v1', 'sigue marcado como pendiente de renovar');
});

test('solo descarga si falta el límite o cambió la versión', async () => {
  const { TenantLocalRepository, ensureTenantBoundaryCached, database, calls } = setup({
    selectedTenantId: 1,
    selectedTenant: { tenantId: 1, tenantSlug: 'tenant-1', tenantName: 'Tenant 1', mapVersion: 'v2' },
  });
  await TenantLocalRepository.saveCurrentUserAssignments([tenantFrom(1, { mapVersion: 'v2' })]);

  await ensureTenantBoundaryCached(1);
  assert.equal(calls.boundaryFetches, 1, 'falta el límite');
  await ensureTenantBoundaryCached(1);
  assert.equal(calls.boundaryFetches, 1, 'mismo límite y misma versión');

  database.exec(`UPDATE tb_user_tenant_local SET mapVersion = 'v3'`);
  await ensureTenantBoundaryCached(1);
  assert.equal(calls.boundaryFetches, 2, 'versión nueva');
  assert.equal(tenantRows(database)[0].boundaryVersion, 'v3');
});

test('el límite del seed, sin versión, se renueva sin perderlo antes', async () => {
  const { TenantLocalRepository, ensureTenantBoundaryCached, database, calls } = setup({
    selectedTenantId: 1,
    selectedTenant: { tenantId: 1, tenantSlug: 'tenant-1', tenantName: 'Tenant 1', mapVersion: 'v2' },
    seedTenantSql: `INSERT INTO tb_tenant (id_t, slug, nombre, center_lng, center_lat, bounds_sw_lng, bounds_sw_lat, bounds_ne_lng, bounds_ne_lat, boundary_geojson)
      VALUES (1, 'tenant-1', 'Tenant 1', 0, 0, 0, 0, 0, 0, '${OLD_BOUNDARY}');`,
  });
  await TenantLocalRepository.saveCurrentUserAssignments([tenantFrom(1, { mapVersion: 'v2' })]);
  assert.equal(tenantRows(database)[0].boundary_geojson, OLD_BOUNDARY);
  await ensureTenantBoundaryCached(1);
  assert.equal(calls.boundaryFetches, 1);
  assert.equal(tenantRows(database)[0].boundary_geojson, JSON.stringify(NEW_BOUNDARY));
});
