import { getDb } from '@modules/database/config'
import { tb_sitio } from '@db/schema/sitio'
import { sql } from 'drizzle-orm'
import { SyncableRepository } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'

interface RemoteSite {
  id_s: number
  nombre: string
  habilitado: number | boolean
  estado_validacion?: string
}

export class SiteRepository extends SyncableRepository<RemoteSite, typeof tb_sitio.$inferInsert> {
  readonly resourceName = 'sites'
  readonly remoteEndpoint = API_CONFIG.GEO.SITE

  protected async fetchRemote(since?: string): Promise<RemoteSite[]> {
    const url = since ? `${this.remoteEndpoint}?since=${encodeURIComponent(since)}` : this.remoteEndpoint
    const headers = await this.getAuthHeaders()
    const res = await fetch(url, { headers })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return data.res ?? []
  }

  protected async upsertAll(records: RemoteSite[]): Promise<void> {
    if (records.length === 0) return
    const values = records.map(r => ({
      id_s: r.id_s,
      nombre: r.nombre,
      habilitado: Boolean(r.habilitado),
      estado_validacion: r.estado_validacion ?? 'verificado',
    }))

    await getDb()
      .insert(tb_sitio)
      .values(values)
      .onConflictDoUpdate({
        target: tb_sitio.id_s,
        set: {
          nombre: sql`excluded.nombre`,
          habilitado: sql`excluded.habilitado`,
          estado_validacion: sql`excluded.estado_validacion`,
        },
      })
  }
}
