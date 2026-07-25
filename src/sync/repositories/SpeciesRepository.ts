import { getDb } from '@modules/database/config'
import { tb_especie } from '@db/schema/especie'
import { tb_pseudonimo } from '@db/schema/extras'
import { tb_arbol } from '@db/schema/arbol'
import { tb_arbol_local } from '@db/schema/local_drafts'
import { eq, inArray, sql } from 'drizzle-orm'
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

/** Clave de comparación de nombre científico: trim + minúsculas (igual semántica que insertLocalSpecie). */
const speciesNameKey = (name: string): string => name.trim().toLowerCase()

/** Normaliza nombre común ignorando tildes/mayúsculas (NFD), igual que normalizeForCompare en localSelectService. */
const commonNameKey = (name: string): string =>
  name.normalize('NFD').replace(new RegExp('[\\u0300-\\u036f]', 'g'), '').trim().toLowerCase()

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

    // 1) Deduplicar el payload por nombre_cientifico. tb_especie tiene índice único global en
    //    nombre_cientifico; dos filas del servidor con el mismo nombre romperían el INSERT. Defensa
    //    ante inconsistencias del backend: conservar la primera y avisar.
    const dedupedByName = new Map<string, RemoteSpecie>()
    for (const r of records) {
      const key = speciesNameKey(r.nombre_cientifico)
      const existing = dedupedByName.get(key)
      if (existing && existing.id_e !== r.id_e) {
        console.warn(
          `[SpeciesRepository] nombre_cientifico duplicado en payload: "${r.nombre_cientifico}" ` +
          `(id ${existing.id_e} vs ${r.id_e}); se conserva ${existing.id_e}`,
        )
        continue
      }
      dedupedByName.set(key, r)
    }
    const deduped = Array.from(dedupedByName.values())

    await getDb().transaction(async (tx) => {
      // Índice en memoria de especies locales por nombre normalizado: evita escanear tb_especie por
      // cada registro entrante en payloads grandes (Loja).
      const localRows = await tx
        .select({ id: tb_especie.id_e, nombre: tb_especie.nombre_cientifico })
        .from(tb_especie)
      const localIdByName = new Map<string, number>()
      for (const row of localRows) localIdByName.set(speciesNameKey(row.nombre), row.id)

      // 2) Reconciliar colisiones por nombre: una fila local con el mismo nombre_cientifico pero
      //    distinto id_e (típicamente la especie creada offline con id negativo pendiente, ya creada
      //    en el servidor con id positivo). Sin esto, el INSERT del id positivo viola el índice único
      //    y el sync aborta. Se remapean las referencias y se borra la fila vieja.
      for (const r of deduped) {
        const localId = localIdByName.get(speciesNameKey(r.nombre_cientifico))
        if (localId === undefined || localId === r.id_e) continue
        await this.reconcileSpecieIdCollision(tx, localId, r.id_e)
      }

      // 3) Upsert idempotente por PK (id_e). Tras la reconciliación el índice único ya está libre.
      const values = deduped.map(r => ({
        id_e: r.id_e,
        nombre_cientifico: r.nombre_cientifico,
        clasificador: r.clasificador ?? null,
        idFamilia: r.idFamilia,
        habilitado: Boolean(r.habilitado),
        estado_validacion: r.estado_validacion ?? 'verificado',
      }))

      // Upsert en chunks (convención del base para payloads grandes tipo Loja; no altera la semántica
      // de reconciliación, solo evita el límite de variables de SQLite en un INSERT masivo).
      const chunkSize = 500
      for (let i = 0; i < values.length; i += chunkSize) {
        const chunk = values.slice(i, i + chunkSize)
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
          })
      }
    })
  }

  /**
   * Reasigna las referencias de una especie local (oldId, típicamente negativa pendiente) al id del
   * servidor (newId) y borra la fila local vieja para liberar el índice único de nombre_cientifico.
   * El remapeo va ANTES del DELETE: con FK activas, borrar la especie con pseudónimos colgando fallaría.
   */
  private async reconcileSpecieIdCollision(tx: any, oldId: number, newId: number): Promise<void> {
    // tb_pseudonimo (FK a especie): remapear oldId→newId deduplicando por nombre_comun bajo la especie
    // destino — tb_pseudonimo no tiene único en nombre_comun, así que el remapeo podría dejar dos filas
    // iguales (la pendiente + la que bajará PseudonymRepository). Si ya existe el nombre bajo newId,
    // borrar la pendiente; si no, remapearla.
    const oldPseudonyms = await tx
      .select({ id: tb_pseudonimo.id_ps, nombre: tb_pseudonimo.nombre_comun })
      .from(tb_pseudonimo)
      .where(eq(tb_pseudonimo.idEspecie, oldId))

    if (oldPseudonyms.length > 0) {
      const destPseudonyms = await tx
        .select({ nombre: tb_pseudonimo.nombre_comun })
        .from(tb_pseudonimo)
        .where(eq(tb_pseudonimo.idEspecie, newId))
      const destNames = new Set<string>(destPseudonyms.map((p: { nombre: string }) => commonNameKey(p.nombre)))

      const toDelete: number[] = []
      const toRemap: number[] = []
      for (const p of oldPseudonyms as { id: number; nombre: string }[]) {
        if (destNames.has(commonNameKey(p.nombre))) toDelete.push(p.id)
        else toRemap.push(p.id)
      }
      if (toDelete.length > 0) {
        await tx.delete(tb_pseudonimo).where(inArray(tb_pseudonimo.id_ps, toDelete))
      }
      if (toRemap.length > 0) {
        await tx.update(tb_pseudonimo).set({ idEspecie: newId }).where(inArray(tb_pseudonimo.id_ps, toRemap))
      }
    }

    // tb_arbol_local (sin FK): registro pendiente aún sin pushear que apunta a la especie negativa.
    await tx.update(tb_arbol_local).set({ idEspecie: newId }).where(eq(tb_arbol_local.idEspecie, oldId))
    // tb_arbol (espejo, defensivo): el espejo casi siempre trae ids positivos, pero se cubre por si acaso.
    await tx.update(tb_arbol).set({ idEspecie: newId }).where(eq(tb_arbol.idEspecie, oldId))

    // Borrar la especie local vieja: libera el índice único de nombre_cientifico para el upsert.
    await tx.delete(tb_especie).where(eq(tb_especie.id_e, oldId))
  }
}
