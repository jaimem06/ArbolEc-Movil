import { getDb } from '@modules/database/config'
import { tb_sitio_tenant } from '@db/schema/sitio'
import { tb_sitio } from '@db/schema/sitio'
import { sql, and, eq, inArray } from 'drizzle-orm'
import { SyncableRepository, SyncRepositoryOptions } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'
import { StorageService } from '@utils/storage'
import { INVENTORY_SCOPE_QUERY, getInventoryTenantIds, rememberInventoryTenantIds } from '../inventoryScope'

interface RemoteSiteTenant {
  id_st: number
  idSitio: number
  tenantId: number
  idTipoZona: number
  idTipoSitio: number | null
  acronimoSitio: string
  habilitado: boolean
}

interface SiteTenantPageResponse {
  data?: RemoteSiteTenant[]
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

export class SiteTenantRepository extends SyncableRepository<RemoteSiteTenant, typeof tb_sitio_tenant.$inferInsert> {
  readonly resourceName = 'site_tenants'
  readonly remoteEndpoint = API_CONFIG.SYNC.SITE_TENANTS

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
  ): Promise<SiteTenantPageResponse> {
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
    throw lastError instanceof Error ? lastError : new Error('No se pudo descargar site_tenants.')
  }

  protected async fetchRemote(
    since?: string,
    options: SyncRepositoryOptions = {},
  ): Promise<RemoteSiteTenant[]> {
    const headers = await this.getAuthHeaders()
    const records: RemoteSiteTenant[] = []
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
    records: RemoteSiteTenant[],
    options: SyncRepositoryOptions = {},
  ): Promise<void> {
    const selectedTenantId = await StorageService.getSelectedTenantId()
    if (records.length === 0 && !(options.isFullSync && selectedTenantId)) return

    await getDb().transaction(async (tx) => {
      // ── GUARDIA FK: solo sobre registros activos (los inactivos solo hacen UPDATE) ──
      const activeRecords = records.filter(r => r.habilitado)
      const uniqueSitioIds = [...new Set(activeRecords.map(r => r.idSitio))]

      if (activeRecords.length > 0 && uniqueSitioIds.length > 0) {
        const existingSitios = await tx
          .select({ id_s: tb_sitio.id_s })
          .from(tb_sitio)
          .where(inArray(tb_sitio.id_s, uniqueSitioIds))

        const existingSitioIds = new Set(existingSitios.map(s => s.id_s))
        const missingSitios = uniqueSitioIds.filter(id => !existingSitioIds.has(id))
        if (missingSitios.length > 0) {
          throw new Error(`Sync incompleto: tb_sitio sin IDs requeridos: [${missingSitios.join(', ')}]`)
        }
      }

      // ── RECONCILIACIÓN full sync: desactivar site_tenants del tenant no incluidos ──
      if (options.isFullSync && selectedTenantId) {
        const scopeTenantIds = await getInventoryTenantIds(selectedTenantId)
        const syncedIds = new Set(records.map(r => r.id_st))
        const existingActive = await tx
          .select({ id_st: tb_sitio_tenant.id_st })
          .from(tb_sitio_tenant)
          .where(and(inArray(tb_sitio_tenant.tenantId, scopeTenantIds), eq(tb_sitio_tenant.habilitado, true)))

        const staleIds = existingActive.map(r => r.id_st).filter(id => !syncedIds.has(id))
        for (let i = 0; i < staleIds.length; i += RECONCILE_CHUNK) {
          await tx
            .update(tb_sitio_tenant)
            .set({ habilitado: false })
            .where(inArray(tb_sitio_tenant.id_st, staleIds.slice(i, i + RECONCILE_CHUNK)))
        }
      }

      // ── UPSERT por chunks ──
      const inactiveIds = records.filter(r => !r.habilitado).map(r => r.id_st)

      for (let i = 0; i < activeRecords.length; i += CHUNK) {
        const chunk = activeRecords.slice(i, i + CHUNK)
        await tx
          .insert(tb_sitio_tenant)
          .values(chunk.map(r => ({
            id_st: r.id_st,
            idSitio: r.idSitio,
            tenantId: r.tenantId,
            idTipoZona: r.idTipoZona,
            idTipoSitio: r.idTipoSitio ?? null,
            acronimoSitio: r.acronimoSitio,
            habilitado: r.habilitado,
          })))
          .onConflictDoUpdate({
            target: tb_sitio_tenant.id_st,
            set: {
              idSitio: sql`excluded.idSitio`,
              tenantId: sql`excluded.tenantId`,
              idTipoZona: sql`excluded.idTipoZona`,
              idTipoSitio: sql`excluded.idTipoSitio`,
              acronimoSitio: sql`excluded.acronimoSitio`,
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
          .update(tb_sitio_tenant)
          .set({ habilitado: false })
          .where(inArray(tb_sitio_tenant.id_st, inactiveIds.slice(i, i + CHUNK)))
      }
    })
  }
}
