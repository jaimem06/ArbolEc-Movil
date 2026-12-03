import Mapbox from '@rnmapbox/maps'
import { isMapboxAvailable } from '@config/mapbox'
import { getGeoJsonBounds } from '@utils/lojaGeoConfig'
import { getTenantOfflinePackName } from '@utils/tenantMapConfig'

export const OFFLINE_MAP_UNAVAILABLE_LABEL = 'Mapa offline no disponible en esta versión'

export const OFFLINE_MAP_CONFIG = {
  STYLE_URL: Mapbox.StyleURL.SatelliteStreet,
  MIN_ZOOM: 5,
  MAX_ZOOM: 22,
  OFFLINE_MIN_ZOOM: 12,
  OFFLINE_MAX_ZOOM: 22,
  VERSION: 7,
} as const

// Clave corta y estable del estilo para la versión del pack (la URL completa es larga y con '/').
const getMapStyleKey = (styleURL: string): string =>
  styleURL.split('/').slice(-2).join('-').replace(/[^a-zA-Z0-9_-]/g, '')

export const getOfflineMapPackVersion = (
  tenantMapVersion?: string | number | null,
): string => {
  const tenantVersion = tenantMapVersion ? String(tenantMapVersion) : 'tenant-map'
  return [
    tenantVersion,
    `offline-v${OFFLINE_MAP_CONFIG.VERSION}`,
    `z${OFFLINE_MAP_CONFIG.OFFLINE_MIN_ZOOM}-${OFFLINE_MAP_CONFIG.OFFLINE_MAX_ZOOM}`,
    // Componente de estilo: un pack descargado con otro basemap NO sirve (teselas de otro estilo)
    // y sin esto se reusaba para siempre.
    `style-${getMapStyleKey(OFFLINE_MAP_CONFIG.STYLE_URL)}`,
  ].join(':')
}

/**
 * ¿El pack existente sirve tal cual? Valida versión (incluye mapVersion del tenant, versión del
 * esquema offline, rango de zoom y estilo) y styleURL del metadata. Un pack de otro tenant-version
 * o estilo se considera INUSABLE y fuerza re-descarga — antes solo se comparaba el nombre.
 */
export const isPackUsable = (
  pack: { metadata?: { version?: string | number | null; styleURL?: string | null } } | null,
  expectedVersion?: string | number | null,
  expectedStyleURL?: string | null,
): boolean => {
  if (!pack) return false
  if (expectedVersion != null) {
    const existingVersion = pack.metadata?.version != null ? String(pack.metadata.version) : null
    if (existingVersion !== String(expectedVersion)) return false
  }
  if (expectedStyleURL) {
    if ((pack.metadata?.styleURL ?? null) !== expectedStyleURL) return false
  }
  return true
}

/** Android v11 usa cadenas; las implementaciones anteriores pueden usar números.
 * Los tipos publicados de Mapbox aún declaran state como number. */
export const isKnownOfflinePackState = (state: unknown): boolean =>
  Object.values(Mapbox.OfflinePackDownloadState).some(value => value === state)

interface TenantOfflineInput {
  tenantId: number
  slug: string
  center: [number, number]
  bounds: [[number, number], [number, number]] // [sw, ne]
  boundaryGeoJson?: any
  version?: string | number | null
}

interface OfflinePackInfo {
  metadata?: {
    name?: string
    version?: string | number | null
    styleURL?: string | null
    tenantId?: number
  }
  status?: () => Promise<{ state: string | number }>
}

const getPackBounds = (
  input: TenantOfflineInput,
): [[number, number], [number, number]] => {
  if (input.boundaryGeoJson) {
    try {
      const [ne, sw] = getGeoJsonBounds(input.boundaryGeoJson, 0)
      return [ne, sw]
    } catch {}
  }
  const [sw, ne] = input.bounds
  return [ne, sw]
}

const getExistingPacks = async (): Promise<OfflinePackInfo[]> => {
  try {
    return await Mapbox.offlineManager.getPacks()
  } catch {
    return []
  }
}

const getExistingPackNames = async (): Promise<string[]> => {
  const packs = await getExistingPacks()
  return packs
    .map(pack => pack?.metadata?.name)
    .filter(
      (name): name is string => typeof name === 'string' && name.trim().length > 0,
    )
}

const getExistingPack = async (packName: string): Promise<OfflinePackInfo | null> => {
  const packs = await getExistingPacks()
  return packs.find(pack => pack?.metadata?.name === packName) ?? null
}

const deleteAllPacksExcept = async (keepName: string): Promise<void> => {
  const names = await getExistingPackNames()
  await Promise.all(
    names
      .filter(name => name !== keepName)
      .map(name => Mapbox.offlineManager.deletePack(name).catch(() => {})),
  )
}

/**
 * Servicio para gestionar descargas de mapas offline por tenant activo.
 */
export const OfflineMapService = {
  getTenantPackName: (slug: string, tenantId: number): string =>
    getTenantOfflinePackName(slug, tenantId),

  prepareTenantOffline: async (
    input: TenantOfflineInput,
    progressListener?: (percentage: number, status: string) => void,
  ): Promise<{ packName: string; reused: boolean; skipped?: boolean }> => {
    const listener = progressListener || (() => {})
    const packName = getTenantOfflinePackName(input.slug, input.tenantId)
    const bounds = getPackBounds(input)
    const version = getOfflineMapPackVersion(input.version)

    const existingPack = await getExistingPack(packName)
    if (existingPack && Number(existingPack.metadata?.tenantId) === input.tenantId &&
      isPackUsable(existingPack, version, OFFLINE_MAP_CONFIG.STYLE_URL)) {
      // La versión no demuestra que una descarga interrumpida haya terminado.
      if (!existingPack.status) throw new Error('No se pudo comprobar el estado del mapa. Inténtalo de nuevo.')
      const status = await existingPack.status()
      if (!status || !isKnownOfflinePackState(status.state)) throw new Error('No se pudo comprobar el estado del mapa. Inténtalo de nuevo.')
      if (status.state === Mapbox.OfflinePackDownloadState.Complete) {
        await deleteAllPacksExcept(packName)
        listener(100, 'Completado')
        return { packName, reused: true }
      }
    }

    // Sin token público no hay descarga posible: se omite este paso sin borrar el paquete existente,
    // para que la preparación siga con catálogos y árboles.
    if (!isMapboxAvailable) {
      listener(100, OFFLINE_MAP_UNAVAILABLE_LABEL)
      return { packName, reused: false, skipped: true }
    }

    if (existingPack) {
      await OfflineMapService.deletePack(packName)
    }

    const options = {
      name: packName,
      styleURL: OFFLINE_MAP_CONFIG.STYLE_URL,
      bounds: bounds as any,
      minZoom: OFFLINE_MAP_CONFIG.OFFLINE_MIN_ZOOM,
      maxZoom: OFFLINE_MAP_CONFIG.OFFLINE_MAX_ZOOM,
      metadata: {
        name: packName,
        tenantId: input.tenantId,
        tenantSlug: input.slug,
        center: input.center,
        bounds: input.bounds,
        version,
        styleURL: OFFLINE_MAP_CONFIG.STYLE_URL,
        offlineMinZoom: OFFLINE_MAP_CONFIG.OFFLINE_MIN_ZOOM,
        offlineMaxZoom: OFFLINE_MAP_CONFIG.OFFLINE_MAX_ZOOM,
      },
    }

    await new Promise<void>((resolve, reject) => {
      Mapbox.offlineManager.createPack(
        options,
        (_region, status) => {
          const percentage = Number.isFinite(status.percentage) ? Math.max(0, Math.min(100, status.percentage)) : 0
          const isComplete = status.state === Mapbox.OfflinePackDownloadState.Complete
          if (isComplete) {
            listener(100, 'Completado')
            resolve()
          } else {
            listener(percentage, `Descargando: ${percentage.toFixed(1)}%`)
          }
        },
        (_region, err) => {
          listener(0, 'Error')
          reject(err || new Error('Offline pack error'))
        },
      ).catch(reject)
    })

    // Conserva los mapas anteriores si la nueva descarga falla.
    await deleteAllPacksExcept(packName)
    return { packName, reused: false }
  },

  checkPackExists: async (
    name: string,
    expectedVersion?: string | number | null,
    expectedStyleURL?: string | null,
  ): Promise<boolean> => {
    try {
      // Con versión/estilo esperados se valida el pack completo (F-6): comparar solo el nombre
      // daba por válido un pack de otro mapVersion/estilo y el mapa offline quedaba obsoleto
      // para siempre. Sin argumentos extra conserva el chequeo por nombre (compat).
      if (expectedVersion != null || expectedStyleURL) {
        const pack = await getExistingPack(name)
        return isPackUsable(pack as any, expectedVersion, expectedStyleURL)
      }
      const names = await getExistingPackNames()
      return names.includes(name)
    } catch {
      return false
    }
  },

  deletePack: async (name: string) => {
    try {
      const exists = await OfflineMapService.checkPackExists(name)
      if (exists) {
        await Mapbox.offlineManager.deletePack(name)
      }
    } catch (e) {
      console.error('Error deleting pack:', e)
    }
  },
}
