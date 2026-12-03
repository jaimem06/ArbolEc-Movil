'use strict';
const drizzleOrm = require('drizzle-orm');
const sqliteCore = require('drizzle-orm/sqlite-core');
const { drizzle } = require('drizzle-orm/sqlite-proxy');
const { loadTypescript } = require('./load-typescript.cjs');

/** Módulos reales del esquema Drizzle, en orden de dependencia. */
function loadSchemaModules() {
  const base = { 'drizzle-orm': drizzleOrm, 'drizzle-orm/sqlite-core': sqliteCore };
  const load = (file, deps = {}) => loadTypescript(`src/db/schema/${file}.ts`, { ...base, ...deps });
  const familia = load('familia');
  const sitio = load('sitio');
  const especie = load('especie', { './familia': familia });
  const arbol = load('arbol', { './especie': especie, './sitio': sitio });
  const caracteristica = load('caracteristica', { './arbol': arbol });
  const categorias = load('categorias');
  const extras = load('extras', { './arbol': arbol, './especie': especie, './categorias': categorias });
  return {
    './schema/familia': familia,
    './schema/sitio': sitio,
    './schema/especie': especie,
    './schema/arbol': arbol,
    './schema/caracteristica': caracteristica,
    './schema/categorias': categorias,
    './schema/extras': extras,
    './schema/geografia': load('geografia'),
    './schema/local_drafts': load('local_drafts'),
    './schema/publicCache': load('publicCache'),
    './schema/syncSkip': load('syncSkip'),
    './schema/usuario': load('usuario'),
  };
}

/** expo-sqlite solo se usa por tipos en la migración: basta la API síncrona. */
function adaptToExpoSqlite(database) {
  return {
    execSync: (statements) => database.exec(statements),
    getAllSync: (query) => database.prepare(query).all(),
  };
}

/** Crea el esquema con la migración runtime real. */
function loadRuntimeMigration(schemaModules = loadSchemaModules()) {
  return loadTypescript('src/db/runtimeMigration.ts', {
    'expo-sqlite': {},
    'drizzle-orm': drizzleOrm,
    'drizzle-orm/sqlite-core': sqliteCore,
    ...schemaModules,
  });
}

/** Drizzle real contra una base SQLite de node:sqlite. */
function createOrm(database) {
  return drizzle(async (query, params, method) => {
    const statement = database.prepare(query);
    statement.setReturnArrays(true);
    if (method === 'run') { statement.run(...params); return { rows: [] }; }
    const rows = statement.all(...params);
    return { rows: method === 'get' ? rows[0] : rows };
  });
}

/** Tabla que en un teléfono real crea src/modules/database/config.ts. */
const USER_TENANT_LOCAL_DDL = `
  CREATE TABLE IF NOT EXISTS tb_user_tenant_local (
    id INTEGER PRIMARY KEY AUTOINCREMENT, userId TEXT NOT NULL, tenantId INTEGER NOT NULL,
    tenantSlug TEXT NOT NULL, tenantName TEXT NOT NULL, cantonId INTEGER, cantonSlug TEXT, cantonName TEXT,
    countryId INTEGER, isPrimary INTEGER NOT NULL DEFAULT 0, center_lng REAL, center_lat REAL, zoom INTEGER,
    bounds_sw_lng REAL, bounds_sw_lat REAL, bounds_ne_lng REAL, bounds_ne_lat REAL, boundary_geojson TEXT,
    boundaryVersion TEXT, mapVersion TEXT, canRegister INTEGER, canUpdate INTEGER,
    lastSyncedAt TEXT NOT NULL DEFAULT (datetime('now', 'localtime')));
  CREATE UNIQUE INDEX IF NOT EXISTS uk_user_tenant_local_user_tenant ON tb_user_tenant_local (userId, tenantId);`;

module.exports = { adaptToExpoSqlite, createOrm, loadRuntimeMigration, loadSchemaModules, USER_TENANT_LOCAL_DDL };
