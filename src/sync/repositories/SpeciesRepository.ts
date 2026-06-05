import { getDb } from '@modules/database/config'
import { tb_especie } from '@db/schema/especie'
import { sql } from 'drizzle-orm'
import { SyncableRepository } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'

interface RemoteSpecie {
  id_e: number
  nombre_cientifico: string
  clasificador?: string
  idFamilia: number
  habilitado: number | boolean
  estado_validacion?: string
}

export class SpeciesRepository extends SyncableRepository<RemoteSpecie, typeof tb_especie.$inferInsert> {
  readonly resourceName = 'species'
  readonly remoteEndpoint = API_CONFIG.TAXONOMY.SPECIE

  protected async fetchRemote(since?: string): Promise<RemoteSpecie[]> {
    const url = since ? `${this.remoteEndpoint}?since=${encodeURIComponent(since)}` : this.remoteEndpoint
    const headers = await this.getAuthHeaders()
    const res = await fetch(url, { headers })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return data.res ?? []
  }

  protected async upsertAll(records: RemoteSpecie[]): Promise<void> {
    if (records.length === 0) return
    const values = records.map(r => ({
      id_e: r.id_e,
      nombre_cientifico: r.nombre_cientifico,
      clasificador: r.clasificador ?? null,
      idFamilia: r.idFamilia,
      habilitado: Boolean(r.habilitado),
      estado_validacion: r.estado_validacion ?? 'verificado',
    }))

    const db = getDb();
    const chunkSize = 500;
    
    await db.transaction(async (tx) => {
      for (let i = 0; i < values.length; i += chunkSize) {
        const chunk = values.slice(i, i + chunkSize);
        await tx
          .insert(tb_especie)
          .values(chunk)
          .onConflictDoUpdate({
            target: tb_especie.id_e,
            set: {
              nombre_cientifico: sql`excluded.nombre_cientifico`,
              clasificador: sql`excluded.clasificador`,
              idFamilia: sql`excluded.idFamilia`,
              habilitado: sql`excluded.habilitado`,
              estado_validacion: sql`excluded.estado_validacion`,
            },
          });
      }
    });
  }
}
