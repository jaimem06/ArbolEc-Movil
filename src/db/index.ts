import * as SQLite from 'expo-sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { DATABASE_NAME } from '@env';
import { runSchemaSyncMigrations } from './runtimeMigration';

export const expoDb = SQLite.openDatabaseSync(DATABASE_NAME || "arbolec.db");
export const db = drizzle(expoDb);

/**
 * Ejecuta las migraciones de esquema en tiempo de ejecución.
 * Esta función sincroniza automáticamente el esquema de la BD con las
 * definiciones de Drizzle, agregando columnas faltantes sin reinstalar la app.
 * 
 * Características:
 * - Detección automática de columnas faltantes
 * - Hash de esquema para evitar verificaciones innecesarias
 * - Seguro para llamar múltiples veces
 */
export const runRuntimeMigrations = (): void => {
  runSchemaSyncMigrations(expoDb);
};
