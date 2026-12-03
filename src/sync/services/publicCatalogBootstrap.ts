import NetInfo, { NetInfoState } from '@react-native-community/netinfo'
import { count } from 'drizzle-orm'
import { tb_meta_caracteristica } from '@db/schema/caracteristica'
import { tb_categoria, tb_tipo_categoria } from '@db/schema/categorias'
import { tb_especie } from '@db/schema/especie'
import { tb_familia } from '@db/schema/familia'
import { tb_tipo_sitio, tb_tipo_zona } from '@db/schema/sitio'
import { getDb } from '@modules/database/config'
import { LocalVersionStore } from '../LocalVersionStore'
import { SyncCoordinator } from '../SyncCoordinator'
import { refreshMetaFeatures } from './MetaFeatureCatalogService'

// Públicos y sin datos de ningún tenant. `sites` queda fuera: GET /site no filtra los tenants privados.
export const PUBLIC_CATALOG_RESOURCES = [
  'families', 'species', 'pseudonyms', 'categories', 'category_types', 'zone_types', 'site_types',
]

// Sin estas tablas no se puede registrar. tb_pseudonimo no cuenta: puede estar vacía de verdad.
const REQUIRED_CATALOG_TABLES = [
  tb_familia, tb_especie, tb_categoria, tb_tipo_categoria, tb_tipo_zona, tb_tipo_sitio, tb_meta_caracteristica,
]

// Los fetch de catálogos no tienen timeout: la pantalla no puede quedarse esperando sin salida.
const FIRST_RUN_TIMEOUT_MS = 90_000

export type FirstRunOutcome = 'ready' | 'offline' | 'failed'

export const isOnline = (state: NetInfoState): boolean =>
  Boolean(state.isConnected) && state.isInternetReachable !== false

const hasRows = async (table: (typeof REQUIRED_CATALOG_TABLES)[number]): Promise<boolean> => {
  const [row] = await getDb().select({ total: count() }).from(table)
  return Number(row?.total ?? 0) > 0
}

/** Una instalación con catálogos nunca se bloquea, aunque le falte la versión de alguno. */
export const hasUsablePublicCatalogs = async (): Promise<boolean> => {
  try {
    const tablesWithRows = await Promise.all(REQUIRED_CATALOG_TABLES.map(hasRows))
    return tablesWithRows.every(Boolean)
  } catch (error) {
    console.warn('[PublicCatalogs] No se pudieron revisar los catálogos locales:', error)
    return true
  }
}

const needsDownload = async (): Promise<boolean> => {
  const versions = await LocalVersionStore.getAll()
  if (PUBLIC_CATALOG_RESOURCES.some(resource => !versions[resource])) return true
  return !(await hasRows(tb_meta_caracteristica))
}

const downloadPublicCatalogs = async (): Promise<void> => {
  const results = await SyncCoordinator.sync(PUBLIC_CATALOG_RESOURCES)
  for (const { resource, error } of results) {
    if (error) console.warn(`[PublicCatalogs] ${resource} no se descargó:`, error)
  }
  await refreshMetaFeatures()
}

let activeRun: Promise<void> | null = null

/** Descarga lo que falte, sin sesión. Sin red no hace nada. Solo corre una ejecución a la vez. */
export const ensurePublicCatalogs = (): Promise<void> => {
  activeRun ??= (async () => {
    try {
      if (!isOnline(await NetInfo.fetch())) return
      if (await needsDownload()) await downloadPublicCatalogs()
    } catch (error) {
      console.warn('[PublicCatalogs] Descarga pendiente; se reintenta con la próxima conexión:', error)
    } finally {
      activeRun = null
    }
  })()
  return activeRun
}

const waitAtMost = (work: Promise<void>, timeoutMs: number): Promise<void> => {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<void>(resolve => { timer = setTimeout(resolve, timeoutMs) })
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer))
}

/** Decide si la app puede abrir o si debe pedir conexión para la primera configuración. */
export const runFirstRunSetup = async (): Promise<FirstRunOutcome> => {
  if (await hasUsablePublicCatalogs()) return 'ready'
  if (!isOnline(await NetInfo.fetch())) return 'offline'
  await waitAtMost(ensurePublicCatalogs(), FIRST_RUN_TIMEOUT_MS)
  return (await hasUsablePublicCatalogs()) ? 'ready' : 'failed'
}

/** Reintenta al recuperar la red, sin repetir en bucle mientras la conexión siga igual. */
export const shouldRetryFirstRun = (wasOnline: boolean | null, nowOnline: boolean): boolean =>
  nowOnline && wasOnline !== true
