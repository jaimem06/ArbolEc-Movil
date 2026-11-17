import { openDatabaseSync } from "expo-sqlite";
import { drizzle } from "drizzle-orm/expo-sqlite";

import * as schema from '../../db/schema';
import { runLegacySchemaGuard } from '../../db/dataMigrations/legacySchemaGuard';

const DATABASE_NAME = "arbolec.db";

export let expoDb = openDatabaseSync(DATABASE_NAME);
export let db = drizzle(expoDb, { schema });

export function getDb() {
  return db;
}

/**
 * Modo WAL + synchronous NORMAL: las escrituras del sync (miles de filas por tenant) dejan de
 * reescribir el journal y de hacer dos fsync por transacción, y las lecturas del mapa o la lista no
 * esperan a que termine una escritura. Idempotente: se aplica en cada apertura de la conexión.
 */
const applyConnectionPragmas = () => {
  try {
    expoDb.execSync("PRAGMA foreign_keys = ON;");
    expoDb.execSync("PRAGMA journal_mode = WAL;");
    expoDb.execSync("PRAGMA synchronous = NORMAL;");
  } catch (error) {
    console.warn('[database] No se pudieron aplicar los PRAGMA de la conexión:', error);
  }
};

export const refreshDatabaseConnection = () => {
  try { expoDb.closeSync(); } catch (_) {}
  expoDb = openDatabaseSync(DATABASE_NAME);
  applyConnectionPragmas();
  db = drizzle(expoDb, { schema });
};

export const initializeDatabase = async () => {
  // On Android with the new architecture, the module-load handle may be invalid.
  // Always reopen inside this async function where the native bridge is fully ready.
  try { expoDb.closeSync(); } catch (_) {}

  expoDb = openDatabaseSync(DATABASE_NAME);
  db = drizzle(expoDb, { schema });

  try {
    applyConnectionPragmas();

    try {
      await runLegacySchemaGuard(expoDb);
    } catch (error) {
      console.warn('No se pudo revisar el esquema antiguo de la base local:', error);
    }

    // Asegura columnas agregadas a catálogos taxonómicos sin reinstalar la app.
    try {
      const ensureColumns = (tableName: string, columns: { name: string; def: string }[]) => {
        const existingCols = new Set(
          (expoDb.getAllSync(`PRAGMA table_info(${tableName})`) as any[]).map((c) => c.name)
        );
        for (const col of columns) {
          if (existingCols.size > 0 && !existingCols.has(col.name)) {
            expoDb.execSync(`ALTER TABLE ${tableName} ADD COLUMN ${col.name} ${col.def};`);
          }
        }
      };

      const validationStateColumn = [
        { name: 'estado_validacion', def: "TEXT DEFAULT 'verificado'" },
      ];

      ensureColumns('tb_familia', validationStateColumn);
      ensureColumns('tb_especie', validationStateColumn);
      ensureColumns('tb_pseudonimo', validationStateColumn);
    } catch (error) {
      console.warn('No se pudo alinear columnas de catálogos taxonómicos:', error);
    }

    // Asegura columnas necesarias para el contrato offline-first de árboles.
    try {
      const arbolCols = new Set(
        (expoDb.getAllSync('PRAGMA table_info(tb_arbol)') as any[]).map((c) => c.name)
      );
      const missingArbolCols = [
        { name: 'biomasaCalculada', def: 'REAL' },
        { name: 'biomasaActualizadaEn', def: 'TEXT' },
        { name: 'biomasaValida', def: 'INTEGER DEFAULT 0' },
        { name: 'vivo', def: 'INTEGER DEFAULT 1' },
        { name: 'fecha_actualizo', def: 'TEXT' },
        { name: 'reason_deleted', def: 'TEXT' },
        { name: 'deleted_at', def: 'TEXT' },
        { name: 'tenantId', def: 'INTEGER' },
        { name: 'googleCode', def: 'TEXT' },
        { name: 'googleCodeSuffix', def: 'TEXT' },
        { name: 'codeMode', def: "TEXT DEFAULT 'PLUS_CODE'" },
        { name: 'prioridadAtencion', def: 'TEXT' },
        { name: 'estadoRegistro', def: "TEXT DEFAULT 'no_verificado'" },
        { name: 'observacionesRevision', def: 'TEXT' },
        // INTEGER explícito por afinidad: correccionAplicadaAt es timestamp (no dejar caer a TEXT).
        { name: 'correccionAplicadaAt', def: 'INTEGER' },
        { name: 'correccionAplicadaPor', def: 'TEXT' },
        // Evento público del árbol (null = real). Discriminante de modo prueba en el mapa.
        { name: 'eventId', def: 'INTEGER' },
      ];

      for (const col of missingArbolCols) {
        if (arbolCols.size > 0 && !arbolCols.has(col.name)) {
          expoDb.execSync(`ALTER TABLE tb_arbol ADD COLUMN ${col.name} ${col.def};`);
        }
      }

      expoDb.execSync(`
        CREATE INDEX IF NOT EXISTS idx_arbol_tenant_habilitado
          ON tb_arbol (tenantId, habilitado);
        CREATE INDEX IF NOT EXISTS idx_arbol_tenant_estado
          ON tb_arbol (tenantId, estadoRegistro);
        CREATE INDEX IF NOT EXISTS idx_caracteristica_arbol_meta_habilitado
          ON tb_caracteristica (idArbol, idMetaCaracteristica, habilitado);
      `);
    } catch (_e) { }

    try {
      expoDb.execSync(`
        CREATE TABLE IF NOT EXISTS tb_public_tree_location_cache (
          cacheKey TEXT PRIMARY KEY,
          cacheScope TEXT NOT NULL,
          treeId TEXT NOT NULL,
          code TEXT,
          treeVerified INTEGER DEFAULT 0,
          lat REAL NOT NULL,
          lng REAL NOT NULL,
          tenantSlug TEXT,
          fetchedAt TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_public_tree_location_scope
          ON tb_public_tree_location_cache (cacheScope);
        CREATE INDEX IF NOT EXISTS idx_public_tree_location_tree
          ON tb_public_tree_location_cache (treeId);
      `);
    } catch (_e) { }

    // 0. Alinear esquema de geografía/tenant local con seed actualizado
    try {
      expoDb.execSync(`
        CREATE TABLE IF NOT EXISTS tb_canton_tenant (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          id_canton INTEGER NOT NULL,
          id_tenant INTEGER NOT NULL,
          orden INTEGER NOT NULL DEFAULT 0,
          es_principal INTEGER NOT NULL DEFAULT 0,
          habilitado INTEGER NOT NULL DEFAULT 1,
          fecha_registro TEXT DEFAULT CURRENT_TIMESTAMP
        );
      `);

      const provinciaCols = new Set(
        (expoDb.getAllSync('PRAGMA table_info(tb_provincia)') as any[]).map((c) => c.name)
      );
      if (provinciaCols.size > 0 && !provinciaCols.has('idPais')) {
        expoDb.execSync(`ALTER TABLE tb_provincia ADD COLUMN idPais INTEGER NOT NULL DEFAULT 1;`);
      }

      const cantonCols = new Set(
        (expoDb.getAllSync('PRAGMA table_info(tb_canton)') as any[]).map((c) => c.name)
      );
      const missingCantonCols = [
        { name: 'slug', def: 'TEXT' },
        { name: 'center_lng', def: 'REAL' },
        { name: 'center_lat', def: 'REAL' },
        { name: 'zoom', def: 'INTEGER DEFAULT 12' },
        { name: 'bounds_sw_lng', def: 'REAL' },
        { name: 'bounds_sw_lat', def: 'REAL' },
        { name: 'bounds_ne_lng', def: 'REAL' },
        { name: 'bounds_ne_lat', def: 'REAL' },
        { name: 'boundary_geojson', def: 'TEXT' },
      ];
      for (const col of missingCantonCols) {
        if (cantonCols.size > 0 && !cantonCols.has(col.name)) {
          expoDb.execSync(`ALTER TABLE tb_canton ADD COLUMN ${col.name} ${col.def};`);
        }
      }

      expoDb.execSync(`
        CREATE INDEX IF NOT EXISTS idx_canton_slug ON tb_canton (slug);
        CREATE INDEX IF NOT EXISTS idx_canton_tenant_canton ON tb_canton_tenant (id_canton);
        CREATE INDEX IF NOT EXISTS idx_canton_tenant_tenant ON tb_canton_tenant (id_tenant);
      `);
    } catch (_e) { }

    // 1. tb_sitio_local
    expoDb.execSync(`
      CREATE TABLE IF NOT EXISTS tb_sitio_local (
        id_s INTEGER PRIMARY KEY AUTOINCREMENT,
        idArbol TEXT NOT NULL,
        nombre TEXT NOT NULL,
        tipo TEXT,
        acronimoSitio TEXT NOT NULL,
        seccion TEXT,
        idParroquia INTEGER,
        habilitado INTEGER DEFAULT 1
      );
    `);

    // 2. tb_arbol_local
    expoDb.execSync(`
      CREATE TABLE IF NOT EXISTS tb_arbol_local (
        idInterno INTEGER PRIMARY KEY AUTOINCREMENT,
        id_a TEXT NOT NULL,
        codigo TEXT NOT NULL,
        colectorRegistro TEXT NOT NULL,
        idEspecie INTEGER NOT NULL,
        idSitio INTEGER NOT NULL,
        comentario TEXT,
        foto TEXT,
        idUsuarioHabilito TEXT NOT NULL,
        fechaRegistro TEXT DEFAULT (datetime('now', 'localtime')),
        habilitado INTEGER DEFAULT 1,
        vivo INTEGER DEFAULT 1,
        arbolVerificado INTEGER DEFAULT 0,
        nombre_comun TEXT,
        sincronizado INTEGER DEFAULT 0,
        fechaSincronizacion TEXT,
        fechaActualizacion TEXT DEFAULT (datetime('now', 'localtime')),
        totalSincronizaciones INTEGER DEFAULT 0,
        referencia_ubicacion TEXT,
        prioridadAtencion TEXT,
        modoCodigoPlusCode INTEGER DEFAULT 1,
        tenantId INTEGER,
        eventId INTEGER,

        FOREIGN KEY (idSitio) REFERENCES tb_sitio_local (id_s)
      );
    `);

    // Migration: Add any missing columns to tb_arbol_local
    try {
      const existingCols = new Set(
        (expoDb.getAllSync('PRAGMA table_info(tb_arbol_local)') as any[]).map(c => c.name)
      );
      const missingColumns = [
        { name: 'fechaSincronizacion', def: 'TEXT' },
        { name: 'fechaActualizacion', def: `TEXT DEFAULT (datetime('now', 'localtime'))` },
        { name: 'totalSincronizaciones', def: 'INTEGER DEFAULT 0' },
        { name: 'familia_nombre', def: 'TEXT' },
        { name: 'especie_nombre', def: 'TEXT' },
        { name: 'referencia_ubicacion', def: 'TEXT' },
        { name: 'prioridadAtencion', def: 'TEXT' },
        { name: 'modoCodigoPlusCode', def: 'INTEGER DEFAULT 1' },
        { name: 'tenantId', def: 'INTEGER' },
        // Evento público (modo prueba). Se estampa al registrar/adoptar con la sesión activa.
        { name: 'eventId', def: 'INTEGER' },
      ];
      for (const col of missingColumns) {
        if (!existingCols.has(col.name)) {
          expoDb.execSync(`ALTER TABLE tb_arbol_local ADD COLUMN ${col.name} ${col.def};`);
        }
      }
    } catch (_e) { }

    // Always ensure indexes exist
    expoDb.execSync(`
      CREATE INDEX IF NOT EXISTS idx_arbol_local_id_a ON tb_arbol_local (id_a);
      CREATE INDEX IF NOT EXISTS idx_arbol_local_codigo ON tb_arbol_local (codigo);
      CREATE INDEX IF NOT EXISTS idx_arbol_local_idEspecie ON tb_arbol_local (idEspecie);
      CREATE INDEX IF NOT EXISTS idx_arbol_local_idSitio ON tb_arbol_local (idSitio);
      CREATE INDEX IF NOT EXISTS idx_arbol_local_idUsuarioHabilito ON tb_arbol_local (idUsuarioHabilito);
    `);

    // 3. tb_caracteristica_local (JSON Storage)
    // IMPORTANT: never drop on startup; only recreate if legacy schema is detected.
    try {
      expoDb.execSync(`
        CREATE TABLE IF NOT EXISTS tb_caracteristica_local (
          id_c INTEGER PRIMARY KEY AUTOINCREMENT,
          idArbol TEXT NOT NULL,
          contenido TEXT NOT NULL,
          fecha_registro TEXT DEFAULT (datetime('now', 'localtime')),
          habilitado INTEGER DEFAULT 1
        );
      `);

      const cColumns = expoDb.getAllSync('PRAGMA table_info(tb_caracteristica_local)') as any[];
      const hasContenidoC = cColumns.some(col => col.name === 'contenido');
      if (!hasContenidoC) {
        // Esquema legacy sin 'contenido'. Solo dropear si está VACÍA; si tiene datos, ALTER preserva
        // los borradores locales (registros legacy quedan con contenido vacío, no se pierden).
        const cCountRows = expoDb.getAllSync('SELECT COUNT(*) as c FROM tb_caracteristica_local') as any[];
        const cRowCount = Number(cCountRows?.[0]?.c ?? 0);
        if (cRowCount === 0) {
          expoDb.execSync(`DROP TABLE IF EXISTS tb_caracteristica_local;`);
          expoDb.execSync(`
            CREATE TABLE IF NOT EXISTS tb_caracteristica_local (
              id_c INTEGER PRIMARY KEY AUTOINCREMENT,
              idArbol TEXT NOT NULL,
              contenido TEXT NOT NULL,
              fecha_registro TEXT DEFAULT (datetime('now', 'localtime')),
              habilitado INTEGER DEFAULT 1
            );
          `);
        } else {
          expoDb.execSync(`ALTER TABLE tb_caracteristica_local ADD COLUMN contenido TEXT NOT NULL DEFAULT '';`);
          console.warn('[initializeDatabase] tb_caracteristica_local: columna contenido agregada con ALTER TABLE — registros legacy quedan con contenido vacío (no se pierden borradores)');
        }
      }
    } catch (_e) { }

    // 4. tb_inconveniente_local (JSON Storage)
    try {
      expoDb.execSync(`
        CREATE TABLE IF NOT EXISTS tb_inconveniente_local (
          id_i INTEGER PRIMARY KEY AUTOINCREMENT,
          idArbol TEXT NOT NULL,
          contenido TEXT NOT NULL,
          fecha_registro TEXT DEFAULT (datetime('now', 'localtime')),
          habilitado INTEGER DEFAULT 1
        );
      `);

      const iColumns = expoDb.getAllSync('PRAGMA table_info(tb_inconveniente_local)') as any[];
      const hasContenidoI = iColumns.some(col => col.name === 'contenido');
      if (!hasContenidoI) {
        // Esquema legacy sin 'contenido'. Solo dropear si está VACÍA; si tiene datos, ALTER preserva
        // los borradores locales (registros legacy quedan con contenido vacío, no se pierden).
        const iCountRows = expoDb.getAllSync('SELECT COUNT(*) as c FROM tb_inconveniente_local') as any[];
        const iRowCount = Number(iCountRows?.[0]?.c ?? 0);
        if (iRowCount === 0) {
          expoDb.execSync(`DROP TABLE IF EXISTS tb_inconveniente_local;`);
          expoDb.execSync(`
            CREATE TABLE IF NOT EXISTS tb_inconveniente_local (
              id_i INTEGER PRIMARY KEY AUTOINCREMENT,
              idArbol TEXT NOT NULL,
              contenido TEXT NOT NULL,
              fecha_registro TEXT DEFAULT (datetime('now', 'localtime')),
              habilitado INTEGER DEFAULT 1
            );
          `);
        } else {
          expoDb.execSync(`ALTER TABLE tb_inconveniente_local ADD COLUMN contenido TEXT NOT NULL DEFAULT '';`);
          console.warn('[initializeDatabase] tb_inconveniente_local: columna contenido agregada con ALTER TABLE — registros legacy quedan con contenido vacío (no se pierden borradores)');
        }
      }
    } catch (_e) { }

    // 5. Snapshot local de tenants asignados al usuario autenticado
    try {
      expoDb.execSync(`
        CREATE TABLE IF NOT EXISTS tb_user_tenant_local (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          userId TEXT NOT NULL,
          tenantId INTEGER NOT NULL,
          tenantSlug TEXT NOT NULL,
          tenantName TEXT NOT NULL,
          cantonId INTEGER,
          cantonSlug TEXT,
          cantonName TEXT,
          countryId INTEGER,
          isPrimary INTEGER NOT NULL DEFAULT 0,
          center_lng REAL,
          center_lat REAL,
          zoom INTEGER,
          bounds_sw_lng REAL,
          bounds_sw_lat REAL,
          bounds_ne_lng REAL,
          bounds_ne_lat REAL,
          boundary_geojson TEXT,
          boundaryVersion TEXT,
          mapVersion TEXT,
          canRegister INTEGER,
          canUpdate INTEGER,
          lastSyncedAt TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
      `);

      const assignmentCols = new Set(
        (expoDb.getAllSync('PRAGMA table_info(tb_user_tenant_local)') as any[]).map((c) => c.name)
      );
      const missingAssignmentCols = [
        { name: 'cantonId', def: 'INTEGER' },
        { name: 'cantonSlug', def: 'TEXT' },
        { name: 'cantonName', def: 'TEXT' },
        { name: 'countryId', def: 'INTEGER' },
        { name: 'isPrimary', def: 'INTEGER NOT NULL DEFAULT 0' },
        { name: 'center_lng', def: 'REAL' },
        { name: 'center_lat', def: 'REAL' },
        { name: 'zoom', def: 'INTEGER' },
        { name: 'bounds_sw_lng', def: 'REAL' },
        { name: 'bounds_sw_lat', def: 'REAL' },
        { name: 'bounds_ne_lng', def: 'REAL' },
        { name: 'bounds_ne_lat', def: 'REAL' },
        { name: 'boundary_geojson', def: 'TEXT' },
        { name: 'boundaryVersion', def: 'TEXT' },
        { name: 'mapVersion', def: 'TEXT' },
        { name: 'lastSyncedAt', def: `TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))` },
        // Permisos por asignación (API nov. 2026). NULL = sin dato → se trata como permitido.
        { name: 'canRegister', def: 'INTEGER' },
        { name: 'canUpdate', def: 'INTEGER' },
      ];
      for (const col of missingAssignmentCols) {
        if (assignmentCols.size > 0 && !assignmentCols.has(col.name)) {
          expoDb.execSync(`ALTER TABLE tb_user_tenant_local ADD COLUMN ${col.name} ${col.def};`);
        }
      }

      expoDb.execSync(`
        CREATE UNIQUE INDEX IF NOT EXISTS uk_user_tenant_local_user_tenant
          ON tb_user_tenant_local (userId, tenantId);
        CREATE INDEX IF NOT EXISTS idx_user_tenant_local_user
          ON tb_user_tenant_local (userId);
        CREATE INDEX IF NOT EXISTS idx_user_tenant_local_canton
          ON tb_user_tenant_local (cantonSlug);
      `);
    } catch (_e) { }
  } catch (_e) { }
};
