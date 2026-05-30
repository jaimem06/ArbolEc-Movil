import { getDb } from '@modules/database/config'
import { tb_tipo_zona } from '@db/schema/sitio'
import { sql } from 'drizzle-orm'
import { SyncableRepository } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'

interface RemoteZoneType {
  id: number
  nombre: string
  slug: string
  prefijo: string | null
  descripcion: string | null
  icono: string | null
  categoria: string | null
  color: string | null
  habilitado: boolean
  porDefecto: boolean
}

export class ZoneTypeRepository extends SyncableRepository<RemoteZoneType, typeof tb_tipo_zona.$inferInsert> {
  readonly resourceName = 'zone_types'
  readonly remoteEndpoint = API_CONFIG.CATALOGS.ZONE_TYPES

  protected async fetchRemote(): Promise<RemoteZoneType[]> {
    const headers = await this.getAuthHeaders()
    const res = await fetch(this.remoteEndpoint, { headers })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return Array.isArray(data) ? data : []
  }

  protected async upsertAll(records: RemoteZoneType[]): Promise<void> {
    if (records.length === 0) return
    const values = records.map(r => ({
      id_tz: r.id,
      nombre: r.nombre,
      slug: r.slug,
      prefijo: r.prefijo ?? null,
      descripcion: r.descripcion ?? null,
      icono: r.icono ?? null,
      habilitado: Boolean(r.habilitado),
      por_defecto: Boolean(r.porDefecto),
      categoria: r.categoria ?? null,
      color: r.color ?? '#9E9E9E',
    }))

    await getDb()
      .insert(tb_tipo_zona)
      .values(values)
      .onConflictDoUpdate({
        target: tb_tipo_zona.id_tz,
        set: {
          nombre: sql`excluded.nombre`,
          slug: sql`excluded.slug`,
          prefijo: sql`excluded.prefijo`,
          descripcion: sql`excluded.descripcion`,
          icono: sql`excluded.icono`,
          habilitado: sql`excluded.habilitado`,
          por_defecto: sql`excluded.por_defecto`,
          categoria: sql`excluded.categoria`,
          color: sql`excluded.color`,
        },
      })
  }
}
