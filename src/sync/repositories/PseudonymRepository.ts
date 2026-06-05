import { getDb } from '@modules/database/config'
import { tb_pseudonimo } from '@db/schema/extras'
import { sql } from 'drizzle-orm'
import { SyncableRepository } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'

interface RemotePseudonym {
  id_ps: number
  nombre_comun: string
  idEspecie: number
  habilitado: number | boolean
  estado_validacion?: string
}

export class PseudonymRepository extends SyncableRepository<RemotePseudonym, typeof tb_pseudonimo.$inferInsert> {
  readonly resourceName = 'pseudonyms'
  readonly remoteEndpoint = API_CONFIG.TAXONOMY.PSEUDONYM

  protected async fetchRemote(since?: string): Promise<RemotePseudonym[]> {
    const url = since ? `${this.remoteEndpoint}?since=${encodeURIComponent(since)}` : this.remoteEndpoint
    const headers = await this.getAuthHeaders()
    const res = await fetch(url, { headers })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return data.pseudonym ?? data.res ?? []
  }

  protected async upsertAll(records: RemotePseudonym[]): Promise<void> {
    if (records.length === 0) return
    const values = records.map(r => ({
      id_ps: r.id_ps,
      nombre_comun: r.nombre_comun,
      idEspecie: r.idEspecie,
      habilitado: Boolean(r.habilitado),
      estado_validacion: r.estado_validacion ?? 'verificado',
    }))

    const db = getDb();
    const chunkSize = 500;
    
    await db.transaction(async (tx) => {
      for (let i = 0; i < values.length; i += chunkSize) {
        const chunk = values.slice(i, i + chunkSize);
        await tx
          .insert(tb_pseudonimo)
          .values(chunk)
          .onConflictDoUpdate({
            target: tb_pseudonimo.id_ps,
            set: {
              nombre_comun: sql`excluded.nombre_comun`,
              idEspecie: sql`excluded.idEspecie`,
              habilitado: sql`excluded.habilitado`,
              estado_validacion: sql`excluded.estado_validacion`,
            },
          });
      }
    });
  }
}
