import { getDb } from '@modules/database/config'
import { tb_familia } from '@db/schema/familia'
import { sql } from 'drizzle-orm'
import { SyncableRepository } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'

interface RemoteFamily {
  id_f: number
  nombre: string
  habilitado: number | boolean
  estado_validacion?: string
}

export class FamilyRepository extends SyncableRepository<RemoteFamily, typeof tb_familia.$inferInsert> {
  readonly resourceName = 'families'
  readonly remoteEndpoint = API_CONFIG.TAXONOMY.FAMILY

  protected async fetchRemote(since?: string): Promise<RemoteFamily[]> {
    const url = since ? `${this.remoteEndpoint}?since=${encodeURIComponent(since)}` : this.remoteEndpoint
    const headers = await this.getAuthHeaders()
    const res = await fetch(url, { headers })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return data.res ?? []
  }

  protected async upsertAll(records: RemoteFamily[]): Promise<void> {
    if (records.length === 0) return
    const values = records.map(r => ({
      id_f: r.id_f,
      nombre: r.nombre,
      habilitado: Boolean(r.habilitado),
      estado_validacion: r.estado_validacion ?? 'verificado',
    }))

    const db = getDb();
    const chunkSize = 500;
    
    await db.transaction(async (tx) => {
      for (let i = 0; i < values.length; i += chunkSize) {
        const chunk = values.slice(i, i + chunkSize);
        await tx
          .insert(tb_familia)
          .values(chunk)
          .onConflictDoUpdate({
            target: tb_familia.id_f,
            set: {
              nombre: sql`excluded.nombre`,
              habilitado: sql`excluded.habilitado`,
              estado_validacion: sql`excluded.estado_validacion`,
            },
          });
      }
    });
  }
}
