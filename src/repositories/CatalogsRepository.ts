import { getDatabase, runTransaction } from '../db/db';
import type { 
  Catalog, 
  CatalogRow,
  Family,
  Specie,
  Parish,
  CommonName,
  Site
} from '../db/types';

/**
 * Repository for Catalogs (key-value JSON storage)
 */
export class CatalogsRepository {
  private tableName = 'catalogs';

  /**
   * Get catalog data by key
   */
  async get<T = any>(key: string): Promise<T | null> {
    const db = getDatabase();
    
    try {
      const result = db.getFirstSync('SELECT * FROM catalogs WHERE key = ?', [key]);
      if (!result) return null;
      
      const catalog = result as CatalogRow;
      return JSON.parse(catalog.payload);
    } catch (error) {
      console.error(`[CatalogRepo] Failed to get catalog ${key}:`, error);
      return null;
    }
  }

  /**
   * Set catalog data
   */
  async set<T = any>(key: string, data: T): Promise<void> {
    const db = getDatabase();
    const now = Date.now();
    const payload = JSON.stringify(data);
    
    try {
      db.runSync(
        'INSERT OR REPLACE INTO catalogs (key, payload, updatedAt) VALUES (?, ?, ?)',
        [key, payload, now]
      );
    } catch (error) {
      console.error(`[CatalogRepo] Failed to set catalog ${key}:`, error);
      throw error;
    }
  }

  /**
   * Get multiple catalogs at once
   */
  async getMany<T = any>(keys: string[]): Promise<Record<string, T>> {
    if (keys.length === 0) return {};
    
    const db = getDatabase();
    const placeholders = keys.map(() => '?').join(', ');
    
    try {
      const result = db.getAllSync(
        `SELECT * FROM catalogs WHERE key IN (${placeholders})`,
        keys
      );
      
      const catalogs: Record<string, T> = {};
      (result as CatalogRow[]).forEach(row => {
        try {
          catalogs[row.key] = JSON.parse(row.payload);
        } catch (parseError) {
          console.error(`[CatalogRepo] Failed to parse ${row.key}:`, parseError);
        }
      });
      
      return catalogs;
    } catch (error) {
      console.error('[CatalogRepo] Failed to get many catalogs:', error);
      return {};
    }
  }

  /**
   * Set multiple catalogs at once
   */
  async setMany(data: Record<string, any>): Promise<void> {
    const entries = Object.entries(data);
    if (entries.length === 0) return;
    
    const now = Date.now();
    const db = getDatabase();
    
    try {
      await runTransaction((database) => {
        for (const [key, value] of entries) {
          const payload = JSON.stringify(value);
          database.runSync(
            'INSERT OR REPLACE INTO catalogs (key, payload, updatedAt) VALUES (?, ?, ?)',
            [key, payload, now]
          );
        }
      });
    } catch (error) {
      console.error('[CatalogRepo] Failed to set many catalogs:', error);
      throw error;
    }
  }

  /**
   * Get catalogs updated since timestamp
   */
  async getUpdatedSince(timestamp: number): Promise<Catalog[]> {
    const db = getDatabase();
    
    try {
      const result = db.getAllSync('SELECT * FROM catalogs WHERE updatedAt > ?', [timestamp]);
      return (result as CatalogRow[]).map(row => ({
        key: row.key,
        payload: row.payload,
        updatedAt: row.updatedAt
      }));
    } catch (error) {
      console.error('[CatalogRepo] Failed to get updated since:', error);
      return [];
    }
  }

  /**
   * Delete catalog by key
   */
  async delete(key: string): Promise<void> {
    const db = getDatabase();
    
    try {
      db.runSync('DELETE FROM catalogs WHERE key = ?', [key]);
    } catch (error) {
      console.error(`[CatalogRepo] Failed to delete catalog ${key}:`, error);
      throw error;
    }
  }

  /**
   * Clear all catalogs
   */
  async clear(): Promise<void> {
    const db = getDatabase();
    
    try {
      db.runSync('DELETE FROM catalogs');
    } catch (error) {
      console.error('[CatalogRepo] Failed to clear catalogs:', error);
      throw error;
    }
  }

  // Typed convenience methods for specific catalog types
  async getFamilies(): Promise<Family[]> {
    return await this.get<Family[]>('families') || [];
  }

  async setFamilies(families: Family[]): Promise<void> {
    await this.set('families', families);
  }

  async getSpecies(): Promise<Specie[]> {
    return await this.get<Specie[]>('species') || [];
  }

  async setSpecies(species: Specie[]): Promise<void> {
    await this.set('species', species);
  }

  async getParishes(): Promise<Parish[]> {
    return await this.get<Parish[]>('parishes') || [];
  }

  async setParishes(parishes: Parish[]): Promise<void> {
    await this.set('parishes', parishes);
  }

  async getCommonNames(): Promise<CommonName[]> {
    return await this.get<CommonName[]>('commonNames') || [];
  }

  async setCommonNames(commonNames: CommonName[]): Promise<void> {
    await this.set('commonNames', commonNames);
  }

  async getSites(): Promise<Site[]> {
    return await this.get<Site[]>('sites') || [];
  }

  async setSites(sites: Site[]): Promise<void> {
    await this.set('sites', sites);
  }
}

// Singleton instance
export const CatalogsRepo = new CatalogsRepository();