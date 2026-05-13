/**
 * Runtime Schema Synchronization System
 * 
 * Este módulo sincroniza automáticamente el esquema de la base de datos SQLite
 * con las definiciones de Drizzle sin necesidad de reinstalar la app.
 * 
 * Características:
 * - Detecta columnas faltantes comparando esquema Drizzle vs DB real
 * - Aplica ALTER TABLE ADD COLUMN solo para columnas nuevas
 * - Usa hash de esquema para evitar verificaciones innecesarias
 * - Soporta todas las tablas locales de la aplicación
 */

import * as SQLite from 'expo-sqlite';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import {
  tb_sitio_local,
  tb_arbol_local,
  tb_caracteristica_local,
  tb_inconveniente_local,
} from './schema/local_drafts';
import { tb_familia } from './schema/familia';
import { tb_especie } from './schema/especie';
import { tb_pseudonimo } from './schema/extras';
import { tb_public_tree_location_cache } from './schema/publicCache';

// Types
interface ColumnInfo {
  cid: number;
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

interface ExpectedColumn {
  name: string;
  sqlType: string;
}

interface SchemaDiff {
  tableName: string;
  missingColumns: ExpectedColumn[];
  shouldCreate?: boolean;
}

// All local tables that should be synchronized
const LOCAL_TABLES = [
  tb_sitio_local,
  tb_arbol_local,
  tb_caracteristica_local,
  tb_inconveniente_local,
  tb_familia,
  tb_especie,
  tb_pseudonimo,
  tb_public_tree_location_cache,
];

/**
 * Mapea los tipos de Drizzle a tipos SQLite
 */
const mapDrizzleTypeToSQLite = (drizzleType: string): string => {
  const typeMap: Record<string, string> = {
    'SQLiteText': 'TEXT',
    'SQLiteInteger': 'INTEGER',
    'SQLiteReal': 'REAL',
    'SQLiteBlob': 'BLOB',
    'real': 'REAL',
    'text': 'TEXT',
    'integer': 'INTEGER',
    'boolean': 'INTEGER',
  };

  // Buscar coincidencia parcial (case insensitive)
  const normalized = drizzleType.toLowerCase();
  for (const [key, value] of Object.entries(typeMap)) {
    if (normalized.includes(key.toLowerCase())) {
      return value;
    }
  }

  return 'TEXT'; // Default fallback
};

/**
 * Obtiene las columnas esperadas de una tabla Drizzle
 */
const getExpectedColumns = (table: any): ExpectedColumn[] => {
  const config = getTableConfig(table);
  const columns: ExpectedColumn[] = [];

  for (const column of config.columns) {
    columns.push({
      name: column.name,
      sqlType: mapDrizzleTypeToSQLite(column.columnType),
    });
  }

  return columns;
};

/**
 * Obtiene las columnas actuales de una tabla en la base de datos
 */
const getActualColumns = (db: SQLite.SQLiteDatabase, tableName: string): string[] => {
  try {
    const result = db.getAllSync<ColumnInfo>(`PRAGMA table_info(${tableName})`);
    return result.map(col => col.name);
  } catch (error) {
    console.warn(`[Schema Sync] Could not read table info for ${tableName}:`, error);
    return [];
  }
};

/**
 * Calcula las diferencias entre el esquema esperado y el actual
 */
const calculateSchemaDiff = (
  db: SQLite.SQLiteDatabase
): SchemaDiff[] => {
  const diffs: SchemaDiff[] = [];

  for (const table of LOCAL_TABLES) {
    const config = getTableConfig(table);
    const tableName = config.name;

    const expectedColumns = getExpectedColumns(table);
    const actualColumnNames = getActualColumns(db, tableName);

    // Si la tabla no existe, marcamos para creación
    if (actualColumnNames.length === 0) {
      diffs.push({
        tableName,
        missingColumns: expectedColumns,
        shouldCreate: true,
      });
      continue;
    }

    // Encontrar columnas que faltan
    const missingColumns = expectedColumns.filter(
      col => !actualColumnNames.includes(col.name)
    );

    if (missingColumns.length > 0) {
      diffs.push({
        tableName,
        missingColumns,
        shouldCreate: false,
      });
    }
  }

  return diffs;
};

/**
 * Aplica las columnas faltantes o crea tablas a la base de datos
 */
const applyMissingColumns = (
  db: SQLite.SQLiteDatabase,
  diffs: SchemaDiff[]
): number => {
  let actionsPerformed = 0;

  for (const diff of diffs) {
    if (diff.shouldCreate) {
      try {
        const columnsSql = diff.missingColumns
          .map(c => `${c.name} ${c.sqlType}${c.name.includes('Key') || c.name === 'id_f' || c.name === 'id_e' || c.name === 'id_ps' ? ' PRIMARY KEY' : ''}`)
          .join(', ');
        const sql = `CREATE TABLE IF NOT EXISTS ${diff.tableName} (${columnsSql})`;
        console.log(`[Schema Sync] Creating table: ${sql}`);
        db.execSync(sql);
        actionsPerformed++;
        console.log(`[Schema Sync] ✓ Created table ${diff.tableName}`);
      } catch (error) {
        console.error(`[Schema Sync] ✗ Failed to create table ${diff.tableName}:`, error);
      }
    } else {
      for (const column of diff.missingColumns) {
        try {
          const sql = `ALTER TABLE ${diff.tableName} ADD COLUMN ${column.name} ${column.sqlType}`;
          console.log(`[Schema Sync] Executing: ${sql}`);
          db.execSync(sql);
          actionsPerformed++;
          console.log(`[Schema Sync] ✓ Added column ${column.name} to ${diff.tableName}`);
        } catch (error: any) {
          if (error.message?.includes('duplicate column name')) {
            console.log(`[Schema Sync] Column ${column.name} already exists in ${diff.tableName}`);
          } else {
            console.error(`[Schema Sync] ✗ Failed to add column ${column.name} to ${diff.tableName}:`, error);
          }
        }
      }
    }
  }

  return actionsPerformed;
};

/**
 * Calcula un hash simple del esquema para detectar cambios
 */
const computeSchemaHash = (): string => {
  const schemaString = LOCAL_TABLES.map(table => {
    const columns = getExpectedColumns(table);
    const config = getTableConfig(table);
    return `${config.name}:${columns.map(c => `${c.name}:${c.sqlType}`).join(',')}`;
  }).join('|');

  // Simple hash function
  let hash = 0;
  for (let i = 0; i < schemaString.length; i++) {
    const char = schemaString.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }

  return hash.toString(16);
};

/**
 * Obtiene el hash de esquema almacenado en la base de datos
 */
const getStoredSchemaHash = (db: SQLite.SQLiteDatabase): string | null => {
  try {
    // Crear tabla de versión si no existe
    db.execSync(`
      CREATE TABLE IF NOT EXISTS _schema_version (
        id INTEGER PRIMARY KEY,
        hash TEXT NOT NULL,
        updated_at TEXT DEFAULT (datetime('now', 'localtime'))
      )
    `);

    const result = db.getAllSync<{ hash: string }>(
      'SELECT hash FROM _schema_version WHERE id = 1'
    );

    return result.length > 0 ? result[0].hash : null;
  } catch (error) {
    console.warn('[Schema Sync] Could not read schema version:', error);
    return null;
  }
};

/**
 * Guarda el hash de esquema actual en la base de datos
 */
const storeSchemaHash = (db: SQLite.SQLiteDatabase, hash: string): void => {
  try {
    db.execSync(`
      INSERT OR REPLACE INTO _schema_version (id, hash, updated_at)
      VALUES (1, '${hash}', datetime('now', 'localtime'))
    `);
  } catch (error) {
    console.warn('[Schema Sync] Could not store schema version:', error);
  }
};

/**
 * Función principal de sincronización de esquema.
 * Ejecutar al inicio de la aplicación.
 */
export const runSchemaSyncMigrations = (db: SQLite.SQLiteDatabase): void => {
  console.log('[Schema Sync] Starting schema synchronization...');

  try {
    // Calcular hash del esquema actual
    const currentHash = computeSchemaHash();
    const storedHash = getStoredSchemaHash(db);

    console.log(`[Schema Sync] Current schema hash: ${currentHash}`);
    console.log(`[Schema Sync] Stored schema hash: ${storedHash || 'none'}`);

    // Si el hash no cambió, no hay nada que hacer
    if (storedHash === currentHash) {
      console.log('[Schema Sync] Schema is up to date, no migrations needed');
      return;
    }

    console.log('[Schema Sync] Schema change detected, checking for missing columns...');

    // Calcular diferencias
    const diffs = calculateSchemaDiff(db);

    if (diffs.length === 0) {
      console.log('[Schema Sync] No missing columns found');
    } else {
      console.log(`[Schema Sync] Found ${diffs.reduce((acc, d) => acc + d.missingColumns.length, 0)} missing columns in ${diffs.length} tables`);

      // Aplicar migraciones
      const columnsAdded = applyMissingColumns(db, diffs);
      console.log(`[Schema Sync] Added ${columnsAdded} columns successfully`);
    }

    // Guardar nuevo hash
    storeSchemaHash(db, currentHash);
    console.log('[Schema Sync] Schema synchronization completed');

  } catch (error) {
    console.error('[Schema Sync] Error during schema synchronization:', error);
    // No lanzar error - permitir que la app continúe
  }
};
