import { openDatabaseSync } from "expo-sqlite";
import { drizzle } from "drizzle-orm/expo-sqlite";
import * as FileSystem from 'expo-file-system/legacy';
import { Asset } from 'expo-asset';

import * as schema from '../../db/schema';
import { seedDatabase } from './services/SeedService';

const DATABASE_NAME = "arbolec.db";

export let expoDb = openDatabaseSync(DATABASE_NAME);
export let db = drizzle(expoDb, { schema });

export function getDb() {
  return db;
}

export const refreshDatabaseConnection = () => {
  try { expoDb.closeSync(); } catch (_) {}
  expoDb = openDatabaseSync(DATABASE_NAME);
  expoDb.execSync("PRAGMA foreign_keys = ON;");
  db = drizzle(expoDb, { schema });
};

export const initializeDatabase = async () => {
  const dbDir = FileSystem.documentDirectory + 'SQLite';
  if (!(await FileSystem.getInfoAsync(dbDir)).exists) {
    await FileSystem.makeDirectoryAsync(dbDir);
  }
  const dbPath = dbDir + '/' + DATABASE_NAME;
  const fileInfo = await FileSystem.getInfoAsync(dbPath);

  // Close the module-load connection before any file operations.
  // On Android with the new architecture, the module-load handle may be invalid.
  // Always reopen inside this async function where the native bridge is fully ready.
  try { expoDb.closeSync(); } catch (_) {}

  if (!fileInfo.exists || fileInfo.size < 100 * 1024) {
    try {
      const asset = Asset.fromModule(require('../../../assets/arbolec.db'));
      
      // En Android producción, los assets empaquetados están en asset:// y localUri es null.
      // FileSystem.downloadAsync maneja correctamente tanto URLs como asset:// URIs.
      await FileSystem.downloadAsync(asset.uri, dbPath);
    } catch (error) {
      console.error("Error copying database asset:", error);
    }
  }

  // Always open a fresh connection after the file is confirmed in place
  expoDb = openDatabaseSync(DATABASE_NAME);
  db = drizzle(expoDb, { schema });

  try {
    expoDb.execSync("PRAGMA foreign_keys = ON;");

    // Migration: detectar esquema antiguo (idSitio sin idSitioSeccion) y forzar re-seed
    try {
      const arbolCols = expoDb.getAllSync('PRAGMA table_info(tb_arbol)') as any[];
      const colNames = new Set(arbolCols.map((c: any) => c.name));
      const needsReseed = colNames.size > 0 && colNames.has('idSitio') && !colNames.has('idSitioSeccion');
      if (needsReseed) {
        const mainTables = [
          'tb_servicio_ecosistemico', 'tb_inconveniente', 'tb_caracteristica', 'tb_tree_photos',
          'tb_arbol', 'tb_sitio_seccion', 'tb_sitio_tenant', 'tb_canton_tenant',
          'tb_sitio', 'tb_tipo_sitio', 'tb_tipo_zona', 'tb_tenant',
          'tb_descripcion_especie', 'tb_formula', 'tb_pseudonimo', 'tb_especie', 'tb_familia',
          'tb_tipo_categoria', 'tb_categoria', 'tb_meta_caracteristica', 'tb_grupo_medicion',
          'tb_conservacion_uicn', 'tb_procedencia', 'tb_habito_crecimiento',
          'tb_parroquia', 'tb_canton', 'tb_provincia',
          'tb_rol', 'tb_tipo_solicitado',
        ];
        expoDb.execSync('PRAGMA foreign_keys = OFF;');
        for (const t of mainTables) {
          expoDb.execSync(`DROP TABLE IF EXISTS ${t};`);
        }
        expoDb.execSync('PRAGMA foreign_keys = ON;');
      }
    } catch (_e) { }

    // Seed de datos iniciales (se ejecuta si tb_arbol no existe o está vacía)
    await seedDatabase(expoDb);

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

    // Asegura el catálogo base de metacaracterísticas en instalaciones existentes.
    // tb_meta_caracteristica es un catálogo GLOBAL: si la tabla quedó vacía/parcial (p.ej.
    // ensureOfflinePreparationSchema la creó vacía y seedDatabase se saltó el seed porque
    // tb_arbol ya tenía filas), el sync de árboles aborta con
    // "Sync incompleto: faltan tb_meta_caracteristica [2, 3, 5, 6]". Sembrar todo el catálogo
    // 1–18 con INSERT OR IGNORE auto-sana esos dispositivos sin tocar filas existentes.
    // Valores idénticos al seed (src/assets/bd/data_sqlite.sql).
    try {
      expoDb.execSync(`
        INSERT OR IGNORE INTO tb_meta_caracteristica
          (id_mc, key, nombre, tipo_dato, u_medida, habilitado)
        VALUES
          (1, 'altitud', 'Altitud', 'decimal', 'm.s.n.m.', 1),
          (2, 'longX', 'Longitud', 'texto', 'grados decimales', 1),
          (3, 'latY', 'Latitud', 'texto', 'grados decimales', 1),
          (4, 'cap', 'Circunferencia de fuste', 'decimal', 'cm', 1),
          (5, 'dap', 'Diámetro', 'decimal', 'cm', 1),
          (6, 'ht', 'Altura total', 'decimal', 'm', 1),
          (7, 'hc', 'Altura comercial', 'decimal', 'm', 1),
          (8, 'copaNS', 'Tam. de copa (Norte-Sur)', 'decimal', 'm', 1),
          (9, 'copaEW', 'Tam. de copa (Este-Oeste)', 'decimal', 'm', 1),
          (10, 'follaje', 'Follaje o porcentaje de hojas', 'entero', '%', 1),
          (11, 'madurez', 'Estado de maduréz', 'texto', 'Adulto, Joven, Viejo', 1),
          (12, 'floracion', 'Floración', 'texto', 'Iniciando floración, En floración, Terminando floración, Sin floración', 1),
          (13, 'fructificacion', 'Fructificación', 'texto', 'Iniciando fructificación, En fructificación, Terminando fructificación, Sin fructificación', 1),
          (14, 'fusteRectitud', 'Rectitud de fuste', 'texto', 'Recto, Inclinado, Muy inclinado, Torcido', 1),
          (15, 'espaciamiento', 'Espacio de crecimiento', 'texto', 'Amplio, Estrecho, Moderado', 1),
          (16, 'bifurcaciones', 'Bifurcaciones', 'entero', 'nro', 1),
          (17, 'inclArbol', 'Inclinación de Arbol', 'decimal', 'grados decimales', 1),
          (18, 'compInclArbol', 'Compensación de inclinación', 'decimal', 'm', 1);
      `);
    } catch (error) {
      console.warn('No se pudieron asegurar metacaracterísticas de medición:', error);
    }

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
          mapVersion TEXT,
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
        { name: 'mapVersion', def: 'TEXT' },
        { name: 'lastSyncedAt', def: `TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))` },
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
