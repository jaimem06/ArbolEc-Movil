import { getDatabase, runTransaction } from '../db/db';
import type { MutationQueueItem, MutationQueueRow } from '../db/types';

/**
 * Repository for managing mutation queue (offline operations)
 */
export class QueueRepository {
  private tableName = 'mutation_queue';

  /**
   * Convert row to entity
   */
  private rowToEntity(row: MutationQueueRow): MutationQueueItem {
    return {
      id: row.id,
      entity: row.entity,
      op: row.op as 'create' | 'update' | 'delete',
      payload: row.payload,
      createdAt: row.createdAt,
      attempts: row.attempts
    };
  }

  /**
   * Add operation to queue
   */
  async enqueue(
    entity: string,
    operation: 'create' | 'update' | 'delete',
    data: any
  ): Promise<number> {
    const db = getDatabase();
    const now = Date.now();
    const payload = JSON.stringify(data);
    
    try {
      try {
        const result = db.runSync(
          'INSERT INTO mutation_queue (entity, op, payload, createdAt, attempts) VALUES (?, ?, ?, ?, 0)',
          [entity, operation, payload, now]
        );
        return result.lastInsertRowId as number;
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<number>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'INSERT INTO mutation_queue (entity, op, payload, createdAt, attempts) VALUES (?, ?, ?, ?, 0)',
                [entity, operation, payload, now],
                (_, result) => {
                  resolve(result.insertId!);
                },
                (_, error) => {
                  reject(error);
                  return false;
                }
              );
            },
            (error) => reject(error)
          );
        });
      }
    } catch (error) {
      console.error('[QueueRepo] Failed to enqueue operation:', error);
      throw error;
    }
  }

  /**
   * Get all pending operations
   */
  async getAllPending(): Promise<MutationQueueItem[]> {
    const db = getDatabase();
    
    try {
      try {
        const result = db.getAllSync('SELECT * FROM mutation_queue ORDER BY createdAt ASC');
        return (result as MutationQueueRow[]).map(row => this.rowToEntity(row));
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<MutationQueueItem[]>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'SELECT * FROM mutation_queue ORDER BY createdAt ASC',
                [],
                (_, result) => {
                  const items: MutationQueueItem[] = [];
                  for (let i = 0; i < result.rows.length; i++) {
                    items.push(this.rowToEntity(result.rows.item(i)));
                  }
                  resolve(items);
                },
                (_, error) => {
                  reject(error);
                  return false;
                }
              );
            },
            (error) => reject(error)
          );
        });
      }
    } catch (error) {
      console.error('[QueueRepo] Failed to get all pending:', error);
      return [];
    }
  }

  /**
   * Get operations for specific entity
   */
  async getByEntity(entity: string): Promise<MutationQueueItem[]> {
    const db = getDatabase();
    
    try {
      try {
        const result = db.getAllSync(
          'SELECT * FROM mutation_queue WHERE entity = ? ORDER BY createdAt ASC',
          [entity]
        );
        return (result as MutationQueueRow[]).map(row => this.rowToEntity(row));
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<MutationQueueItem[]>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'SELECT * FROM mutation_queue WHERE entity = ? ORDER BY createdAt ASC',
                [entity],
                (_, result) => {
                  const items: MutationQueueItem[] = [];
                  for (let i = 0; i < result.rows.length; i++) {
                    items.push(this.rowToEntity(result.rows.item(i)));
                  }
                  resolve(items);
                },
                (_, error) => {
                  reject(error);
                  return false;
                }
              );
            },
            (error) => reject(error)
          );
        });
      }
    } catch (error) {
      console.error('[QueueRepo] Failed to get by entity:', error);
      return [];
    }
  }

  /**
   * Remove operation from queue
   */
  async dequeue(id: number): Promise<void> {
    const db = getDatabase();
    
    try {
      try {
        db.runSync('DELETE FROM mutation_queue WHERE id = ?', [id]);
      } catch (syncError) {
        // Fallback for older API
        await new Promise<void>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'DELETE FROM mutation_queue WHERE id = ?',
                [id],
                () => resolve(),
                (_, error) => {
                  reject(error);
                  return false;
                }
              );
            },
            (error) => reject(error)
          );
        });
      }
    } catch (error) {
      console.error('[QueueRepo] Failed to dequeue operation:', error);
      throw error;
    }
  }

  /**
   * Increment attempt count for operation
   */
  async incrementAttempts(id: number): Promise<void> {
    const db = getDatabase();
    
    try {
      try {
        db.runSync('UPDATE mutation_queue SET attempts = attempts + 1 WHERE id = ?', [id]);
      } catch (syncError) {
        // Fallback for older API
        await new Promise<void>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'UPDATE mutation_queue SET attempts = attempts + 1 WHERE id = ?',
                [id],
                () => resolve(),
                (_, error) => {
                  reject(error);
                  return false;
                }
              );
            },
            (error) => reject(error)
          );
        });
      }
    } catch (error) {
      console.error('[QueueRepo] Failed to increment attempts:', error);
      throw error;
    }
  }

  /**
   * Get operations that need retry (less than max attempts)
   */
  async getRetryable(maxAttempts: number = 3): Promise<MutationQueueItem[]> {
    const db = getDatabase();
    
    try {
      try {
        const result = db.getAllSync(
          'SELECT * FROM mutation_queue WHERE attempts < ? ORDER BY createdAt ASC',
          [maxAttempts]
        );
        return (result as MutationQueueRow[]).map(row => this.rowToEntity(row));
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<MutationQueueItem[]>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'SELECT * FROM mutation_queue WHERE attempts < ? ORDER BY createdAt ASC',
                [maxAttempts],
                (_, result) => {
                  const items: MutationQueueItem[] = [];
                  for (let i = 0; i < result.rows.length; i++) {
                    items.push(this.rowToEntity(result.rows.item(i)));
                  }
                  resolve(items);
                },
                (_, error) => {
                  reject(error);
                  return false;
                }
              );
            },
            (error) => reject(error)
          );
        });
      }
    } catch (error) {
      console.error('[QueueRepo] Failed to get retryable:', error);
      return [];
    }
  }

  /**
   * Get operations that have exceeded max attempts (failed)
   */
  async getFailed(maxAttempts: number = 3): Promise<MutationQueueItem[]> {
    const db = getDatabase();
    
    try {
      try {
        const result = db.getAllSync(
          'SELECT * FROM mutation_queue WHERE attempts >= ? ORDER BY createdAt ASC',
          [maxAttempts]
        );
        return (result as MutationQueueRow[]).map(row => this.rowToEntity(row));
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<MutationQueueItem[]>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'SELECT * FROM mutation_queue WHERE attempts >= ? ORDER BY createdAt ASC',
                [maxAttempts],
                (_, result) => {
                  const items: MutationQueueItem[] = [];
                  for (let i = 0; i < result.rows.length; i++) {
                    items.push(this.rowToEntity(result.rows.item(i)));
                  }
                  resolve(items);
                },
                (_, error) => {
                  reject(error);
                  return false;
                }
              );
            },
            (error) => reject(error)
          );
        });
      }
    } catch (error) {
      console.error('[QueueRepo] Failed to get failed:', error);
      return [];
    }
  }

  /**
   * Clear all operations from queue
   */
  async clear(): Promise<void> {
    const db = getDatabase();
    
    try {
      try {
        db.runSync('DELETE FROM mutation_queue');
      } catch (syncError) {
        // Fallback for older API
        await new Promise<void>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'DELETE FROM mutation_queue',
                [],
                () => resolve(),
                (_, error) => {
                  reject(error);
                  return false;
                }
              );
            },
            (error) => reject(error)
          );
        });
      }
    } catch (error) {
      console.error('[QueueRepo] Failed to clear queue:', error);
      throw error;
    }
  }

  /**
   * Get count of pending operations
   */
  async count(): Promise<number> {
    const db = getDatabase();
    
    try {
      try {
        const result = db.getFirstSync('SELECT COUNT(*) as count FROM mutation_queue');
        return result ? (result as any).count : 0;
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<number>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'SELECT COUNT(*) as count FROM mutation_queue',
                [],
                (_, result) => {
                  resolve(result.rows.item(0).count);
                },
                (_, error) => {
                  reject(error);
                  return false;
                }
              );
            },
            (error) => reject(error)
          );
        });
      }
    } catch (error) {
      console.error('[QueueRepo] Failed to count:', error);
      return 0;
    }
  }

  /**
   * Get summary statistics
   */
  async getStats(): Promise<{
    total: number;
    retryable: number;
    failed: number;
    byEntity: Record<string, number>;
  }> {
    const [total, retryable, failed, all] = await Promise.all([
      this.count(),
      this.getRetryable().then(items => items.length),
      this.getFailed().then(items => items.length),
      this.getAllPending()
    ]);

    const byEntity: Record<string, number> = {};
    all.forEach(item => {
      byEntity[item.entity] = (byEntity[item.entity] || 0) + 1;
    });

    return {
      total,
      retryable,
      failed,
      byEntity
    };
  }
}

// Singleton instance
export const QueueRepo = new QueueRepository();