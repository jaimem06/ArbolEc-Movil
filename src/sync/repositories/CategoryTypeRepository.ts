import { getDb } from '@modules/database/config'
import { tb_tipo_categoria } from '@db/schema/categorias'
import { sql } from 'drizzle-orm'
import { SyncableRepository } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'

interface RemoteCategoryType {
  id_ctgT: number
  idCategoria: number
  key: string | null
  descripcion: string
  enum: string | null
  habilitado: number | boolean
}

export class CategoryTypeRepository extends SyncableRepository<RemoteCategoryType, typeof tb_tipo_categoria.$inferInsert> {
  readonly resourceName = 'category_types'
  readonly remoteEndpoint = API_CONFIG.METADATA.CATEGORY_TYPES

  protected async fetchRemote(since?: string): Promise<RemoteCategoryType[]> {
    const url = since ? `${this.remoteEndpoint}?since=${encodeURIComponent(since)}` : this.remoteEndpoint
    const headers = await this.getAuthHeaders()
    const res = await fetch(url, { headers })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return data.res ?? []
  }

  protected async upsertAll(records: RemoteCategoryType[]): Promise<void> {
    if (records.length === 0) return
    const values = records.map(r => ({
      id_ctgT: r.id_ctgT,
      idCategoria: r.idCategoria,
      key: r.key ?? null,
      descripcion: r.descripcion,
      enum: r.enum ?? null,
      habilitado: Boolean(r.habilitado),
    }))

    const db = getDb();
    const chunkSize = 500;
    
    await db.transaction(async (tx) => {
      for (let i = 0; i < values.length; i += chunkSize) {
        const chunk = values.slice(i, i + chunkSize);
        await tx
          .insert(tb_tipo_categoria)
          .values(chunk)
          .onConflictDoUpdate({
            target: tb_tipo_categoria.id_ctgT,
            set: {
              idCategoria: sql`excluded.idCategoria`,
              key: sql`excluded.key`,
              descripcion: sql`excluded.descripcion`,
              enum: sql`excluded.enum`,
              habilitado: sql`excluded.habilitado`,
            },
          });
      }
    });
  }
}
