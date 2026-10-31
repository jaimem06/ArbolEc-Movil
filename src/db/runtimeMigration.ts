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
 * - Crea desde cero todas las tablas que la app consulta: el APK ya no trae base ni seed
 */

import * as SQLite from 'expo-sqlite';
import { is, SQL } from 'drizzle-orm';
import { getTableConfig, SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';
import {
  tb_sitio_local,
  tb_arbol_local,
  tb_arbol_detalle_local,
  tb_caracteristica_local,
  tb_inconveniente_local,
  tb_tree_status_change_local,
} from './schema/local_drafts';
import {
  tb_sitio,
  tb_tipo_sitio,
  tb_tipo_zona,
  tb_sitio_tenant,
  tb_sitio_seccion,
} from './schema/sitio';
import { tb_arbol } from './schema/arbol';
import { tb_caracteristica, tb_meta_caracteristica } from './schema/caracteristica';
import { tb_categoria, tb_tipo_categoria } from './schema/categorias';
import { tb_especie } from './schema/especie';
import { tb_inconveniente, tb_pseudonimo } from './schema/extras';
import { tb_familia } from './schema/familia';
import { tb_canton, tb_canton_tenant, tb_parroquia, tb_provincia } from './schema/geografia';
import { tb_public_tree_location_cache } from './schema/publicCache';
import { tb_arbol_sync_skip } from './schema/syncSkip';
import { tb_tenant } from './schema/usuario';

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
  isPrimary?: boolean;
  notNull?: boolean;
  defaultSql?: string | null;
}

interface SchemaDiff {
  tableName: string;
  missingColumns: ExpectedColumn[];
}

interface SchemaInspection {
  diffs: SchemaDiff[];
  createdTables: number;
  failedTables: number;
}

interface ApplyResult {
  columnsAdded: number;
  failures: number;
}

// Todas las tablas que la app consulta: el esquema nace aquí, no en un archivo empaquetado.
// tb_user_tenant_local sigue en src/modules/database/config.ts.
const SCHEMA_TABLES = [
  tb_sitio_local,
  tb_arbol_local,
  tb_arbol_detalle_local,
  tb_caracteristica_local,
  tb_inconveniente_local,
  tb_tree_status_change_local,
  tb_sitio,
  tb_tipo_sitio,
  tb_tipo_zona,
  tb_sitio_tenant,
  tb_sitio_seccion,
  tb_arbol,
  tb_caracteristica,
  tb_inconveniente,
  tb_arbol_sync_skip,
  tb_familia,
  tb_especie,
  tb_pseudonimo,
  tb_categoria,
  tb_tipo_categoria,
  tb_meta_caracteristica,
  tb_tenant,
  tb_canton_tenant,
  tb_canton,
  tb_provincia,
  tb_parroquia,
  tb_public_tree_location_cache,
];

const sqlDialect = new SQLiteSyncDialect();

/**
 * Mapea los tipos de Drizzle a tipos SQLite
 */
const mapDrizzleTypeToSQLite = (drizzleType: string): string => {
  const typeMap: Record<string, string> = {
    'SQLiteText': 'TEXT',
    'SQLiteInteger': 'INTEGER',
    // boolean y timestamp se respaldan en INTEGER. Sin esta entrada caían al fallback TEXT y se
    // creaban columnas con afinidad TEXT: el booleano (0/1) se guardaba como texto '0'/'1' y
    // COALESCE(col,0)=0 (TEXT vs INTEGER) nunca daba true, dejando "Mis Registros" vacío.
    'SQLiteBoolean': 'INTEGER',
    'SQLiteTimestamp': 'INTEGER',
    'SQLiteReal': 'REAL',
    'SQLiteBlob': 'BLOB',
  };

  // Buscar coincidencia parcial
  for (const [key, value] of Object.entries(typeMap)) {
    if (drizzleType.includes(key)) {
      return value;
    }
  }

  return 'TEXT'; // Default fallback
};

/**
 * Traduce el default de una columna Drizzle a SQL. Una tabla creada sin él deja NULL donde las
 * consultas esperan valor (p. ej. tb_tipo_zona.color o tb_arbol.codeMode).
 */
const toDefaultSql = (columnDefault: unknown): string | null => {
  if (is(columnDefault, SQL)) return `(${sqlDialect.sqlToQuery(columnDefault).sql})`;
  if (typeof columnDefault === 'boolean') return columnDefault ? '1' : '0';
  if (typeof columnDefault === 'number') return String(columnDefault);
  if (typeof columnDefault === 'string') return `'${columnDefault.replace(/'/g, "''")}'`;
  return null;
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
      isPrimary: !!column.primary,
      notNull: !!column.notNull,
      defaultSql: toDefaultSql(column.default),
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
): SchemaInspection => {
  const diffs: SchemaDiff[] = [];
  let createdTables = 0;
  let failedTables = 0;

  for (const table of SCHEMA_TABLES) {
    const config = getTableConfig(table);
    const tableName = config.name;

    const expectedColumns = getExpectedColumns(table);
    const actualColumnNames = getActualColumns(db, tableName);

    // Si la tabla no existe, la creamos automáticamente en base al esquema Drizzle
    if (actualColumnNames.length === 0) {
      console.log(`[Schema Sync] Table ${tableName} not found, creating it...`);
      try {
        const createCols = expectedColumns.map(c => {
          let def = `${c.name} ${c.sqlType}`;
          if (c.isPrimary) def += ' PRIMARY KEY';
          if (c.notNull) def += ' NOT NULL';
          if (c.defaultSql) def += ` DEFAULT ${c.defaultSql}`;
          return def;
        }).join(', ');
        const sql = `CREATE TABLE IF NOT EXISTS ${tableName} (${createCols})`;
        console.log(`[Schema Sync] Executing: ${sql}`);
        db.execSync(sql);
        console.log(`[Schema Sync] ✓ Created table ${tableName}`);
        createdTables++;
      } catch (e) {
        failedTables++;
        console.error(`[Schema Sync] ✗ Failed to create table ${tableName}`, e);
      }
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
      });
    }
  }

  return { diffs, createdTables, failedTables };
};

/**
 * Aplica las columnas faltantes a la base de datos
 */
const applyMissingColumns = (
  db: SQLite.SQLiteDatabase,
  diffs: SchemaDiff[]
): ApplyResult => {
  let columnsAdded = 0;
  let failures = 0;

  for (const diff of diffs) {
    for (const column of diff.missingColumns) {
      try {
        const sql = `ALTER TABLE ${diff.tableName} ADD COLUMN ${column.name} ${column.sqlType}`;
        console.log(`[Schema Sync] Executing: ${sql}`);
        db.execSync(sql);
        columnsAdded++;
        console.log(`[Schema Sync] ✓ Added column ${column.name} to ${diff.tableName}`);
      } catch (error: any) {
        // Si la columna ya existe (race condition), ignorar
        if (error.message?.includes('duplicate column name')) {
          console.log(`[Schema Sync] Column ${column.name} already exists in ${diff.tableName}`);
        } else {
          failures++;
          console.error(`[Schema Sync] ✗ Failed to add column ${column.name} to ${diff.tableName}:`, error);
        }
      }
    }
  }

  return { columnsAdded, failures };
};

/**
 * Calcula un hash simple del esquema para detectar cambios
 */
/**
 * Materializa TODOS los índices declarados en el schema Drizzle (`index()` / `uniqueIndex()`) con
 * CREATE INDEX IF NOT EXISTS. Sin esto, las ~39 declaraciones de src/db/schema/* eran letra muerta:
 * la creación de tablas por reflexión solo emite columnas, y el pull de un tenant grande degradaba
 * cuadráticamente (joins de TenantTreeRepository contra tb_sitio_seccion/tb_sitio_tenant sin índice).
 * Idempotente y barato; corre ANTES de sellar el hash (que incluye los nombres de índices).
 */
const ensureIndexes = (db: SQLite.SQLiteDatabase): void => {
  for (const table of SCHEMA_TABLES) {
    const config = getTableConfig(table);
    for (const ix of config.indexes ?? []) {
      try {
        const name = ix.config.name;
        const cols = ix.config.columns
          .map((col: any) => col?.name)
          .filter((n: unknown): n is string => typeof n === 'string' && n.length > 0);
        if (!name || cols.length === 0) continue;
        const unique = ix.config.unique ? 'UNIQUE ' : '';
        db.execSync(
          `CREATE ${unique}INDEX IF NOT EXISTS ${name} ON ${config.name} (${cols.join(', ')})`,
        );
      } catch (e) {
        // Un índice fallido (p. ej. UNIQUE sobre datos ya duplicados) no debe frenar el arranque.
        console.warn(`[Schema Sync] index skipped on ${config.name}:`, e);
      }
    }
  }
};

const computeSchemaHash = (): string => {
  const schemaString = SCHEMA_TABLES.map(table => {
    const columns = getExpectedColumns(table);
    const config = getTableConfig(table);
    // Los nombres de índices entran al hash: agregar un index() nuevo invalida el short-circuit
    // y fuerza una corrida que lo materialice.
    const indexNames = (config.indexes ?? [])
      .map((ix: any) => ix?.config?.name)
      .filter(Boolean)
      .join(',');
    return `${config.name}:${columns.map(c => `${c.name}:${c.sqlType}`).join(',')};ix:${indexNames}`;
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

    const { diffs, createdTables, failedTables } = calculateSchemaDiff(db);

    // Short-circuit seguro: las tablas faltantes se crean DENTRO de calculateSchemaDiff (corre
    // arriba) y el hash solo se persiste cuando una corrida terminó sin fallos, así que un hash
    // igual + diff vacío garantiza esquema completo. Si se creó alguna tabla no se sale: le faltan
    // sus índices aunque el hash coincida.
    if (storedHash === currentHash && diffs.length === 0 && createdTables === 0 && failedTables === 0) {
      console.log('[Schema Sync] Schema up to date (hash match, no diffs)');
      return;
    }

    console.log('[Schema Sync] Checking for missing columns...');

    const { columnsAdded, failures } = applyMissingColumns(db, diffs);
    console.log(`[Schema Sync] Added ${columnsAdded} columns successfully`);

    // Después de las columnas: un índice sobre una columna recién añadida fallaría antes de crearla.
    // Y antes de sellar el hash: si esta corrida falla a medias, el próximo arranque los reintenta.
    ensureIndexes(db);

    if (failures === 0 && failedTables === 0) {
      storeSchemaHash(db, currentHash);
    } else {
      console.warn(`[Schema Sync] ${failures + failedTables} migration(s) failed; schema hash not updated so the next startup can retry.`);
    }

    console.log('[Schema Sync] Schema synchronization completed');

  } catch (error) {
    console.error('[Schema Sync] Error during schema synchronization:', error);
    // No lanzar error - permitir que la app continúe
  }
};
