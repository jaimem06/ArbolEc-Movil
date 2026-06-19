import { openDatabaseSync, type SQLiteDatabase } from "expo-sqlite";
import { drizzle } from "drizzle-orm/expo-sqlite";
import * as FileSystem from 'expo-file-system';
import { Asset } from 'expo-asset';

import * as schema from '../../db/schema';
import { seedDatabase } from './services/SeedService';

const DATABASE_NAME = "arbolec.db";

export let expoDb = openDatabaseSync(DATABASE_NAME);
export let db = drizzle(expoDb, { schema });

export function getDb() {
  return db;
}

// Repairs partial SQLite installs before catalog/tree sync touches these tables.
export const ensureOfflinePreparationSchema = (database: SQLiteDatabase = expoDb): void => {
  const schemaSql = `
      CREATE TABLE IF NOT EXISTS tb_familia (
        id_f INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        habilitado INTEGER DEFAULT 1,
        estado_validacion TEXT DEFAULT 'verificado'
      );

      CREATE TABLE IF NOT EXISTS tb_especie (
        id_e INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre_cientifico TEXT NOT NULL,
        clasificador TEXT,
        idFamilia INTEGER NOT NULL,
        habilitado INTEGER DEFAULT 1,
        estado_validacion TEXT DEFAULT 'verificado',
        FOREIGN KEY (idFamilia) REFERENCES tb_familia (id_f)
      );

      CREATE UNIQUE INDEX IF NOT EXISTS nombre_cientifico ON tb_especie (nombre_cientifico);
      CREATE INDEX IF NOT EXISTS idFamilia ON tb_especie (idFamilia);

      CREATE TABLE IF NOT EXISTS tb_pseudonimo (
        id_ps INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre_comun TEXT NOT NULL,
        idEspecie INTEGER NOT NULL,
        habilitado INTEGER DEFAULT 1,
        estado_validacion TEXT DEFAULT 'verificado',
        FOREIGN KEY (idEspecie) REFERENCES tb_especie (id_e)
      );

      CREATE INDEX IF NOT EXISTS idx_pseudonimo_idEspecie ON tb_pseudonimo (idEspecie);

      CREATE TABLE IF NOT EXISTS tb_categoria (
        id_ctg INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        habilitado INTEGER DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS tb_tipo_categoria (
        id_ctgT INTEGER PRIMARY KEY AUTOINCREMENT,
        idCategoria INTEGER NOT NULL,
        key TEXT,
        descripcion TEXT NOT NULL,
        enum TEXT,
        habilitado INTEGER DEFAULT 1,
        FOREIGN KEY (idCategoria) REFERENCES tb_categoria (id_ctg)
      );

      CREATE INDEX IF NOT EXISTS idx_tipo_categoria_idCategoria ON tb_tipo_categoria (idCategoria);

      CREATE TABLE IF NOT EXISTS tb_provincia (
        id_pv INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        idPais INTEGER NOT NULL DEFAULT 1,
        habilitado INTEGER NOT NULL DEFAULT 1
      );

      CREATE INDEX IF NOT EXISTS idx_provincia_idPais ON tb_provincia (idPais);

      CREATE TABLE IF NOT EXISTS tb_canton (
        id_ca INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        slug TEXT,
        idProvincia INTEGER NOT NULL,
        habilitado INTEGER NOT NULL DEFAULT 1,
        center_lng REAL,
        center_lat REAL,
        zoom INTEGER DEFAULT 12,
        bounds_sw_lng REAL,
        bounds_sw_lat REAL,
        bounds_ne_lng REAL,
        bounds_ne_lat REAL,
        boundary_geojson TEXT,
        FOREIGN KEY (idProvincia) REFERENCES tb_provincia (id_pv)
      );

      CREATE INDEX IF NOT EXISTS idx_canton_idProvincia ON tb_canton (idProvincia);
      CREATE INDEX IF NOT EXISTS idx_canton_slug ON tb_canton (slug);

      CREATE TABLE IF NOT EXISTS tb_canton_tenant (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        id_canton INTEGER NOT NULL,
        id_tenant INTEGER NOT NULL,
        orden INTEGER NOT NULL DEFAULT 0,
        es_principal INTEGER NOT NULL DEFAULT 0,
        habilitado INTEGER NOT NULL DEFAULT 1,
        fecha_registro TEXT,
        FOREIGN KEY (id_canton) REFERENCES tb_canton (id_ca)
      );

      CREATE INDEX IF NOT EXISTS idx_canton_tenant_canton ON tb_canton_tenant (id_canton);
      CREATE INDEX IF NOT EXISTS idx_canton_tenant_tenant ON tb_canton_tenant (id_tenant);

      CREATE TABLE IF NOT EXISTS tb_parroquia (
        id_pa INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        idCanton INTEGER NOT NULL,
        tipo TEXT,
        habilitado INTEGER DEFAULT 1,
        FOREIGN KEY (idCanton) REFERENCES tb_canton (id_ca)
      );

      CREATE INDEX IF NOT EXISTS fk_parroquia_canton ON tb_parroquia (idCanton);

      CREATE TABLE IF NOT EXISTS tb_tenant (
        id_t INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL,
        nombre TEXT NOT NULL,
        nombre_completo TEXT,
        codigo TEXT,
        center_lng REAL NOT NULL,
        center_lat REAL NOT NULL,
        zoom INTEGER DEFAULT 12,
        bounds_sw_lng REAL NOT NULL,
        bounds_sw_lat REAL NOT NULL,
        bounds_ne_lng REAL NOT NULL,
        bounds_ne_lat REAL NOT NULL,
        boundary_geojson TEXT,
        orden INTEGER DEFAULT 0,
        habilitado INTEGER DEFAULT 1,
        fecha_registro TEXT,
        fecha_actualizo TEXT
      );

      CREATE TABLE IF NOT EXISTS tb_sitio (
        id_s INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        habilitado INTEGER DEFAULT 1,
        estado_validacion TEXT DEFAULT 'verificado'
      );

      CREATE TABLE IF NOT EXISTS tb_tipo_sitio (
        id_ts INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        slug TEXT NOT NULL,
        prefijo TEXT,
        descripcion TEXT,
        icono TEXT,
        habilitado INTEGER DEFAULT 1,
        por_defecto INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS tb_tipo_zona (
        id_tz INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        slug TEXT NOT NULL,
        prefijo TEXT,
        descripcion TEXT,
        icono TEXT,
        habilitado INTEGER DEFAULT 1,
        por_defecto INTEGER DEFAULT 0,
        categoria TEXT,
        color TEXT DEFAULT '#9E9E9E'
      );

      CREATE TABLE IF NOT EXISTS tb_sitio_tenant (
        id_st INTEGER PRIMARY KEY AUTOINCREMENT,
        idSitio INTEGER NOT NULL,
        tenantId INTEGER NOT NULL,
        idTipoZona INTEGER NOT NULL,
        idTipoSitio INTEGER,
        acronimoSitio TEXT NOT NULL,
        habilitado INTEGER DEFAULT 1,
        FOREIGN KEY (idSitio) REFERENCES tb_sitio (id_s)
      );

      CREATE INDEX IF NOT EXISTS idx_sitio_tenant_tenant ON tb_sitio_tenant (tenantId);
      CREATE INDEX IF NOT EXISTS idx_sitio_tenant_sitio ON tb_sitio_tenant (idSitio);

      CREATE TABLE IF NOT EXISTS tb_sitio_seccion (
        id_ss INTEGER PRIMARY KEY AUTOINCREMENT,
        idSitioTenant INTEGER NOT NULL,
        codigo TEXT NOT NULL,
        acronimoSeccion TEXT NOT NULL,
        nombre TEXT,
        boundary_geojson TEXT,
        center_lng REAL,
        center_lat REAL,
        area_m2 REAL,
        fill_color TEXT DEFAULT '#3388ff',
        orden INTEGER DEFAULT 0,
        habilitado INTEGER DEFAULT 1,
        FOREIGN KEY (idSitioTenant) REFERENCES tb_sitio_tenant (id_st)
      );

      CREATE INDEX IF NOT EXISTS idx_sitio_seccion_sitio_tenant ON tb_sitio_seccion (idSitioTenant);

      CREATE TABLE IF NOT EXISTS tb_usuario (
        id_u TEXT PRIMARY KEY,
        nombre TEXT NOT NULL DEFAULT '',
        apellido TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        celular TEXT,
        contrasena TEXT NOT NULL DEFAULT '',
        estado_solicitud TEXT NOT NULL DEFAULT 'pendiente',
        habilitado INTEGER DEFAULT 0,
        fecha_registro INTEGER DEFAULT (strftime('%s', 'now')),
        fecha_actualizo INTEGER,
        foto TEXT,
        idTipoSolicitado TEXT,
        idRol TEXT NOT NULL DEFAULT '',
        tenantId INTEGER,
        aprobado_por TEXT
      );

      CREATE TABLE IF NOT EXISTS tb_arbol (
        idInterno INTEGER PRIMARY KEY AUTOINCREMENT,
        id_a TEXT NOT NULL,
        codigo TEXT,
        verificacionCodigo TEXT,
        codigoCorregido TEXT,
        colectorRegistro TEXT NOT NULL,
        idEspecie INTEGER NOT NULL,
        idSitioSeccion INTEGER NOT NULL,
        comentario TEXT,
        referencia_ubicacion TEXT,
        biomasaCalculada REAL,
        biomasaActualizadaEn TEXT,
        biomasaValida INTEGER DEFAULT 0,
        foto TEXT,
        idUsuarioHabilito TEXT NOT NULL,
        fechaRegistro INTEGER DEFAULT (strftime('%s', 'now')),
        habilitado INTEGER DEFAULT 1,
        vivo INTEGER DEFAULT 1,
        arbolVerificado INTEGER DEFAULT 0,
        estadoRegistro TEXT DEFAULT 'no_verificado',
        observacionesRevision TEXT,
        correccionAplicadaAt INTEGER,
        correccionAplicadaPor TEXT,
        fecha_actualizo INTEGER,
        reason_deleted TEXT,
        deleted_at TEXT,
        idAdminDeshabilito TEXT,
        tenantId INTEGER,
        idParroquia INTEGER,
        googleCode TEXT,
        googleCodeSuffix TEXT,
        codeMode TEXT DEFAULT 'PLUS_CODE',
        prioridadAtencion TEXT,
        FOREIGN KEY (idEspecie) REFERENCES tb_especie (id_e),
        FOREIGN KEY (idSitioSeccion) REFERENCES tb_sitio_seccion (id_ss)
      );

      CREATE UNIQUE INDEX IF NOT EXISTS id_a_UNIQUE ON tb_arbol (id_a);
      CREATE UNIQUE INDEX IF NOT EXISTS codigo_UNIQUE ON tb_arbol (codigo);
      CREATE INDEX IF NOT EXISTS idx_arbol_idEspecie ON tb_arbol (idEspecie);
      CREATE INDEX IF NOT EXISTS idx_arbol_idSitioSeccion ON tb_arbol (idSitioSeccion);
      CREATE INDEX IF NOT EXISTS idx_arbol_tenant_habilitado ON tb_arbol (tenantId, habilitado);
      CREATE INDEX IF NOT EXISTS idx_arbol_tenant_estado ON tb_arbol (tenantId, estadoRegistro);

      CREATE TABLE IF NOT EXISTS tb_meta_caracteristica (
        id_mc INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT NOT NULL,
        nombre TEXT NOT NULL,
        tipo_dato TEXT NOT NULL,
        u_medida TEXT,
        habilitado INTEGER DEFAULT 1
      );

      CREATE UNIQUE INDEX IF NOT EXISTS key ON tb_meta_caracteristica (key);

      CREATE TABLE IF NOT EXISTS tb_caracteristica (
        id_c INTEGER PRIMARY KEY AUTOINCREMENT,
        idArbol TEXT NOT NULL,
        idMetaCaracteristica INTEGER NOT NULL,
        valor TEXT NOT NULL,
        colectorRegistro TEXT,
        fecha_registro INTEGER DEFAULT (strftime('%s', 'now')),
        verificado INTEGER DEFAULT 0,
        idUsuarioVerifico TEXT,
        habilitado INTEGER DEFAULT 1,
        FOREIGN KEY (idArbol) REFERENCES tb_arbol (id_a),
        FOREIGN KEY (idMetaCaracteristica) REFERENCES tb_meta_caracteristica (id_mc)
      );

      CREATE INDEX IF NOT EXISTS idx_caracteristica_idArbol ON tb_caracteristica (idArbol);
      CREATE INDEX IF NOT EXISTS idx_caracteristica_meta ON tb_caracteristica (idMetaCaracteristica);
      CREATE INDEX IF NOT EXISTS idx_caracteristica_arbol_meta_habilitado
        ON tb_caracteristica (idArbol, idMetaCaracteristica, habilitado);

      CREATE TABLE IF NOT EXISTS tb_inconveniente (
        id_i INTEGER PRIMARY KEY AUTOINCREMENT,
        idArbol TEXT NOT NULL,
        idTipoCategoria INTEGER NOT NULL,
        inforExtra TEXT,
        fecha_registro INTEGER DEFAULT (strftime('%s', 'now')),
        habilitado INTEGER DEFAULT 1,
        FOREIGN KEY (idArbol) REFERENCES tb_arbol (id_a),
        FOREIGN KEY (idTipoCategoria) REFERENCES tb_tipo_categoria (id_ctgT)
      );

      CREATE INDEX IF NOT EXISTS idx_inconveniente_idArbol ON tb_inconveniente (idArbol);
      CREATE INDEX IF NOT EXISTS idx_inconveniente_idTipoCategoria ON tb_inconveniente (idTipoCategoria);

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

      CREATE UNIQUE INDEX IF NOT EXISTS uk_user_tenant_local_user_tenant
        ON tb_user_tenant_local (userId, tenantId);
      CREATE INDEX IF NOT EXISTS idx_user_tenant_local_user ON tb_user_tenant_local (userId);
      CREATE INDEX IF NOT EXISTS idx_user_tenant_local_canton ON tb_user_tenant_local (cantonSlug);

      CREATE TABLE IF NOT EXISTS tb_arbol_detalle_local (
        id_a TEXT PRIMARY KEY,
        tenantId INTEGER,
        detalleForm TEXT NOT NULL,
        photoUris TEXT,
        photosLoaded INTEGER DEFAULT 0,
        detailComplete INTEGER DEFAULT 0,
        detailUpdatedAt INTEGER,
        fetchedAt INTEGER
      );

      CREATE INDEX IF NOT EXISTS idx_arbol_detalle_local_tenant ON tb_arbol_detalle_local (tenantId);

      CREATE TABLE IF NOT EXISTS tb_tree_status_change_local (
        treeId TEXT PRIMARY KEY,
        tenantId INTEGER,
        action TEXT NOT NULL,
        reason TEXT,
        createdAt INTEGER
      );

      CREATE INDEX IF NOT EXISTS idx_tree_status_change_tenant ON tb_tree_status_change_local (tenantId);

      CREATE TABLE IF NOT EXISTS tb_arbol_sync_skip (
        id_a TEXT PRIMARY KEY,
        tenantId INTEGER,
        idEspecie INTEGER,
        idSitioSeccion INTEGER,
        reason TEXT NOT NULL,
        detectedAt INTEGER
      );

      CREATE INDEX IF NOT EXISTS idx_arbol_sync_skip_tenant ON tb_arbol_sync_skip (tenantId);
      CREATE INDEX IF NOT EXISTS idx_arbol_sync_skip_reason ON tb_arbol_sync_skip (reason);
    `;

  let failedStatements = 0;
  for (const statement of schemaSql.split(';').map((item) => item.trim()).filter(Boolean)) {
    try {
      database.execSync(`${statement};`);
    } catch {
      failedStatements += 1;
    }
  }

  if (failedStatements > 0) {
    console.warn(`[Database] ${failedStatements} sentencia(s) del guard offline no se pudieron aplicar.`);
  }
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
      await asset.downloadAsync();

      if (!asset.localUri) {
        throw new Error("Failed to download database asset: localUri is null");
      }

      await FileSystem.copyAsync({
        from: asset.localUri,
        to: dbPath,
      });
    } catch (error) {
      console.error("Error copying database asset:", error);
    }
  }

  // Always open a fresh connection after the file is confirmed in place
  expoDb = openDatabaseSync(DATABASE_NAME);
  db = drizzle(expoDb, { schema });

  try {
    expoDb.execSync("PRAGMA foreign_keys = ON;");
    ensureOfflinePreparationSchema(expoDb);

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
    ensureOfflinePreparationSchema(expoDb);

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
      ensureColumns('tb_sitio', validationStateColumn);
    } catch (error) {
      console.warn('No se pudo alinear columnas de estado de validación:', error);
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
        idTipoZona INTEGER,
        idTipoSitio INTEGER,
        habilitado INTEGER DEFAULT 1
      );
    `);

    try {
      const sitioLocalCols = new Set(
        (expoDb.getAllSync('PRAGMA table_info(tb_sitio_local)') as any[]).map(c => c.name)
      );
      const missingSitioLocalColumns = [
        { name: 'idTipoZona', def: 'INTEGER' },
        { name: 'idTipoSitio', def: 'INTEGER' },
      ];
      for (const col of missingSitioLocalColumns) {
        if (!sitioLocalCols.has(col.name)) {
          expoDb.execSync(`ALTER TABLE tb_sitio_local ADD COLUMN ${col.name} ${col.def};`);
        }
      }
    } catch (_e) { }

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
        codigoTemporal TEXT,
        codigoFinal TEXT,
        googleCode TEXT,
        googleCodeSuffix TEXT,
        codeMode TEXT DEFAULT 'PLUS_CODE',
        tenantId INTEGER,
        remoteTreeId TEXT,
        syncStatus TEXT DEFAULT 'pending_full',
        codigoAnterior TEXT,
        duracionRegistroSeg INTEGER,
        syncedPhotoUris TEXT,
        photoOnlyUpdate INTEGER DEFAULT 0,
        fromCorrection INTEGER DEFAULT 0,
        adoptedForEdit INTEGER DEFAULT 0,
        correccionGuardadaAt TEXT,
        correccionObsSnapshot TEXT,
        correccionRealizada INTEGER DEFAULT 0,
        estadoRegistro TEXT DEFAULT 'no_verificado',
        observacionesRevision TEXT,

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
        { name: 'codigoTemporal', def: 'TEXT' },
        { name: 'codigoFinal', def: 'TEXT' },
        { name: 'googleCode', def: 'TEXT' },
        { name: 'googleCodeSuffix', def: 'TEXT' },
        { name: 'codeMode', def: `TEXT DEFAULT 'PLUS_CODE'` },
        { name: 'tenantId', def: 'INTEGER' },
        { name: 'remoteTreeId', def: 'TEXT' },
        { name: 'syncStatus', def: `TEXT DEFAULT 'pending_full'` },
        { name: 'codigoAnterior', def: 'TEXT' },
        { name: 'duracionRegistroSeg', def: 'INTEGER' },
        { name: 'syncedPhotoUris', def: 'TEXT' },
        { name: 'photoOnlyUpdate', def: 'INTEGER DEFAULT 0' },
        { name: 'fromCorrection', def: 'INTEGER DEFAULT 0' },
        { name: 'adoptedForEdit', def: 'INTEGER DEFAULT 0' },
        { name: 'correccionGuardadaAt', def: 'TEXT' },
        { name: 'correccionObsSnapshot', def: 'TEXT' },
        { name: 'correccionRealizada', def: 'INTEGER DEFAULT 0' },
        { name: 'estadoRegistro', def: `TEXT DEFAULT 'no_verificado'` },
        { name: 'observacionesRevision', def: 'TEXT' },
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
      CREATE INDEX IF NOT EXISTS idx_arbol_local_tenant_status ON tb_arbol_local (tenantId, syncStatus);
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
        const cEmpty = expoDb.getFirstSync<{ c: number }>(
          'SELECT COUNT(*) as c FROM tb_caracteristica_local'
        );
        if ((cEmpty?.c ?? 0) === 0) {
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
          // Tabla con datos: ALTER TABLE preserva todo. Registros legacy quedan con
          // contenido = '' y requerirán re-edición o sync manual.
          expoDb.execSync(
            `ALTER TABLE tb_caracteristica_local ADD COLUMN contenido TEXT NOT NULL DEFAULT '';`
          );
          console.warn(
            '[initializeDatabase] tb_caracteristica_local: columna contenido agregada con ALTER TABLE — registros legacy quedan con contenido vacío'
          );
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
        const iEmpty = expoDb.getFirstSync<{ c: number }>(
          'SELECT COUNT(*) as c FROM tb_inconveniente_local'
        );
        if ((iEmpty?.c ?? 0) === 0) {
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
          // Tabla con datos: ALTER TABLE preserva todo. Registros legacy quedan con
          // contenido = '' y requerirán re-edición o sync manual.
          expoDb.execSync(
            `ALTER TABLE tb_inconveniente_local ADD COLUMN contenido TEXT NOT NULL DEFAULT '';`
          );
          console.warn(
            '[initializeDatabase] tb_inconveniente_local: columna contenido agregada con ALTER TABLE — registros legacy quedan con contenido vacío'
          );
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
