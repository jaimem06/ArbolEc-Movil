import Mapbox from '@rnmapbox/maps'
import { getGeoJsonBounds } from '@utils/lojaGeoConfig'
import { getTenantOfflinePackName } from '@utils/tenantMapConfig'

export const OFFLINE_MAP_CONFIG = {
  STYLE_URL: Mapbox.StyleURL.SatelliteStreet,
  MIN_ZOOM: 5,
  MAX_ZOOM: 22,
  VERSION: 5,
} as const

interface TenantOfflineInput {
  tenantId: number
  slug: string
  center: [number, number]
  bounds: [[number, number], [number, number]] // [sw, ne]
  boundaryGeoJson?: any
  version?: string | number | null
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

const getExistingPackNames = async (): Promise<string[]> => {
  try {
    const packs = await Mapbox.offlineManager.getPacks()
    return packs
      .map(pack => pack?.metadata?.name)
      .filter(
        (name): name is string => typeof name === 'string' && name.trim().length > 0,
      )
  } catch {
    return []
  }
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
  ): Promise<{ packName: string }> => {
    const listener = progressListener || (() => {})
    const packName = getTenantOfflinePackName(input.slug, input.tenantId)
    const bounds = getPackBounds(input)

    await deleteAllPacksExcept(packName)

    const alreadyExists = await OfflineMapService.checkPackExists(packName)
    if (alreadyExists) {
      await OfflineMapService.deletePack(packName)
    }

    const options = {
      name: packName,
      styleURL: OFFLINE_MAP_CONFIG.STYLE_URL,
      bounds: bounds as any,
      minZoom: OFFLINE_MAP_CONFIG.MIN_ZOOM,
      maxZoom: OFFLINE_MAP_CONFIG.MAX_ZOOM,
      metadata: {
        name: packName,
        tenantId: input.tenantId,
        tenantSlug: input.slug,
        center: input.center,
        bounds: input.bounds,
        version: input.version ?? OFFLINE_MAP_CONFIG.VERSION,
      },
    }

    await new Promise<void>((resolve, reject) => {
      let done = false

      Mapbox.offlineManager
        .createPack(
          options,
          (_region: any, status: any) => {
            const percentage = status.percentage
            const isComplete = status.state === Mapbox.OfflinePackDownloadState.Complete
            if (isComplete && !done) {
              done = true
              listener(100, 'Completado')
              resolve()
            } else if (!done) {
              listener(percentage, `Descargando: ${percentage.toFixed(1)}%`)
            }
          },
          (err: any) => {
            if (!done) {
              done = true
              listener(0, 'Error')
              reject(err || new Error('Offline pack error'))
            }
          },
        )
        .catch((err: any) => {
          if (!done) {
            done = true
            listener(0, 'Error')
            reject(err || new Error('Offline pack error'))
          }
        })
    })

    return { packName }
  },

  checkPackExists: async (name: string): Promise<boolean> => {
    try {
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
