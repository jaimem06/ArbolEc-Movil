import { getDb } from '@modules/database/config'
import { tb_tipo_sitio } from '@db/schema/sitio'
import { sql, notInArray } from 'drizzle-orm'
import { SyncableRepository, SyncRepositoryOptions } from '../SyncableRepository'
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

  protected async upsertAll(
    records: RemoteSiteType[],
    options: SyncRepositoryOptions = {},
  ): Promise<void> {
    // No vaciar el catálogo si el fetch vino vacío (transitorio / sin cambios).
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
    const syncedIds = records.map(r => r.id)

    await getDb().transaction(async (tx) => {
      // Reconciliación full sync: deshabilitar los tipos que el servidor ya no devuelve.
      // El catálogo se baja completo (fetchRemote ignora `since`), así que syncedIds es el set
      // total y `notInArray` no deshabilita de más. Se deshabilita (no se borra) para no romper
      // FKs locales si tb_sitio_local referencia un tipo; el picker filtra habilitado=true.
      if (options.isFullSync && syncedIds.length > 0) {
        await tx
          .update(tb_tipo_sitio)
          .set({ habilitado: false })
          .where(notInArray(tb_tipo_sitio.id_ts, syncedIds))
      }

      await tx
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
    })
  }
}
