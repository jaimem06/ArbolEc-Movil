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

  // If DB doesn't exist or is smaller than 100KB (likely empty), overwrite it
  if (!fileInfo.exists || fileInfo.size < 100 * 1024) {
    console.log("✉︎ Inicializando base de datos pre-poblada...");
    try {
      // Close existing connection to allow overwrite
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

      // Re-open connection
      expoDb = openDatabaseSync(DATABASE_NAME);
      db = drizzle(expoDb);
      console.log("✔ Base de datos copiada exitosamente.");
    } catch (error) {
      console.error("❌ Error copiando base de datos:", error);
      // Attempt to re-open if copy failed
      try { expoDb = openDatabaseSync(DATABASE_NAME); db = drizzle(expoDb); } catch (e) { }
    }
  }
};