import { sql } from 'drizzle-orm'
import { API_CONFIG } from '@config/apiConfig'
import { tb_meta_caracteristica } from '@db/schema/caracteristica'
import { getDb } from '@modules/database/config'

const META_FEATURE_TIMEOUT_MS = 20_000

interface RemoteMetaFeature {
  id_mc: number
  key: string
  nombre: string
  tipo_dato: string
  u_medida: string | null
  habilitado: number | boolean
}

/**
 * Descarga el catálogo de metacaracterísticas. Va aparte de SyncCoordinator porque el manifest no
 * lo versiona, y el coordinador ignora lo que no está en él. Es público: no lleva Authorization.
 */
export const refreshMetaFeatures = async (): Promise<number> => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), META_FEATURE_TIMEOUT_MS)
  let records: RemoteMetaFeature[]
  try {
    const response = await fetch(API_CONFIG.METADATA.FEATURES, { signal: controller.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const body = await response.json()
    records = body?.res ?? []
  } finally {
    clearTimeout(timer)
  }
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('El servidor devolvió el catálogo de metacaracterísticas vacío.')
  }

  await getDb()
    .insert(tb_meta_caracteristica)
    .values(records.map(record => ({
      id_mc: record.id_mc,
      key: record.key,
      nombre: record.nombre,
      tipo_dato: record.tipo_dato,
      u_medida: record.u_medida ?? null,
      habilitado: Boolean(record.habilitado),
    })))
    .onConflictDoUpdate({
      target: tb_meta_caracteristica.id_mc,
      set: {
        key: sql`excluded.key`,
        nombre: sql`excluded.nombre`,
        tipo_dato: sql`excluded.tipo_dato`,
        u_medida: sql`excluded.u_medida`,
        habilitado: sql`excluded.habilitado`,
      },
    })
  return records.length
}
