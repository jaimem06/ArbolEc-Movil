import { openDatabaseSync } from "expo-sqlite";
import { drizzle } from "drizzle-orm/expo-sqlite";
import * as FileSystem from 'expo-file-system';
import { Asset } from 'expo-asset';

import * as schema from '../../db/schema';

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
        
        FOREIGN KEY (idSitio) REFERENCES tb_sitio_local (id_s)
      );
    `);

    // Migration: Add fechaSincronizacion if it doesn't exist
    try {
      const columns = expoDb.getAllSync('PRAGMA table_info(tb_arbol_local)');
      const hasFechaSync = (columns as any[]).some(col => col.name === 'fechaSincronizacion');
      if (!hasFechaSync) {
        expoDb.execSync(`ALTER TABLE tb_arbol_local ADD COLUMN fechaSincronizacion TEXT;`);
      }
    } catch (e) {
      console.warn("Error checking/migrating tb_arbol_local:", e);
    }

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
        console.warn('Legacy schema detected in tb_caracteristica_local. Recreating table to JSON format.');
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
    } catch (e) {
      console.warn('Error checking/migrating tb_caracteristica_local:', e);
    }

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
        console.warn('Legacy schema detected in tb_inconveniente_local. Recreating table to JSON format.');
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
    } catch (e) {
      console.warn('Error checking/migrating tb_inconveniente_local:', e);
    }
  } catch (e) {
    console.error("Error creating local tables:", e);
  }
};