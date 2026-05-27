import MapboxGL from '@rnmapbox/maps'
import { getGeoJsonBounds } from '@utils/lojaGeoConfig'
import {
  MAPBOX_STANDARD_SATELLITE_STYLE,
  getMapStyleKey,
} from '@utils/mapStyles'
import { getTenantOfflinePackName } from '@utils/tenantMapConfig'

export const OFFLINE_MAP_CONFIG = {
  STYLE_URL: MAPBOX_STANDARD_SATELLITE_STYLE,
  MIN_ZOOM: 11,
  MAX_ZOOM: 22,
  OFFLINE_MIN_ZOOM: 16,
  OFFLINE_MAX_ZOOM: 22,
  VERSION: 8,
} as const

export const getOfflineMapPackVersion = (
  tenantMapVersion?: string | number | null,
  styleURL: string = OFFLINE_MAP_CONFIG.STYLE_URL,
): string => {
  const tenantVersion = tenantMapVersion ? String(tenantMapVersion) : 'tenant-map'
  return [
    tenantVersion,
    `style-${getMapStyleKey(styleURL)}`,
    `offline-v${OFFLINE_MAP_CONFIG.VERSION}`,
    `z${OFFLINE_MAP_CONFIG.OFFLINE_MIN_ZOOM}-${OFFLINE_MAP_CONFIG.OFFLINE_MAX_ZOOM}`,
  ].join(':')
}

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
    styleKey?: string | null
  }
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
    return await MapboxGL.offlineManager.getPacks()
  } catch {
    return []
  }
}

const getExistingPackNames = async (): Promise<string[]> => {
  const packs = await getExistingPacks()
  return packs
    .map(pack => pack?.metadata?.name)
    .filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
}

const getExistingPack = async (packName: string): Promise<OfflinePackInfo | null> => {
  const packs = await getExistingPacks()
  return packs.find(pack => pack?.metadata?.name === packName) ?? null
}

const isPackUsable = (
  pack: OfflinePackInfo | null,
  expectedVersion?: string | number | null,
  expectedStyleURL?: string | null,
): boolean => {
  if (!pack) return false

  if (expectedVersion != null) {
    const existingVersion = pack.metadata?.version != null ? String(pack.metadata.version) : null
    if (existingVersion !== String(expectedVersion)) return false
  }

  if (expectedStyleURL) {
    const existingStyleURL = pack.metadata?.styleURL ?? null
    if (existingStyleURL !== expectedStyleURL) return false
  }

  return true
}

const deleteAllPacksExcept = async (keepName: string): Promise<void> => {
  const names = await getExistingPackNames()
  await Promise.all(
    names
      .filter(name => name !== keepName)
      .map(name => MapboxGL.offlineManager.deletePack(name).catch(() => {})),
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
  ): Promise<{ packName: string; reused: boolean }> => {
    const listener = progressListener || (() => {})
    const packName = getTenantOfflinePackName(input.slug, input.tenantId)
    const bounds = getPackBounds(input)
    const version = getOfflineMapPackVersion(input.version)
    const styleURL = OFFLINE_MAP_CONFIG.STYLE_URL
    const styleKey = getMapStyleKey(styleURL)

    await deleteAllPacksExcept(packName)

    const existingPack = await getExistingPack(packName)

    if (isPackUsable(existingPack, version, styleURL)) {
      listener(100, 'Completado')
      return { packName, reused: true }
    }

    if (existingPack) {
      await OfflineMapService.deletePack(packName)
    }

    const options = {
      name: packName,
      styleURL,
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
        styleURL,
        styleKey,
        offlineMinZoom: OFFLINE_MAP_CONFIG.OFFLINE_MIN_ZOOM,
        offlineMaxZoom: OFFLINE_MAP_CONFIG.OFFLINE_MAX_ZOOM,
      },
    }

    await new Promise<void>((resolve, reject) => {
      MapboxGL.offlineManager.createPack(
        options,
        (_region, status) => {
          const percentage = typeof status.percentage === 'number' ? status.percentage : 0
          const isComplete = status.state === MapboxGL.OfflinePackDownloadState.Complete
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
      )
    })

    return { packName, reused: false }
  },

  checkPackExists: async (
    name: string,
    expectedVersion?: string | number | null,
    expectedStyleURL?: string | null,
  ): Promise<boolean> => {
    try {
      const pack = await getExistingPack(name)
      return isPackUsable(pack, expectedVersion, expectedStyleURL)
    } catch {
      return false
    }
  },

  deletePack: async (name: string) => {
    try {
      const exists = await OfflineMapService.checkPackExists(name)
      if (exists) {
        await MapboxGL.offlineManager.deletePack(name)
      }
    } catch (e) {
      console.error('Error deleting pack:', e)
    }
  },
}
