import { getDb } from '@modules/database/config'
import { tb_tipo_sitio } from '@db/schema/sitio'
import { sql } from 'drizzle-orm'
import { SyncableRepository } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'

interface RemoteSiteType {
  id: number
  nombre: string
  slug: string
  prefijo: string | null
  descripcion: string | null
  icono: string | null
  habilitado: boolean
  porDefecto: boolean
}

export class SiteTypeRepository extends SyncableRepository<RemoteSiteType, typeof tb_tipo_sitio.$inferInsert> {
  readonly resourceName = 'site_types'
  readonly remoteEndpoint = API_CONFIG.CATALOGS.SITE_TYPES

  protected async fetchRemote(): Promise<RemoteSiteType[]> {
    const headers = await this.getAuthHeaders()
    const res = await fetch(this.remoteEndpoint, { headers })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return Array.isArray(data) ? data : []
  }

  protected async upsertAll(records: RemoteSiteType[]): Promise<void> {
    if (records.length === 0) return
    const values = records.map(r => ({
      id_ts: r.id,
      nombre: r.nombre,
      slug: r.slug,
      prefijo: r.prefijo ?? null,
      descripcion: r.descripcion ?? null,
      icono: r.icono ?? null,
      habilitado: Boolean(r.habilitado),
      por_defecto: Boolean(r.porDefecto),
    }))

    await getDb()
      .insert(tb_tipo_sitio)
      .values(values)
      .onConflictDoUpdate({
        target: tb_tipo_sitio.id_ts,
        set: {
          nombre: sql`excluded.nombre`,
          slug: sql`excluded.slug`,
          prefijo: sql`excluded.prefijo`,
          descripcion: sql`excluded.descripcion`,
          icono: sql`excluded.icono`,
          habilitado: sql`excluded.habilitado`,
          por_defecto: sql`excluded.por_defecto`,
        },
      })
  }
}
