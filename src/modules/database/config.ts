import { openDatabaseSync } from "expo-sqlite";
import { drizzle } from "drizzle-orm/expo-sqlite";
import * as FileSystem from 'expo-file-system';
import { Asset } from 'expo-asset';

import * as schema from '../../db/schema';
import { seedDatabase } from './services/SeedService';

const DATABASE_NAME = "arbolec.db";

export let expoDb = openDatabaseSync(DATABASE_NAME);
export let db = drizzle(expoDb, { schema });

export const initializeDatabase = async () => {
  const dbDir = FileSystem.documentDirectory + 'SQLite';
  if (!(await FileSystem.getInfoAsync(dbDir)).exists) {
    await FileSystem.makeDirectoryAsync(dbDir);
  }
  const dbPath = dbDir + '/' + DATABASE_NAME;
  const fileInfo = await FileSystem.getInfoAsync(dbPath);

  if (!fileInfo.exists || fileInfo.size < 100 * 1024) {
    try {
      expoDb.closeSync();

      const asset = Asset.fromModule(require('../../../assets/arbolec.db'));
      await asset.downloadAsync();

      if (!asset.localUri) {
        throw new Error("Failed to download database asset: localUri is null");
      }

      await FileSystem.copyAsync({
        from: asset.localUri,
        to: dbPath,
      });

      expoDb = openDatabaseSync(DATABASE_NAME);
      db = drizzle(expoDb);
    } catch (error) {
      console.error("Error copying database:", error);
      try { expoDb = openDatabaseSync(DATABASE_NAME); db = drizzle(expoDb); } catch (e) { }
    }
  }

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
      }
    } catch (_e) { }
  } catch (_e) { }
};