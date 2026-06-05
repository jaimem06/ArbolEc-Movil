import { getDb } from '@modules/database/config'
import { tb_categoria } from '@db/schema/categorias'
import { sql } from 'drizzle-orm'
import { SyncableRepository } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'

interface RemoteCategory {
  id_ctg: number
  nombre: string
  habilitado: number | boolean
}

export class CategoryRepository extends SyncableRepository<RemoteCategory, typeof tb_categoria.$inferInsert> {
  readonly resourceName = 'categories'
  readonly remoteEndpoint = API_CONFIG.METADATA.CATEGORIES

  protected async fetchRemote(since?: string): Promise<RemoteCategory[]> {
    const url = since ? `${this.remoteEndpoint}?since=${encodeURIComponent(since)}` : this.remoteEndpoint
    const headers = await this.getAuthHeaders()
    const res = await fetch(url, { headers })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return data.res ?? []
  }

  protected async upsertAll(records: RemoteCategory[]): Promise<void> {
    if (records.length === 0) return
    const values = records.map(r => ({
      id_ctg: r.id_ctg,
      nombre: r.nombre,
      habilitado: Boolean(r.habilitado),
    }))

    const db = getDb();
    const chunkSize = 500;
    
    await db.transaction(async (tx) => {
      for (let i = 0; i < values.length; i += chunkSize) {
        const chunk = values.slice(i, i + chunkSize);
        await tx
          .insert(tb_categoria)
          .values(chunk)
          .onConflictDoUpdate({
            target: tb_categoria.id_ctg,
            set: {
              nombre: sql`excluded.nombre`,
              habilitado: sql`excluded.habilitado`,
            },
          });
      }
    });
  }
}
