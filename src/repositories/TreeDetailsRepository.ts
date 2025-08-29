import { BaseRepository } from './BaseRepository';
import { getDatabase } from '../db/db';
import type { TreeDetail, TreeDetailRow } from '../db/types';

/**
 * Repository for TreeDetail entities
 */
export class TreeDetailsRepository extends BaseRepository<TreeDetail, TreeDetailRow> {
  constructor() {
    super('tree_details');
  }

  protected rowToEntity(row: TreeDetailRow): TreeDetail {
    return {
      id: row.id,
      species: row.species || undefined,
      height: row.height || undefined,
      notes: row.notes || undefined,
      updatedAt: row.updatedAt,
      deleted: row.deleted === 1
    };
  }

  protected entityToRow(detail: TreeDetail): TreeDetailRow {
    return {
      id: detail.id,
      species: detail.species || null,
      height: detail.height || null,
      notes: detail.notes || null,
      updatedAt: detail.updatedAt,
      deleted: detail.deleted ? 1 : 0
    };
  }

  /**
   * Create a new tree detail with generated timestamp
   */
  async create(detailData: Omit<TreeDetail, 'updatedAt'>): Promise<TreeDetail> {
    const detail: TreeDetail = {
      ...detailData,
      updatedAt: Date.now()
    };
    
    await this.upsert(detail);
    return detail;
  }

  /**
   * Update tree detail fields
   */
  async updateDetail(
    id: string, 
    updates: Partial<Pick<TreeDetail, 'species' | 'height' | 'notes'>>
  ): Promise<void> {
    const detail = await this.findById(id);
    if (!detail) {
      throw new Error(`Tree detail with ID ${id} not found`);
    }

    Object.assign(detail, updates);
    detail.updatedAt = Date.now();
    
    await this.upsert(detail);
  }

  /**
   * Find details by species
   */
  async findBySpecies(species: string): Promise<TreeDetail[]> {
    const db = getDatabase();
    
    try {
      try {
        const result = db.getAllSync(
          'SELECT * FROM tree_details WHERE species = ? AND deleted = 0',
          [species]
        );
        return (result as TreeDetailRow[]).map(row => this.rowToEntity(row));
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<TreeDetail[]>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'SELECT * FROM tree_details WHERE species = ? AND deleted = 0',
                [species],
                (_, result) => {
                  const details: TreeDetail[] = [];
                  for (let i = 0; i < result.rows.length; i++) {
                    details.push(this.rowToEntity(result.rows.item(i)));
                  }
                  resolve(details);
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
      console.error('[TreeDetailsRepo] Failed to find by species:', error);
      return [];
    }
  }

  /**
   * Get height statistics
   */
  async getHeightStats(): Promise<{
    min: number | null;
    max: number | null;
    avg: number | null;
    count: number;
  }> {
    const db = getDatabase();
    
    try {
      try {
        const result = db.getFirstSync(`
          SELECT 
            MIN(height) as min,
            MAX(height) as max,
            AVG(height) as avg,
            COUNT(height) as count
          FROM tree_details 
          WHERE deleted = 0 AND height IS NOT NULL
        `);
        
        return result ? {
          min: (result as any).min,
          max: (result as any).max,
          avg: (result as any).avg,
          count: (result as any).count
        } : { min: null, max: null, avg: null, count: 0 };
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<{
          min: number | null;
          max: number | null;
          avg: number | null;
          count: number;
        }>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                `SELECT 
                   MIN(height) as min,
                   MAX(height) as max,
                   AVG(height) as avg,
                   COUNT(height) as count
                 FROM tree_details 
                 WHERE deleted = 0 AND height IS NOT NULL`,
                [],
                (_, result) => {
                  const row = result.rows.item(0);
                  resolve({
                    min: row.min,
                    max: row.max,
                    avg: row.avg,
                    count: row.count
                  });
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
      console.error('[TreeDetailsRepo] Failed to get height stats:', error);
      return { min: null, max: null, avg: null, count: 0 };
    }
  }
}

// Singleton instance
export const TreeDetailsRepo = new TreeDetailsRepository();