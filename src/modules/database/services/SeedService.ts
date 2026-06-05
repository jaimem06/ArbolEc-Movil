import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { SQLiteDatabase } from 'expo-sqlite';

/**
 * Siembra la base de datos con datos iniciales desde data_sqlite.sql.
 * Solo siembra si tb_arbol no existe o está vacía.
 */
export const seedDatabase = async (expoDb: SQLiteDatabase): Promise<void> => {
  try {
    // Verificar si ya hay datos
    let shouldSeed = true;
    try {
      const result = expoDb.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM tb_arbol');
      if (result && result.count > 0) {
        shouldSeed = false;
      }
    } catch (_tableError) {
      // tb_arbol no existe (fue eliminada por migración) → continuar con el seed
      shouldSeed = true;
    }

    if (!shouldSeed) {
      return;
    }

    const sqlAsset = Asset.fromModule(require('../../../assets/bd/data_sqlite.sql'));
    let localUri = sqlAsset.localUri;

    // En producción (Android), los assets locales empaquetados pueden no tener localUri 
    // inmediato. Lo descargamos a un archivo temporal para poder leerlo como string.
    if (!localUri) {
      const tempPath = FileSystem.cacheDirectory + 'data_sqlite.sql';
      await FileSystem.downloadAsync(sqlAsset.uri, tempPath);
      localUri = tempPath;
    }

    const sqlContent = await FileSystem.readAsStringAsync(localUri);

    // Ejecutar en una sola transacción para mayor velocidad
    // El SQL generado tiene un INSERT por fila (no multi-fila), lo que evita
    // problemas con límites de tamaño de sentencia en SQLite
    expoDb.execSync('BEGIN TRANSACTION;');
    try {
      await expoDb.execAsync(sqlContent);
      expoDb.execSync('COMMIT;');
    } catch (innerErr: any) {
      expoDb.execSync('ROLLBACK;');
      throw innerErr;
    }
  } catch (error) {
    console.error('[SeedService] Error seeding database:', error);
  }
};
