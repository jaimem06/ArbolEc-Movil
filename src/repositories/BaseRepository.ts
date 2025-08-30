import { getDatabase, runTransaction } from '../db/db';

/**
 * Base repository class with common CRUD operations (simplified for SDK 53+)
 */
export abstract class BaseRepository<TEntity, TRow extends Record<string, any> = any> {
  protected tableName: string;

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  /**
   * Convert database row to entity
   */
  protected abstract rowToEntity(row: TRow): TEntity;

  /**
   * Convert entity to database row
   */
  protected abstract entityToRow(entity: TEntity): TRow;

  /**
   * Get all records from table
   */
  async findAll(): Promise<TEntity[]> {
    const db = getDatabase();
    
    try {
      const result = db.getAllSync(`SELECT * FROM ${this.tableName} WHERE deleted = 0`);
      return (result as TRow[]).map(row => this.rowToEntity(row));
    } catch (error) {
      console.error(`[${this.tableName}] Failed to find all:`, error);
      throw error;
    }
  }

  /**
   * Find record by ID
   */
  async findById(id: string): Promise<TEntity | null> {
    const db = getDatabase();
    
    try {
      const result = db.getFirstSync(`SELECT * FROM ${this.tableName} WHERE id = ? AND deleted = 0`, [id]);
      return result ? this.rowToEntity(result as TRow) : null;
    } catch (error) {
      console.error(`[${this.tableName}] Failed to find by ID:`, error);
      return null;
    }
  }

  /**
   * Insert or update a single record
   */
  async upsert(entity: TEntity): Promise<void> {
    const row = this.entityToRow(entity);
    const db = getDatabase();
    
    const columns = Object.keys(row);
    const placeholders = columns.map(() => '?').join(', ');
    const updateColumns = columns.map(col => `${col} = excluded.${col}`).join(', ');
    const values = columns.map(col => (row as any)[col]);
    
    const sql = `INSERT INTO ${this.tableName} (${columns.join(', ')}) 
                 VALUES (${placeholders})
                 ON CONFLICT(id) DO UPDATE SET ${updateColumns}`;
    
    try {
      db.runSync(sql, values);
    } catch (error) {
      console.error(`[${this.tableName}] Failed to upsert:`, error);
      throw error;
    }
  }

  /**
   * Batch upsert multiple records
   */
  async upsertMany(entities: TEntity[]): Promise<void> {
    if (entities.length === 0) return;
    
    const db = getDatabase();
    const firstRow = this.entityToRow(entities[0]);
    const columns = Object.keys(firstRow);
    const placeholders = columns.map(() => '?').join(', ');
    const updateColumns = columns.map(col => `${col} = excluded.${col}`).join(', ');
    
    const sql = `INSERT INTO ${this.tableName} (${columns.join(', ')}) 
                 VALUES (${placeholders})
                 ON CONFLICT(id) DO UPDATE SET ${updateColumns}`;
    
    try {
      await runTransaction((database) => {
        for (const entity of entities) {
          const row = this.entityToRow(entity);
          const values = columns.map(col => (row as any)[col]);
          database.runSync(sql, values);
        }
      });
    } catch (error) {
      console.error(`[${this.tableName}] Failed to upsert many:`, error);
      throw error;
    }
  }

  /**
   * Soft delete a record
   */
  async softDelete(id: string): Promise<void> {
    const db = getDatabase();
    const now = Date.now();
    
    try {
      db.runSync(`UPDATE ${this.tableName} SET deleted = 1, updatedAt = ? WHERE id = ?`, [now, id]);
    } catch (error) {
      console.error(`[${this.tableName}] Failed to soft delete:`, error);
      throw error;
    }
  }

  /**
   * Hard delete a record (permanent)
   */
  async hardDelete(id: string): Promise<void> {
    const db = getDatabase();
    
    try {
      db.runSync(`DELETE FROM ${this.tableName} WHERE id = ?`, [id]);
    } catch (error) {
      console.error(`[${this.tableName}] Failed to hard delete:`, error);
      throw error;
    }
  }

  /**
   * Get records updated since timestamp
   */
  async findUpdatedSince(timestamp: number): Promise<TEntity[]> {
    const db = getDatabase();
    
    try {
      const result = db.getAllSync(`SELECT * FROM ${this.tableName} WHERE updatedAt > ?`, [timestamp]);
      return (result as TRow[]).map(row => this.rowToEntity(row));
    } catch (error) {
      console.error(`[${this.tableName}] Failed to find updated since:`, error);
      return [];
    }
  }

  /**
   * Get count of records
   */
  async count(): Promise<number> {
    const db = getDatabase();
    
    try {
      const result = db.getFirstSync(`SELECT COUNT(*) as count FROM ${this.tableName} WHERE deleted = 0`);
      return result ? (result as any).count : 0;
    } catch (error) {
      console.error(`[${this.tableName}] Failed to count:`, error);
      return 0;
    }
  }

  /**
   * Clear all records (for testing/reset)
   */
  async clear(): Promise<void> {
    const db = getDatabase();
    
    try {
      db.runSync(`DELETE FROM ${this.tableName}`);
    } catch (error) {
      console.error(`[${this.tableName}] Failed to clear:`, error);
      throw error;
    }
  }
}