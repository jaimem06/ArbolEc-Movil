import { BaseRepository } from './BaseRepository';
import { getDatabase } from '../db/db';
import type { 
  Tree, 
  TreeRow, 
  TreeLocation,
  treeRowToEntity, 
  treeEntityToRow,
  treeToTreeLocation 
} from '../db/types';

/**
 * Repository for Tree entities
 */
export class TreesRepository extends BaseRepository<Tree, TreeRow> {
  constructor() {
    super('trees');
  }

  protected rowToEntity(row: TreeRow): Tree {
    return {
      id: row.id,
      code: row.code,
      lat: row.lat,
      lng: row.lng,
      treeVerified: row.treeVerified === 1,
      updatedAt: row.updatedAt,
      deleted: row.deleted === 1
    };
  }

  protected entityToRow(tree: Tree): TreeRow {
    return {
      id: tree.id,
      code: tree.code,
      lat: tree.lat,
      lng: tree.lng,
      treeVerified: tree.treeVerified ? 1 : 0,
      updatedAt: tree.updatedAt,
      deleted: tree.deleted ? 1 : 0
    };
  }

  /**
   * Find tree by code
   */
  async findByCode(code: string): Promise<Tree | null> {
    const db = getDatabase();
    
    try {
      try {
        const result = db.getFirstSync('SELECT * FROM trees WHERE code = ? AND deleted = 0', [code]);
        return result ? this.rowToEntity(result as TreeRow) : null;
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<Tree | null>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'SELECT * FROM trees WHERE code = ? AND deleted = 0',
                [code],
                (_, result) => {
                  resolve(result.rows.length > 0 ? this.rowToEntity(result.rows.item(0)) : null);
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
      console.error('[TreesRepo] Failed to find by code:', error);
      return null;
    }
  }

  /**
   * Get all trees as TreeLocation format (for MapComponent compatibility)
   */
  async getAllAsTreeLocations(): Promise<TreeLocation[]> {
    const trees = await this.findAll();
    return trees.map(tree => ({
      id: tree.id,
      code: tree.code,
      treeVerified: tree.treeVerified,
      lat: tree.lat,
      lng: tree.lng
    }));
  }

  /**
   * Find trees within a bounding box
   */
  async findInBounds(
    southWest: { lat: number; lng: number },
    northEast: { lat: number; lng: number }
  ): Promise<Tree[]> {
    const db = getDatabase();
    
    const sql = `
      SELECT * FROM trees 
      WHERE deleted = 0 
        AND lat BETWEEN ? AND ? 
        AND lng BETWEEN ? AND ?
    `;
    
    try {
      try {
        const result = db.getAllSync(sql, [
          southWest.lat,
          northEast.lat,
          southWest.lng,
          northEast.lng
        ]);
        return (result as TreeRow[]).map(row => this.rowToEntity(row));
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<Tree[]>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                sql,
                [southWest.lat, northEast.lat, southWest.lng, northEast.lng],
                (_, result) => {
                  const trees: Tree[] = [];
                  for (let i = 0; i < result.rows.length; i++) {
                    trees.push(this.rowToEntity(result.rows.item(i)));
                  }
                  resolve(trees);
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
      console.error('[TreesRepo] Failed to find in bounds:', error);
      return [];
    }
  }

  /**
   * Update tree verification status
   */
  async updateVerificationStatus(id: string, verified: boolean): Promise<void> {
    const tree = await this.findById(id);
    if (!tree) {
      throw new Error(`Tree with ID ${id} not found`);
    }

    tree.treeVerified = verified;
    tree.updatedAt = Date.now();
    
    await this.upsert(tree);
  }

  /**
   * Search trees by code pattern
   */
  async searchByCode(pattern: string): Promise<Tree[]> {
    const db = getDatabase();
    
    try {
      try {
        const result = db.getAllSync(
          'SELECT * FROM trees WHERE code LIKE ? AND deleted = 0',
          [`%${pattern}%`]
        );
        return (result as TreeRow[]).map(row => this.rowToEntity(row));
      } catch (syncError) {
        // Fallback for older API
        return await new Promise<Tree[]>((resolve, reject) => {
          db.transaction(
            (tx) => {
              tx.executeSql(
                'SELECT * FROM trees WHERE code LIKE ? AND deleted = 0',
                [`%${pattern}%`],
                (_, result) => {
                  const trees: Tree[] = [];
                  for (let i = 0; i < result.rows.length; i++) {
                    trees.push(this.rowToEntity(result.rows.item(i)));
                  }
                  resolve(trees);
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
      console.error('[TreesRepo] Failed to search by code:', error);
      return [];
    }
  }

  /**
   * Create a new tree with generated timestamp
   */
  async create(treeData: Omit<Tree, 'updatedAt'>): Promise<Tree> {
    const tree: Tree = {
      ...treeData,
      updatedAt: Date.now()
    };
    
    await this.upsert(tree);
    return tree;
  }

  /**
   * Update tree location
   */
  async updateLocation(id: string, lat: number, lng: number): Promise<void> {
    const tree = await this.findById(id);
    if (!tree) {
      throw new Error(`Tree with ID ${id} not found`);
    }

    tree.lat = lat;
    tree.lng = lng;
    tree.updatedAt = Date.now();
    
    await this.upsert(tree);
  }
}

// Singleton instance
export const TreesRepo = new TreesRepository();