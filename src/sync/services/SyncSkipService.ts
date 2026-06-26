import { getDb } from '@modules/database/config'
import { tb_arbol_sync_skip } from '@db/schema/syncSkip'
import { sql, eq, inArray } from 'drizzle-orm'

type Database = ReturnType<typeof getDb>
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
type DbExecutor = Database | Transaction

export type SyncSkipReason =
  | 'missingSpecies'
  | 'missingSection'
  | 'missingSpecies,missingSection'

export interface SyncSkipOrphan {
  id_a: string
  idEspecie: number
  idSitioSeccion: number
  reason: SyncSkipReason
}

// SQLite limita el número de variables por statement (~999). Particionar los IN.
const DELETE_CHUNK = 500

/**
 * Persiste/limpia el registro de árboles omitidos por FK ausente durante el sync.
 * Colabora con TenantTreeRepository.upsertAll recibiendo su `tx` para mantener atomicidad.
 * Ver tb_arbol_sync_skip para la semántica de `reason`.
 */
export const SyncSkipService = {
  /**
   * Registra (idempotente por id_a) los árboles omitidos en este sync.
   * Re-detectar el mismo huérfano actualiza su fila, no la duplica.
   */
  async recordSkips(
    tx: DbExecutor,
    params: { tenantId: number | null; orphans: SyncSkipOrphan[] },
  ): Promise<void> {
    const { tenantId, orphans } = params
    if (orphans.length === 0) return

    const now = new Date()
    const values = orphans.map(orphan => ({
      id_a: orphan.id_a,
      tenantId,
      idEspecie: orphan.idEspecie,
      idSitioSeccion: orphan.idSitioSeccion,
      reason: orphan.reason,
      detectedAt: now,
    }))

    await tx
      .insert(tb_arbol_sync_skip)
      .values(values)
      .onConflictDoUpdate({
        target: tb_arbol_sync_skip.id_a,
        set: {
          tenantId: sql`excluded.tenantId`,
          idEspecie: sql`excluded.idEspecie`,
          idSitioSeccion: sql`excluded.idSitioSeccion`,
          reason: sql`excluded.reason`,
          detectedAt: sql`excluded.detectedAt`,
        },
      })
  },

  /**
   * Elimina del registro los árboles que ya aterrizaron (dejaron de ser huérfanos),
   * para que el conteo refleje el estado actual y permita medir el efecto del fix.
   */
  async clearResolved(tx: DbExecutor, syncedTreeIds: string[]): Promise<void> {
    if (syncedTreeIds.length === 0) return
    for (let i = 0; i < syncedTreeIds.length; i += DELETE_CHUNK) {
      const chunk = syncedTreeIds.slice(i, i + DELETE_CHUNK)
      await tx.delete(tb_arbol_sync_skip).where(inArray(tb_arbol_sync_skip.id_a, chunk))
    }
  },

  /**
   * Conteo de huérfanos vigentes por motivo para un tenant. Diagnóstico/verificación.
   * `missingSection` (incl. el combinado) es el residuo cross-tenant reportable al backend.
   */
  async countByReason(
    tenantId: number,
  ): Promise<{ missingSpecies: number; missingSection: number; total: number }> {
    const rows = await getDb()
      .select({ reason: tb_arbol_sync_skip.reason, count: sql<number>`count(*)` })
      .from(tb_arbol_sync_skip)
      .where(eq(tb_arbol_sync_skip.tenantId, tenantId))
      .groupBy(tb_arbol_sync_skip.reason)

    let missingSpecies = 0
    let missingSection = 0
    let total = 0
    for (const row of rows) {
      const count = Number(row.count) || 0
      total += count
      if (row.reason.includes('missingSpecies')) missingSpecies += count
      if (row.reason.includes('missingSection')) missingSection += count
    }
    return { missingSpecies, missingSection, total }
  },
}
