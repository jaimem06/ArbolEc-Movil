import { getDb } from '@modules/database/config'
import { tb_sitio_seccion, tb_sitio_tenant } from '@db/schema/sitio'
import { sql, and, eq, inArray } from 'drizzle-orm'
import { SyncableRepository, SyncRepositoryOptions } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'
import { StorageService } from '@utils/storage'
import { INVENTORY_SCOPE_QUERY, getInventoryTenantIds, rememberInventoryTenantIds } from '../inventoryScope'

interface RemoteSiteSection {
  id_ss: number
  idSitioTenant: number
  codigo: string
  acronimoSeccion: string
  nombre: string | null
  boundary_geojson: string | null
  center_lng: number | null
  center_lat: number | null
  area_m2: number | null
  fill_color: string | null
  orden: number
  habilitado: boolean
}

interface SiteSectionPageResponse {
  data?: RemoteSiteSection[]
  scopeTenantIds?: number[]
  pagination?: {
    page: number
    limit: number
    total: number
    totalPages: number
    hasMore: boolean
    nextPage: number | null
  }
}

const PAGE_LIMIT = 200
const CHUNK = 100
const RECONCILE_CHUNK = 500
const MAX_RETRIES = 3
const RETRY_DELAY_MS = 700
const RETRYABLE_HTTP_STATUS = new Set([408, 429])

const sleep = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms))

export class SiteSectionRepository extends SyncableRepository<RemoteSiteSection, typeof tb_sitio_seccion.$inferInsert> {
  readonly resourceName = 'site_sections'
  readonly remoteEndpoint = API_CONFIG.SYNC.SITE_SECTIONS

  async getVersionKey(): Promise<string> {
    const tenantId = await StorageService.getSelectedTenantId()
    return tenantId ? `${this.resourceName}:tenant:${tenantId}` : this.resourceName
  }

  private buildPageUrl(page: number, since?: string): string {
    const params = [`page=${page}`, `limit=${PAGE_LIMIT}`, INVENTORY_SCOPE_QUERY]
    if (since) params.unshift(`since=${encodeURIComponent(since)}`)
    const separator = this.remoteEndpoint.includes('?') ? '&' : '?'
    return `${this.remoteEndpoint}${separator}${params.join('&')}`
  }

  private async fetchPage(
    url: string,
    headers: Record<string, string>,
  ): Promise<SiteSectionPageResponse> {
    let lastError: unknown
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const res = await fetch(url, { headers })
        if (!res.ok) {
          const error = new Error(`HTTP ${res.status}`)
          ;(error as any).retryable = res.status >= 500 || RETRYABLE_HTTP_STATUS.has(res.status)
          throw error
        }
        return await res.json()
      } catch (error: any) {
        lastError = error
        if (error?.retryable === false || attempt === MAX_RETRIES) throw error
        await sleep(RETRY_DELAY_MS * attempt)
      }
    }
    throw lastError instanceof Error ? lastError : new Error('No se pudo descargar site_sections.')
  }

  protected async fetchRemote(
    since?: string,
    options: SyncRepositoryOptions = {},
  ): Promise<RemoteSiteSection[]> {
    const headers = await this.getAuthHeaders()
    const records: RemoteSiteSection[] = []
    let page = 1
    let hasMore = true

    while (hasMore) {
      options.onProgress?.({ resource: this.resourceName, phase: 'fetching', count: records.length, totalCount: options.expectedCount })
      const data = await this.fetchPage(this.buildPageUrl(page, since), headers)
      if (page === 1) await rememberInventoryTenantIds(await StorageService.getSelectedTenantId(), data.scopeTenantIds)
      const pageRecords = Array.isArray(data.data) ? data.data : []
      records.push(...pageRecords)
      const pagination = data.pagination
      const total = Number(pagination?.total ?? records.length)
      options.onProgress?.({ resource: this.resourceName, phase: 'fetching', count: records.length, totalCount: total })
      hasMore = pagination ? pagination.hasMore : pageRecords.length === PAGE_LIMIT && records.length < total
      page = pagination?.nextPage ?? page + 1
    }

    return records
  }

  protected async upsertAll(
    records: RemoteSiteSection[],
    options: SyncRepositoryOptions = {},
  ): Promise<void> {
    const selectedTenantId = await StorageService.getSelectedTenantId()
    if (records.length === 0 && !(options.isFullSync && selectedTenantId)) return

    await getDb().transaction(async (tx) => {
      // ── GUARDIA FK: solo sobre registros activos ──
      const activeRecords = records.filter(r => r.habilitado)
      const uniqueTenantIds = [...new Set(activeRecords.map(r => r.idSitioTenant))]

      if (activeRecords.length > 0 && uniqueTenantIds.length > 0) {
        const existingTenants = await tx
          .select({ id_st: tb_sitio_tenant.id_st })
          .from(tb_sitio_tenant)
          .where(inArray(tb_sitio_tenant.id_st, uniqueTenantIds))

        const existingTenantIds = new Set(existingTenants.map(t => t.id_st))
        const missingTenants = uniqueTenantIds.filter(id => !existingTenantIds.has(id))
        if (missingTenants.length > 0) {
          throw new Error(`Sync incompleto: tb_sitio_tenant sin IDs requeridos: [${missingTenants.join(', ')}]`)
        }
      }

      // ── RECONCILIACIÓN full sync: desactivar secciones del tenant no incluidas ──
      // tb_sitio_seccion no tiene tenantId directo; se scopea vía JOIN con tb_sitio_tenant.
      if (options.isFullSync && selectedTenantId) {
        const syncedIds = new Set(records.map(r => r.id_ss))

        // id_st de todo el alcance (tenant activo + tenants del cantón), en chunks para no generar IN () muy grande
        const scopeTenantIds = await getInventoryTenantIds(selectedTenantId)
        const tenantSiteTenants = await tx
          .select({ id_st: tb_sitio_tenant.id_st })
          .from(tb_sitio_tenant)
          .where(inArray(tb_sitio_tenant.tenantId, scopeTenantIds))

        const tenantSiteTenantIds = tenantSiteTenants.map(r => r.id_st)
        const staleIds: number[] = []

        for (let i = 0; i < tenantSiteTenantIds.length; i += RECONCILE_CHUNK) {
          const slice = tenantSiteTenantIds.slice(i, i + RECONCILE_CHUNK)
          const existingActive = await tx
            .select({ id_ss: tb_sitio_seccion.id_ss })
            .from(tb_sitio_seccion)
            .where(and(
              inArray(tb_sitio_seccion.idSitioTenant, slice),
              eq(tb_sitio_seccion.habilitado, true),
            ))
          for (const row of existingActive) {
            if (!syncedIds.has(row.id_ss)) staleIds.push(row.id_ss)
          }
        }

        for (let i = 0; i < staleIds.length; i += RECONCILE_CHUNK) {
          await tx
            .update(tb_sitio_seccion)
            .set({ habilitado: false })
            .where(inArray(tb_sitio_seccion.id_ss, staleIds.slice(i, i + RECONCILE_CHUNK)))
        }
      }

      // ── UPSERT por chunks ──
      const inactiveIds = records.filter(r => !r.habilitado).map(r => r.id_ss)

      for (let i = 0; i < activeRecords.length; i += CHUNK) {
        const chunk = activeRecords.slice(i, i + CHUNK)
        await tx
          .insert(tb_sitio_seccion)
          .values(chunk.map(r => ({
            id_ss: r.id_ss,
            idSitioTenant: r.idSitioTenant,
            codigo: r.codigo,
            acronimoSeccion: r.acronimoSeccion,
            nombre: r.nombre ?? null,
            boundary_geojson: r.boundary_geojson ?? null,
            center_lng: r.center_lng ?? null,
            center_lat: r.center_lat ?? null,
            area_m2: r.area_m2 ?? null,
            fill_color: r.fill_color ?? null,
            orden: r.orden,
            habilitado: r.habilitado,
          })))
          .onConflictDoUpdate({
            target: tb_sitio_seccion.id_ss,
            set: {
              idSitioTenant: sql`excluded.idSitioTenant`,
              codigo: sql`excluded.codigo`,
              acronimoSeccion: sql`excluded.acronimoSeccion`,
              nombre: sql`excluded.nombre`,
              boundary_geojson: sql`excluded.boundary_geojson`,
              center_lng: sql`excluded.center_lng`,
              center_lat: sql`excluded.center_lat`,
              area_m2: sql`excluded.area_m2`,
              fill_color: sql`excluded.fill_color`,
              orden: sql`excluded.orden`,
              habilitado: sql`excluded.habilitado`,
            },
          })

        options.onProgress?.({
          resource: this.resourceName,
          phase: 'persisting',
          count: Math.min(i + CHUNK, activeRecords.length),
          totalCount: records.length,
        })
        await new Promise<void>(resolve => setTimeout(resolve, 0))
      }

      // Desactivar inactivos
      for (let i = 0; i < inactiveIds.length; i += CHUNK) {
        await tx
          .update(tb_sitio_seccion)
          .set({ habilitado: false })
          .where(inArray(tb_sitio_seccion.id_ss, inactiveIds.slice(i, i + CHUNK)))
      }
    })
  }
}
