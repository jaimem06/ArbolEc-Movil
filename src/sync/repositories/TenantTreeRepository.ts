import { getDb } from '@modules/database/config'
import { tb_arbol } from '@db/schema/arbol'
import { tb_caracteristica } from '@db/schema/caracteristica'
import { tb_especie } from '@db/schema/especie'
import { tb_sitio_seccion } from '@db/schema/sitio'
import { sql, and, eq, inArray } from 'drizzle-orm'
import { SyncableRepository, SyncRepositoryOptions } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'
import { StorageService } from '@utils/storage'
import { SyncSkipService, SyncSkipOrphan, SyncSkipReason } from '../services/SyncSkipService'

interface RemoteTree {
  id_a: string
  codigo: string | null
  photoUris?: string[]
  arbolVerificado: boolean
  estadoRegistro: string | null
  observacionesRevision: unknown | null
  comentario: string | null
  googleCode: string | null
  googleCodeSuffix: string | null
  codeMode: string | null
  vivo: boolean
  idEspecie: number
  idSitioSeccion: number
  tenantId: number | null
  colectorRegistro: string
  idUsuarioHabilito: string
  habilitado: boolean
  fechaRegistro: string | null
  fecha_actualizo: string | null
  deleted_at: string | null
  reason_deleted: string | null
  biomasaCalculada: number | null
  biomasaValida: boolean
  lat: number | null
  lng: number | null
  dap: number | null
  ht: number | null
  // null = árbol real/permanente; != null = árbol de una sesión de prueba (evento público).
  eventId: number | null
}

// Serializa observacionesRevision (array/objeto del backend) a JSON string para SQLite, o null.
const toObsJson = (value: unknown): string | null => {
  if (value == null) return null
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return null
  }
}

const CHUNK = 50
const PROGRESS_EVERY = 2
const RECONCILE_CHUNK = 500
const COORD_AND_MEASURE_META_IDS = [2, 3, 5, 6]
const PAGE_LIMIT = 500
const MAX_RETRIES = 3
const RETRY_DELAY_MS = 700
const RETRYABLE_HTTP_STATUS = new Set([408, 429])

interface TenantTreePageResponse {
  trees?: RemoteTree[]
  total?: number
  pagination?: {
    page: number
    limit: number
    total: number
    totalPages: number
    hasMore: boolean
    nextPage: number | null
  }
}

// Hermes (React Native) rechaza el formato MySQL DATETIME 'YYYY-MM-DD HH:MM:SS' (espacio en vez de T).
// Sequelize a veces devuelve fechas así → new Date() daría Invalid Date. Normalizamos a ISO 8601 antes.
const toDate = (value?: string | null): Date | null => {
  if (!value) return null
  let candidate = value.trim()
  const mysqlMatch = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)(Z|[+-]\d{2}:?\d{2})?$/.exec(candidate)
  if (mysqlMatch) {
    candidate = `${mysqlMatch[1]}T${mysqlMatch[2]}${mysqlMatch[3] ?? 'Z'}`
  }
  const date = new Date(candidate)
  return Number.isNaN(date.getTime()) ? null : date
}

const sleep = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms))

export class TenantTreeRepository extends SyncableRepository<RemoteTree, typeof tb_arbol.$inferInsert> {
  readonly resourceName = 'trees'
  readonly remoteEndpoint = API_CONFIG.TREE.TENANT_LOCATIONS

  async getVersionKey(): Promise<string> {
    const tenantId = await StorageService.getSelectedTenantId()
    return tenantId ? `${this.resourceName}:tenant:${tenantId}` : this.resourceName
  }

  private buildPageUrl(page: number, since?: string): string {
    const params = [
      `page=${page}`,
      `limit=${PAGE_LIMIT}`,
    ]

    if (since) {
      params.unshift(`since=${encodeURIComponent(since)}`)
    }

    const separator = this.remoteEndpoint.includes('?') ? '&' : '?'
    return `${this.remoteEndpoint}${separator}${params.join('&')}`
  }

  private async fetchPage(
    url: string,
    headers: Record<string, string>,
  ): Promise<TenantTreePageResponse> {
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
        if (error?.retryable === false || attempt === MAX_RETRIES) {
          throw error
        }
        await sleep(RETRY_DELAY_MS * attempt)
      }
    }

    throw lastError instanceof Error ? lastError : new Error('No se pudo descargar árboles.')
  }

  protected async fetchRemote(
    since?: string,
    options: SyncRepositoryOptions = {},
  ): Promise<RemoteTree[]> {
    const headers = await this.getAuthHeaders()
    const records: RemoteTree[] = []
    let page = 1
    let hasMore = true

    while (hasMore) {
      options.onProgress?.({
        resource: this.resourceName,
        phase: 'fetching',
        count: records.length,
        totalCount: options.expectedCount,
      })

      const data = await this.fetchPage(this.buildPageUrl(page, since), headers)
      const pageRecords = Array.isArray(data.trees) ? data.trees : []
      records.push(...pageRecords)
      const pagination = data.pagination
      const total = Number(data.total ?? pagination?.total ?? records.length)

      options.onProgress?.({
        resource: this.resourceName,
        phase: 'fetching',
        count: records.length,
        totalCount: total,
      })

      hasMore = pagination
        ? pagination.hasMore
        : pageRecords.length === PAGE_LIMIT && records.length < total
      page = pagination?.nextPage ?? page + 1
    }

    return records
  }

  protected async upsertAll(
    records: RemoteTree[],
    options: SyncRepositoryOptions = {},
  ): Promise<void> {
    const selectedTenantId = await StorageService.getSelectedTenantId()
    const resolveTenantId = (record: RemoteTree): number | null =>
      record.tenantId ?? selectedTenantId ?? null

    if (records.length === 0 && !(options.isFullSync && selectedTenantId)) return

    await getDb().transaction(async (tx) => {
      // ── GUARDIA FK: omitir árboles con especie/sección ausente en vez de abortar el sync ──
      // Un árbol que el servidor devolvió pero cuya especie/sección no está en el catálogo local
      // (catálogo global incompleto, o sección de otro tenant) haría fallar el INSERT y abortaría
      // toda la preparación del tenant. En su lugar se OMITE y se registra para diagnóstico; cuando su
      // especie/sección baje en un sync posterior, aterriza. skippedOrphanIds evita que el reconcile
      // de abajo los marque "deshabilitados" (no fueron eliminados; solo no se pudieron insertar aún).
      const skippedOrphanIds = new Set<string>()
      const activeRecordsForValidation = records.filter(r => r.habilitado && !r.deleted_at)
      if (activeRecordsForValidation.length > 0) {
        const uniqueSectionIds = [...new Set(activeRecordsForValidation.map(r => r.idSitioSeccion))]
        const uniqueSpeciesIds = [...new Set(activeRecordsForValidation.map(r => r.idEspecie))]

        // Secuencial (no Promise.all): expo-sqlite puede ser frágil con concurrencia.
        const existingSections = await tx
          .select({ id_ss: tb_sitio_seccion.id_ss })
          .from(tb_sitio_seccion)
          .where(inArray(tb_sitio_seccion.id_ss, uniqueSectionIds))
        const existingSpecies = await tx
          .select({ id_e: tb_especie.id_e })
          .from(tb_especie)
          .where(inArray(tb_especie.id_e, uniqueSpeciesIds))

        const existingSectionIds = new Set(existingSections.map(s => s.id_ss))
        const existingSpeciesIds = new Set(existingSpecies.map(s => s.id_e))
        const missingSections = uniqueSectionIds.filter(id => !existingSectionIds.has(id))
        const missingSpecies = uniqueSpeciesIds.filter(id => !existingSpeciesIds.has(id))

        if (missingSections.length > 0 || missingSpecies.length > 0) {
          const missingSectionSet = new Set(missingSections)
          const missingSpeciesSet = new Set(missingSpecies)
          const isOrphan = (r: RemoteTree): boolean =>
            Boolean(r.habilitado) && !r.deleted_at &&
            (missingSectionSet.has(r.idSitioSeccion) || missingSpeciesSet.has(r.idEspecie))

          const skipped = records.filter(isOrphan)
          skipped.forEach(r => skippedOrphanIds.add(r.id_a))
          console.warn(
            `[TenantTreeRepository] Omitiendo ${skipped.length} árbol(es) con FK ausente y continuando el sync. ` +
            `Secciones faltantes: [${missingSections.join(', ')}]; especies faltantes: [${missingSpecies.join(', ')}].`,
          )

          // Persistir los omitidos para medir cobertura y separar la causa arreglable (missingSpecies)
          // de la cross-tenant (missingSection, reportable al backend).
          const orphansToRecord: SyncSkipOrphan[] = skipped.map(r => {
            const lacksSpecies = missingSpeciesSet.has(r.idEspecie)
            const lacksSection = missingSectionSet.has(r.idSitioSeccion)
            const reason: SyncSkipReason =
              lacksSpecies && lacksSection
                ? 'missingSpecies,missingSection'
                : lacksSpecies
                  ? 'missingSpecies'
                  : 'missingSection'
            return { id_a: r.id_a, idEspecie: r.idEspecie, idSitioSeccion: r.idSitioSeccion, reason }
          })
          await SyncSkipService.recordSkips(tx, { tenantId: selectedTenantId, orphans: orphansToRecord })

          records = records.filter(r => !isOrphan(r))
        }
      }
      // ──────────────────────────────────────────────────────────────────────

      if (options.isFullSync && selectedTenantId) {
        const syncedTreeIds = new Set(records.map(record => record.id_a))
        const existingActiveRows = await tx
          .select({ id_a: tb_arbol.id_a })
          .from(tb_arbol)
          .where(
            and(
              eq(tb_arbol.tenantId, selectedTenantId),
              eq(tb_arbol.habilitado, true),
              sql`${tb_arbol.deleted_at} IS NULL`,
            )
          )

        // Stale = activo localmente y ausente del full sync, PERO no si solo se omitió por FK ausente
        // (sigue siendo del tenant; deshabilitarlo sería un falso positivo del reconcile).
        const staleTreeIds = existingActiveRows
          .map(row => row.id_a)
          .filter(id => !syncedTreeIds.has(id) && !skippedOrphanIds.has(id))

        for (let i = 0; i < staleTreeIds.length; i += RECONCILE_CHUNK) {
          await tx
            .update(tb_arbol)
            .set({
              habilitado: false,
              fecha_actualizo: new Date(),
              reason_deleted: 'No incluido en la sincronización completa del tenant.',
            })
            .where(inArray(tb_arbol.id_a, staleTreeIds.slice(i, i + RECONCILE_CHUNK)))
        }
      }

      for (let i = 0; i < records.length; i += CHUNK) {
        const chunk = records.slice(i, i + CHUNK)
        const activeRecords = chunk.filter(r => r.habilitado && !r.deleted_at)
        const inactiveIds = chunk
          .filter(r => !r.habilitado || r.deleted_at)
          .map(r => r.id_a)

        const activeIds = activeRecords.map(r => r.id_a)

        // ── LIBERAR SLOT codigo_UNIQUE ──
        // codigo tiene índice UNIQUE GLOBAL. El upsert mergea por id_a, pero un codigo entrante
        // puede estar ocupado por OTRA fila local (fantasma deshabilitado, sobrante de otro tenant,
        // o codigo reasignado en el servidor). Sin liberar, el UPDATE/INSERT de abajo choca con
        // "UNIQUE constraint failed: tb_arbol.codigo" y aborta toda la transacción.
        // Se libera con NULL (no DELETE: tb_arbol.id_a tiene FKs entrantes). Cada fila cuyo codigo
        // se nulea aquí o (a) se reescribe en este mismo chunk con su codigo correcto, o (b) es un
        // fantasma que el reconcile ya marcó habilitado=false y queda sin codigo (correcto).
        const incomingCodigos = activeRecords
          .map(r => r.codigo)
          .filter((c): c is string => c != null)

        if (incomingCodigos.length > 0) {
          await tx
            .update(tb_arbol)
            .set({ codigo: null })
            .where(inArray(tb_arbol.codigo, incomingCodigos))
        }

        if (activeRecords.length > 0) {
          const existingInternalIds = await tx
            .select({
              id_a: tb_arbol.id_a,
              idInterno: tb_arbol.idInterno,
            })
            .from(tb_arbol)
            .where(inArray(tb_arbol.id_a, activeIds))

          const internalIdByTreeId = new Map(
            existingInternalIds.map(row => [row.id_a, row.idInterno])
          )
          const recordsToUpdate = activeRecords.filter(r => internalIdByTreeId.has(r.id_a))
          const recordsToInsert = activeRecords.filter(r => !internalIdByTreeId.has(r.id_a))

          for (const r of recordsToUpdate) {
            await tx
              .update(tb_arbol)
              .set({
                codigo: r.codigo ?? null,
                ...(Array.isArray(r.photoUris) ? { foto: JSON.stringify(r.photoUris) } : {}),
                arbolVerificado: r.arbolVerificado,
                estadoRegistro: r.estadoRegistro ?? 'no_verificado',
                observacionesRevision: toObsJson(r.observacionesRevision),
                comentario: r.comentario ?? null,
                eventId: r.eventId ?? null,
                googleCode: r.googleCode ?? null,
                googleCodeSuffix: r.googleCodeSuffix ?? null,
                codeMode: r.codeMode ?? 'PLUS_CODE',
                vivo: r.vivo,
                idEspecie: r.idEspecie,
                idSitioSeccion: r.idSitioSeccion,
                tenantId: resolveTenantId(r),
                habilitado: r.habilitado,
                colectorRegistro: r.colectorRegistro,
                idUsuarioHabilito: r.idUsuarioHabilito,
                fechaRegistro: toDate(r.fechaRegistro),
                fecha_actualizo: toDate(r.fecha_actualizo),
                deleted_at: r.deleted_at ?? null,
                reason_deleted: r.reason_deleted ?? null,
                biomasaCalculada: r.biomasaCalculada ?? null,
                biomasaValida: r.biomasaValida,
              })
              .where(eq(tb_arbol.id_a, r.id_a))
          }

          if (recordsToInsert.length > 0) {
            const maxInternalIdResult = await tx
              .select({
                value: sql<number>`COALESCE(MAX(${tb_arbol.idInterno}), 0)`,
              })
              .from(tb_arbol)
            let nextInternalId = Number(maxInternalIdResult[0]?.value ?? 0) + 1

            await tx
              .insert(tb_arbol)
              .values(
                recordsToInsert.map(r => {
                  return {
                    idInterno: nextInternalId++,
                    id_a: r.id_a,
                    codigo: r.codigo ?? null,
                    foto: Array.isArray(r.photoUris) ? JSON.stringify(r.photoUris) : null,
                    arbolVerificado: r.arbolVerificado,
                    estadoRegistro: r.estadoRegistro ?? 'no_verificado',
                    observacionesRevision: toObsJson(r.observacionesRevision),
                    comentario: r.comentario ?? null,
                    eventId: r.eventId ?? null,
                    googleCode: r.googleCode ?? null,
                    googleCodeSuffix: r.googleCodeSuffix ?? null,
                    codeMode: r.codeMode ?? 'PLUS_CODE',
                    vivo: r.vivo,
                    idEspecie: r.idEspecie,
                    idSitioSeccion: r.idSitioSeccion,
                    tenantId: resolveTenantId(r),
                    habilitado: r.habilitado,
                    colectorRegistro: r.colectorRegistro,
                    idUsuarioHabilito: r.idUsuarioHabilito,
                    fechaRegistro: toDate(r.fechaRegistro),
                    fecha_actualizo: toDate(r.fecha_actualizo),
                    deleted_at: r.deleted_at ?? null,
                    reason_deleted: r.reason_deleted ?? null,
                    biomasaCalculada: r.biomasaCalculada ?? null,
                    biomasaValida: r.biomasaValida,
                  }
                })
              )
              .onConflictDoUpdate({
                target: tb_arbol.id_a,
                set: {
                  codigo: sql`excluded.codigo`,
                  foto: sql`COALESCE(excluded.foto, ${tb_arbol.foto})`,
                  arbolVerificado: sql`excluded.arbolVerificado`,
                  estadoRegistro: sql`excluded.estadoRegistro`,
                  observacionesRevision: sql`excluded.observacionesRevision`,
                  comentario: sql`excluded.comentario`,
                  eventId: sql`excluded.eventId`,
                  googleCode: sql`excluded.googleCode`,
                  googleCodeSuffix: sql`excluded.googleCodeSuffix`,
                  codeMode: sql`excluded.codeMode`,
                  vivo: sql`excluded.vivo`,
                  idEspecie: sql`excluded.idEspecie`,
                  idSitioSeccion: sql`excluded.idSitioSeccion`,
                  tenantId: sql`excluded.tenantId`,
                  habilitado: sql`excluded.habilitado`,
                  colectorRegistro: sql`excluded.colectorRegistro`,
                  idUsuarioHabilito: sql`excluded.idUsuarioHabilito`,
                  fechaRegistro: sql`excluded.fechaRegistro`,
                  fecha_actualizo: sql`excluded.fecha_actualizo`,
                  deleted_at: sql`excluded.deleted_at`,
                  reason_deleted: sql`excluded.reason_deleted`,
                  biomasaCalculada: sql`excluded.biomasaCalculada`,
                  biomasaValida: sql`excluded.biomasaValida`,
                },
              })
          }
        }

        if (inactiveIds.length > 0) {
          for (const id of inactiveIds) {
            const record = chunk.find(r => r.id_a === id)
            await tx
              .update(tb_arbol)
              .set({
                habilitado: false,
                deleted_at: record?.deleted_at ?? null,
                reason_deleted: record?.reason_deleted ?? null,
                fecha_actualizo: toDate(record?.fecha_actualizo),
              })
              .where(eq(tb_arbol.id_a, id))
          }
        }

        if (activeIds.length > 0) {
          await tx
            .delete(tb_caracteristica)
            .where(
              and(
                inArray(tb_caracteristica.idArbol, activeIds),
                inArray(tb_caracteristica.idMetaCaracteristica, COORD_AND_MEASURE_META_IDS)
              )
            )
        }

        const coordValues: (typeof tb_caracteristica.$inferInsert)[] = []
        for (const r of activeRecords) {
          if (r.lat != null) {
            coordValues.push({ idArbol: r.id_a, idMetaCaracteristica: 3, valor: String(r.lat), habilitado: true })
          }
          if (r.lng != null) {
            coordValues.push({ idArbol: r.id_a, idMetaCaracteristica: 2, valor: String(r.lng), habilitado: true })
          }
          if (r.dap != null) {
            coordValues.push({ idArbol: r.id_a, idMetaCaracteristica: 5, valor: String(r.dap), habilitado: true })
          }
          if (r.ht != null) {
            coordValues.push({ idArbol: r.id_a, idMetaCaracteristica: 6, valor: String(r.ht), habilitado: true })
          }
        }
        if (coordValues.length > 0) {
          await tx.insert(tb_caracteristica).values(coordValues)
        }

        const chunkIndex = Math.floor(i / CHUNK) + 1
        const isLast = i + CHUNK >= records.length
        if (isLast || chunkIndex % PROGRESS_EVERY === 0) {
          options.onProgress?.({
            resource: this.resourceName,
            phase: 'persisting',
            count: Math.min(i + CHUNK, records.length),
            totalCount: records.length,
          })
          await new Promise<void>(resolve => setTimeout(resolve, 0))
        }
      }

      // Los árboles que sí aterrizaron dejan de ser huérfanos: purgar su registro de skip para que el
      // conteo (SyncSkipService.countByReason) refleje el estado actual y mida el efecto del fix.
      await SyncSkipService.clearResolved(tx, records.map(r => r.id_a))
    })
  }
}
