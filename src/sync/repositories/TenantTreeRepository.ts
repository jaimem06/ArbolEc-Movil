import { getDb } from '@modules/database/config'
import { tb_arbol } from '@db/schema/arbol'
import { tb_caracteristica } from '@db/schema/caracteristica'
import { tb_inconveniente } from '@db/schema/extras'
import { tb_tipo_categoria } from '@db/schema/categorias'
import { tb_especie } from '@db/schema/especie'
import { tb_sitio_seccion } from '@db/schema/sitio'
import { sql, and, eq, inArray } from 'drizzle-orm'
import { SyncableRepository, SyncRepositoryOptions } from '../SyncableRepository'
import { API_CONFIG } from '@config/apiConfig'
import { StorageService } from '@utils/storage'
import { SyncSkipService, SyncSkipOrphan, SyncSkipReason } from '../services/SyncSkipService'
import { LocalVersionStore } from '../LocalVersionStore'
import { INVENTORY_SCOPE_QUERY, getInventoryTenantIds, rememberInventoryTenantIds } from '../inventoryScope'

/**
 * Una sola vez por ejecución de la app: si el backend respondió sin `inconveniences` (anterior al
 * contrato v14), se programa un pull completo de árboles para cuando el backend se actualice. Sin
 * esto, el pull incremental jamás traería los inconvenientes de los árboles ya guardados.
 */
let legacyBackendRepullRequested = false

interface RemoteInconvenience {
  idTipoCategoria: number
  inforExtra?: string | null
}

interface RemoteTree {
  id_a: string
  codigo: string | null
  photoUris?: string[]
  /** Inconvenientes activos (sanidad, problemas físicos, riesgos). Ausente en un backend anterior a v14. */
  inconveniences?: RemoteInconvenience[]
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

// 200 árboles por transacción: ~5 000 parámetros en el upsert de tb_arbol y menos de 15 000 en
// inconvenientes, lejos del límite de SQLite 3.50 (32 766). Cada chunk es atómico (árbol +
// coordenadas + inconvenientes) y entre chunks se cede el hilo a la interfaz.
const CHUNK = 200
const PROGRESS_EVERY = 1
const RECONCILE_CHUNK = 500
const COORD_AND_MEASURE_META_IDS = [2, 3, 5, 6]
const PAGE_LIMIT = 500
const MAX_RETRIES = 3
const RETRY_DELAY_MS = 700
const RETRYABLE_HTTP_STATUS = new Set([408, 429])

/**
 * Transacción real sobre el driver síncrono de expo-sqlite. `db.transaction(async () => …)` de
 * Drizzle hace COMMIT nada más invocar la callback (el driver es síncrono), así que todo lo que se
 * escribía con `await` dentro corría en autocommit: un fsync por sentencia y el hilo de JavaScript
 * bloqueado durante toda la descarga del tenant. Aquí BEGIN/COMMIT envuelven de verdad la callback.
 * Regla: dentro solo sentencias de la base (sus `await` son microtareas que no ceden a la UI); el
 * `setTimeout` que cede el hilo va siempre FUERA, entre transacciones.
 */
const runInTransaction = async <T>(db: ReturnType<typeof getDb>, work: () => Promise<T>): Promise<T> => {
  await db.run(sql`BEGIN IMMEDIATE`)
  try {
    const result = await work()
    await db.run(sql`COMMIT`)
    return result
  } catch (error) {
    try { await db.run(sql`ROLLBACK`) } catch { /* ya revertida */ }
    throw error
  }
}

/** Cede el hilo de JavaScript a la interfaz (gestos, animaciones) entre dos chunks. */
const yieldToUi = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

interface TenantTreePageResponse {
  trees?: RemoteTree[]
  total?: number
  /** Tenants incluidos en el alcance (`?scope=canton`): el activo y los que comparten cantón. */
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
      INVENTORY_SCOPE_QUERY,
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
      if (page === 1) await rememberInventoryTenantIds(await StorageService.getSelectedTenantId(), data.scopeTenantIds)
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

    // true si alguna página activa llegó sin `inconveniences` en ningún árbol (backend anterior a v14).
    let backendWithoutInconveniences = false

    const tx = getDb()
    const skippedOrphanIds = new Set<string>()

    // Alcance del inventario (AsyncStorage) ANTES de abrir la transacción. Dentro de BEGIN IMMEDIATE
    // solo van sentencias de la base: un `await` nativo ahí deja libre el hilo de JavaScript con la
    // transacción abierta, y si el usuario guarda un árbol en ese instante su `db.transaction` falla
    // con "cannot start a transaction within a transaction" (el registro no se guarda) o sus
    // escrituras en autocommit quedan dentro de esta transacción y un ROLLBACK del sync las pierde.
    const scopeTenantIds = options.isFullSync && selectedTenantId
      ? await getInventoryTenantIds(selectedTenantId)
      : null

    // Fase 1 (una transacción): guardia de FK y reconcile de los árboles que ya no vienen.
    await runInTransaction(tx, async () => {
      // ── GUARDIA FK: omitir árboles con especie/sección ausente en vez de abortar el sync ──
      // Un árbol que el servidor devolvió pero cuya especie/sección no está en el catálogo local
      // (catálogo global incompleto, o sección de otro tenant) haría fallar el INSERT y abortaría
      // toda la preparación del tenant. En su lugar se OMITE y se registra para diagnóstico; cuando su
      // especie/sección baje en un sync posterior, aterriza. skippedOrphanIds evita que el reconcile
      // de abajo los marque "deshabilitados" (no fueron eliminados; solo no se pudieron insertar aún).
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

      if (options.isFullSync && selectedTenantId && scopeTenantIds) {
        // Reconciliar sobre todo el alcance descargado (tenant activo + tenants del cantón).
        const syncedTreeIds = new Set(records.map(record => record.id_a))
        const existingActiveRows = await tx
          .select({ id_a: tb_arbol.id_a })
          .from(tb_arbol)
          .where(
            and(
              inArray(tb_arbol.tenantId, scopeTenantIds),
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

    })

    // Tipos de categoría presentes en los inconvenientes de esta sincronización que existen en el
    // catálogo local (una consulta para todas las páginas). PRAGMA foreign_keys = ON: un tipo ausente
    // abortaría la transacción, así que solo se insertan los conocidos; el resto llega en el próximo pull.
    const requestedTypeIds = Array.from(new Set(
      records.flatMap(r => (r.inconveniences ?? []).map(inc => Number(inc.idTipoCategoria)))
        .filter(id => Number.isFinite(id) && id > 0),
    ))
    const knownTypeIds = new Set<number>()
    for (let i = 0; i < requestedTypeIds.length; i += 500) {
      const rows = await tx
        .select({ id: tb_tipo_categoria.id_ctgT })
        .from(tb_tipo_categoria)
        .where(inArray(tb_tipo_categoria.id_ctgT, requestedTypeIds.slice(i, i + 500)))
      rows.forEach(row => knownTypeIds.add(Number(row.id)))
    }
    const unknownTypeIds = new Set<number>()

    // Fase 2: cada chunk es una transacción propia; entre chunks se cede el hilo a la interfaz.
    for (let i = 0; i < records.length; i += CHUNK) {
      const chunk = records.slice(i, i + CHUNK)
      await runInTransaction(tx, async () => {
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
        // Un solo upsert para nuevos y existentes: ON CONFLICT(id_a) actualiza la fila (idInterno
        // se conserva); los ids internos nuevos salen de MAX+1 y los que conflictúan no se consumen.
        // Antes cada árbol ya presente era un UPDATE aparte: miles de sentencias en un re-pull.
        {
          const maxInternalIdResult = await tx
            .select({
              value: sql<number>`COALESCE(MAX(${tb_arbol.idInterno}), 0)`,
            })
            .from(tb_arbol)
          let nextInternalId = Number(maxInternalIdResult[0]?.value ?? 0) + 1

          await tx
            .insert(tb_arbol)
            .values(
              activeRecords.map(r => {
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

      // Inconvenientes del espejo (sanidad, problemas físicos, riesgos): alimentan los filtros de la
      // lista y los contadores del mapa sin conexión. Solo cuando el backend los envía (contrato v14);
      // un backend anterior no trae el campo y se conservan las filas existentes.
      const withInconveniences = activeRecords.filter(r => Array.isArray(r.inconveniences))
      if (withInconveniences.length > 0) {
        await tx
          .delete(tb_inconveniente)
          .where(inArray(tb_inconveniente.idArbol, withInconveniences.map(r => r.id_a)))

        const inconvenienceValues: (typeof tb_inconveniente.$inferInsert)[] = []
        for (const r of withInconveniences) {
          for (const inc of r.inconveniences!) {
            const typeId = Number(inc.idTipoCategoria)
            if (!knownTypeIds.has(typeId)) {
              unknownTypeIds.add(typeId)
              continue
            }
            inconvenienceValues.push({
              idArbol: r.id_a,
              idTipoCategoria: typeId,
              inforExtra: inc.inforExtra ?? null,
              habilitado: true,
            })
          }
        }
        if (inconvenienceValues.length > 0) {
          await tx.insert(tb_inconveniente).values(inconvenienceValues)
        }
      } else if (activeRecords.length > 0) {
        // Sin el campo en ningún árbol: el backend que responde es anterior al contrato v14.
        backendWithoutInconveniences = true
      }

      })

      const chunkIndex = Math.floor(i / CHUNK) + 1
      const isLast = i + CHUNK >= records.length
      if (isLast || chunkIndex % PROGRESS_EVERY === 0) {
        options.onProgress?.({
          resource: this.resourceName,
          phase: 'persisting',
          count: Math.min(i + CHUNK, records.length),
          totalCount: records.length,
        })
      }
      if (!isLast) await yieldToUi()
    }

    // Los árboles que sí aterrizaron dejan de ser huérfanos: purgar su registro de skip para que el
    // conteo (SyncSkipService.countByReason) refleje el estado actual y mida el efecto del fix.
    await runInTransaction(tx, () => SyncSkipService.clearResolved(tx, records.map(r => r.id_a)))

    if (unknownTypeIds.size > 0) {
      console.warn(`[TreeSync] inconvenientes con tipos ausentes del catálogo local (se omiten): [${[...unknownTypeIds].join(', ')}]`)
    }

    if (backendWithoutInconveniences && !legacyBackendRepullRequested) {
      legacyBackendRepullRequested = true
      try {
        // Una sola descarga completa por versión del contrato (marca persistente): contra un backend
        // que sigue sin el campo no se vuelve a bajar todo el tenant en cada arranque.
        if (await LocalVersionStore.requestTreeContractRepull()) {
          console.warn('[TreeSync] el backend no envió "inconveniences" (anterior a tenant_locations_v14): se programó una descarga completa para la próxima sincronización.')
        }
      } catch (error) {
        console.warn('[TreeSync] no se pudo programar la descarga completa de árboles:', error)
      }
    } else if (!backendWithoutInconveniences && records.length > 0) {
      // El backend ya envía el campo: si el espejo se llenó con uno antiguo, una descarga completa
      // rellena los inconvenientes de los árboles que el pull incremental no vuelve a traer.
      try {
        if (await LocalVersionStore.completeTreeContractRepull()) {
          console.warn('[TreeSync] el backend ya envía "inconveniences": se programó una descarga completa para completar el espejo.')
        }
      } catch (error) {
        console.warn('[TreeSync] no se pudo programar la descarga completa de árboles:', error)
      }
    }
  }
}
