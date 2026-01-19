import { openDatabaseSync } from "expo-sqlite";
import { drizzle } from "drizzle-orm/expo-sqlite";
import * as FileSystem from 'expo-file-system';
import { Asset } from 'expo-asset';

const DATABASE_NAME = "arbolec.db";

export let expoDb = openDatabaseSync(DATABASE_NAME);
export let db = drizzle(expoDb);

export const initializeDatabase = async () => {
  const dbDir = FileSystem.documentDirectory + 'SQLite';
  if (!(await FileSystem.getInfoAsync(dbDir)).exists) {
    await FileSystem.makeDirectoryAsync(dbDir);
  }
  const dbPath = dbDir + '/' + DATABASE_NAME;
  const fileInfo = await FileSystem.getInfoAsync(dbPath);

  // Initialize pre-populated database if needed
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

  // Ensure local tables exist (Migration for local drafts)
  try {
    expoDb.execSync(`
      CREATE TABLE IF NOT EXISTS tb_arbol_local (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        parroquia TEXT NOT NULL,
        tipoSitio TEXT NOT NULL,
        sitio TEXT NOT NULL,
        seccion TEXT,
        acronimo TEXT,
        lat TEXT NOT NULL,
        lng TEXT NOT NULL,
        altitud TEXT,
        photoUris TEXT,
        familia TEXT NOT NULL,
        especie TEXT NOT NULL,
        nombreComun TEXT NOT NULL,
        colector TEXT NOT NULL,
        comentario TEXT,
        estadoActual TEXT DEFAULT 'Vivo' NOT NULL,
        estadoRegistro TEXT DEFAULT 'No verificado' NOT NULL,
        alturaTotal TEXT NOT NULL,
        alturaComercial TEXT NOT NULL,
        diametro TEXT NOT NULL,
        copaNS TEXT NOT NULL,
        copaEO TEXT NOT NULL,
        follaje TEXT NOT NULL,
        madurez TEXT NOT NULL,
        floracion TEXT NOT NULL,
        fructificacion TEXT NOT NULL,
        rectitud TEXT NOT NULL,
        espacioCrec TEXT NOT NULL,
        fitosanitario_raiz TEXT,
        fitosanitario_fuste TEXT,
        fitosanitario_corteza TEXT,
        fitosanitario_ramas TEXT,
        fitosanitario_hojas TEXT,
        fitosanitario_cima TEXT,
        fitosanitario_copa TEXT,
        tipoEnfermedad TEXT,
        enfermedades TEXT,
        ubicEnfermedades TEXT,
        plagas TEXT,
        ubicPlagas TEXT,
        problemasFisicos TEXT,
        riesgos_caida TEXT,
        riesgos_construcciones TEXT,
        riesgos_circulacion TEXT,
        riesgos_redesAereas TEXT,
        riesgos_danoRaices TEXT,
        riesgos_otros TEXT,
        acciones TEXT,
        fechaRegistro INTEGER DEFAULT (strftime('%s', 'now'))
      );
    `);
  } catch (e) {
    console.error("Error creating local tables:", e);
  }
};