import * as SQLite from 'expo-sqlite';
import { runSchemaSyncMigrations } from './runtimeMigration';

/**
 * Ejecuta las migraciones de esquema en tiempo de ejecución.
 * Esta función sincroniza automáticamente el esquema de la BD con las
 * definiciones de Drizzle, agregando columnas faltantes sin reinstalar la app.
 * 
 * @param expoDb Instancia activa de la base de datos SQLite.
 * 
 * Características:
 * - Detección automática de columnas faltantes
 * - Hash de esquema para evitar verificaciones innecesarias
 * - Seguro para llamar múltiples veces
 */
export const runRuntimeMigrations = (expoDb: SQLite.SQLiteDatabase): void => {
  runSchemaSyncMigrations(expoDb);
};
