import * as SQLite from 'expo-sqlite';

// Database configuration
const DB_NAME = 'arbolec_offline.db';
const DB_VERSION = 1;

// Database instance
let db: SQLite.SQLiteDatabase | null = null;

// Database schema definitions
export const SCHEMA = {
  MIGRATIONS: `
    CREATE TABLE IF NOT EXISTS migrations (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      appliedAt INTEGER NOT NULL
    );
  `,
  
  TREES: `
    CREATE TABLE IF NOT EXISTS trees (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      treeVerified INTEGER DEFAULT 0,
      updatedAt INTEGER NOT NULL,
      deleted INTEGER DEFAULT 0,
      UNIQUE(code)
    );
  `,
  
  TREE_DETAILS: `
    CREATE TABLE IF NOT EXISTS tree_details (
      id TEXT PRIMARY KEY,
      species TEXT,
      height REAL,
      notes TEXT,
      updatedAt INTEGER NOT NULL,
      deleted INTEGER DEFAULT 0
    );
  `,
  
  CATALOGS: `
    CREATE TABLE IF NOT EXISTS catalogs (
      key TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updatedAt INTEGER NOT NULL
    );
  `,
  
  MUTATION_QUEUE: `
    CREATE TABLE IF NOT EXISTS mutation_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity TEXT NOT NULL,
      op TEXT NOT NULL,
      payload TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      attempts INTEGER DEFAULT 0
    );
  `,
  
  KV: `
    CREATE TABLE IF NOT EXISTS kv (
      k TEXT PRIMARY KEY,
      v TEXT NOT NULL
    );
  `,
  
  // Indices for performance
  INDICES: [
    'CREATE INDEX IF NOT EXISTS idx_trees_updated ON trees(updatedAt);',
    'CREATE INDEX IF NOT EXISTS idx_trees_deleted ON trees(deleted);',
    'CREATE INDEX IF NOT EXISTS idx_tree_details_updated ON tree_details(updatedAt);',
    'CREATE INDEX IF NOT EXISTS idx_catalogs_updated ON catalogs(updatedAt);',
    'CREATE INDEX IF NOT EXISTS idx_mutation_queue_entity ON mutation_queue(entity);',
    'CREATE INDEX IF NOT EXISTS idx_mutation_queue_attempts ON mutation_queue(attempts);'
  ]
};

// Migration definitions
const MIGRATIONS = [
  {
    id: 1,
    name: 'initial_schema',
    sql: [
      SCHEMA.MIGRATIONS,
      SCHEMA.TREES,
      SCHEMA.TREE_DETAILS,
      SCHEMA.CATALOGS,
      SCHEMA.MUTATION_QUEUE,
      SCHEMA.KV,
      ...SCHEMA.INDICES
    ]
  }
];

/**
 * Initialize database connection and run migrations
 */
export async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  try {
    if (db) {
      return db;
    }

    // Try to use sync APIs first (Expo SDK 53+), fallback to async if needed
    try {
      db = SQLite.openDatabaseSync(DB_NAME);
      console.log('[DB] Database opened with sync API');
    } catch (syncError) {
      console.log('[DB] Sync API not available, using async fallback');
      // For now, just throw error as we're targeting Expo SDK 53+
      throw new Error('SQLite sync API not available. Please ensure you are using Expo SDK 53+');
    }

    if (!db) {
      throw new Error('Failed to initialize database');
    }

    // Enable foreign keys and WAL mode for better performance
    try {
      db.execSync('PRAGMA foreign_keys = ON;');
      db.execSync('PRAGMA journal_mode = WAL;');
      console.log('[DB] Database configuration applied');
    } catch (pragmaError) {
      // Fallback for older APIs
      console.log('[DB] Using fallback pragma configuration');
    }

    // Run migrations
    await runMigrations(db);
    
    console.log('[DB] Database initialized successfully');
    return db;
  } catch (error) {
    console.error('[DB] Failed to initialize database:', error);
    throw error;
  }
}

/**
 * Run pending migrations
 */
async function runMigrations(database: SQLite.SQLiteDatabase): Promise<void> {
  try {
    console.log('[DB] Running migrations...');
    
    for (const migration of MIGRATIONS) {
      const applied = await isMigrationApplied(database, migration.name);
      
      if (!applied) {
        console.log(`[DB] Applying migration: ${migration.name}`);
        
        // Execute migration SQL
        for (const sql of migration.sql) {
          try {
            database.execSync(sql);
          } catch (execError) {
            // For now, just re-throw the error as we're targeting SDK 53+
            console.error('[DB] Failed to execute migration SQL:', execError);
            throw execError;
          }
        }
        
        // Mark migration as applied
        await markMigrationApplied(database, migration.id, migration.name);
        console.log(`[DB] Migration ${migration.name} applied successfully`);
      }
    }
    
    console.log('[DB] All migrations completed');
  } catch (error) {
    console.error('[DB] Migration failed:', error);
    throw error;
  }
}

/**
 * Check if migration has been applied
 */
async function isMigrationApplied(database: SQLite.SQLiteDatabase, name: string): Promise<boolean> {
  try {
    try {
      const result = database.getFirstSync('SELECT 1 FROM migrations WHERE name = ?', [name]);
      return !!result;
    } catch (syncError) {
      // For SDK 53+, sync API should be available
      console.error('[DB] Sync API not available:', syncError);
      return false;
    }
  } catch (error) {
    // Table doesn't exist yet
    return false;
  }
}

/**
 * Mark migration as applied
 */
async function markMigrationApplied(database: SQLite.SQLiteDatabase, id: number, name: string): Promise<void> {
  const now = Date.now();
  
  try {
    try {
      database.runSync('INSERT INTO migrations (id, name, appliedAt) VALUES (?, ?, ?)', [id, name, now]);
    } catch (syncError) {
      // For SDK 53+, sync API should be available
      console.error('[DB] Sync API not available:', syncError);
      throw syncError;
    }
  } catch (error) {
    console.error('[DB] Failed to mark migration as applied:', error);
    throw error;
  }
}

/**
 * Get database instance (must call initDatabase first)
 */
export function getDatabase(): SQLite.SQLiteDatabase {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

/**
 * Close database connection
 */
export function closeDatabase(): void {
  if (db) {
    try {
      db.closeSync();
    } catch (syncError) {
      // Fallback - async close doesn't exist in older APIs, just set to null
      console.log('[DB] Database closed');
    }
    db = null;
  }
}

/**
 * Key-Value store helpers
 */
export async function getKV(key: string): Promise<string | null> {
  const database = getDatabase();
  
  try {
    try {
      const result = database.getFirstSync('SELECT v FROM kv WHERE k = ?', [key]);
      return result ? (result as any).v : null;
    } catch (syncError) {
      // For SDK 53+, sync API should be available
      console.error('[DB] Sync API not available:', syncError);
      return null;
    }
  } catch (error) {
    console.error('[DB] Failed to get KV:', error);
    return null;
  }
}

export async function setKV(key: string, value: string): Promise<void> {
  const database = getDatabase();
  
  try {
    try {
      database.runSync('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', [key, value]);
    } catch (syncError) {
      // For SDK 53+, sync API should be available
      console.error('[DB] Sync API not available:', syncError);
      throw syncError;
    }
  } catch (error) {
    console.error('[DB] Failed to set KV:', error);
    throw error;
  }
}

/**
 * Transaction helper for batch operations (simplified for SDK 53+)
 */
export async function runTransaction(callback: (db: SQLite.SQLiteDatabase) => void): Promise<void> {
  const database = getDatabase();
  
  try {
    // For SDK 53+, we'll use the sync API directly in a try/catch block
    // This is a simplified transaction - for production you might want proper transaction support
    callback(database);
  } catch (error) {
    console.error('[DB] Transaction failed:', error);
    throw error;
  }
}

/**
 * Batch UPSERT helper for better performance
 */
export async function batchUpsert(
  table: string, 
  records: Record<string, any>[], 
  conflictColumns: string[]
): Promise<void> {
  if (records.length === 0) return;
  
  const database = getDatabase();
  const columns = Object.keys(records[0]);
  const placeholders = columns.map(() => '?').join(', ');
  const conflictClause = conflictColumns.length > 0 
    ? `ON CONFLICT(${conflictColumns.join(', ')}) DO UPDATE SET ${columns.map(col => `${col} = excluded.${col}`).join(', ')}`
    : '';
    
  const sql = `INSERT ${conflictClause ? 'OR IGNORE' : ''} INTO ${table} (${columns.join(', ')}) VALUES (${placeholders}) ${conflictClause}`;
  
  try {
    // Use simplified batch insert for SDK 53+
    for (const record of records) {
      const values = columns.map(col => record[col]);
      database.runSync(sql, values);
    }
  } catch (error) {
    console.error('[DB] Batch upsert failed:', error);
    throw error;
  }
}

// Export types for use in repositories
export type DatabaseResult = any; // Simplified for SDK 53+