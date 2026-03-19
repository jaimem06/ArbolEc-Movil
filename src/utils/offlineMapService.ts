import MapboxGL from '@rnmapbox/maps';
import { LOJA_GEOJSON, getGeoJsonBounds } from '@utils/lojaGeoConfig';

export const OFFLINE_MAP_CONFIG = {
  STYLE_URL: MapboxGL.StyleURL.SatelliteStreet,
  MIN_ZOOM: 8,
  MAX_ZOOM: 20,
  VERSION: 5,
} as const;

/**
 * Servicio para gestionar descargas de mapas offline
 */
export const OfflineMapService = {
  /**
   * Descarga el mapa offline basado en los bounds del GeoJSON de Loja
   * @param name Nombre único del pack.
   * @param progressListener Callback para progreso
   */
  downloadMap: async (
    name: string,
    progressListener: (percentage: number, status: string) => void
  ) => {
    try {
      const bounds = getGeoJsonBounds(LOJA_GEOJSON);

      const options = {
        name,
        styleURL: OFFLINE_MAP_CONFIG.STYLE_URL,
        bounds: bounds as any,
        minZoom: OFFLINE_MAP_CONFIG.MIN_ZOOM,
        maxZoom: OFFLINE_MAP_CONFIG.MAX_ZOOM,
        metadata: {
          name,
          styleURL: OFFLINE_MAP_CONFIG.STYLE_URL,
          minZoom: OFFLINE_MAP_CONFIG.MIN_ZOOM,
          maxZoom: OFFLINE_MAP_CONFIG.MAX_ZOOM,
          version: OFFLINE_MAP_CONFIG.VERSION,
          bounds,
          source: 'loja.geojson',
          totalFeatures: LOJA_GEOJSON?.features?.length ?? 0,
        },
      };

      // Iniciar descarga
      MapboxGL.offlineManager.createPack(
        options,
        (region, status) => {
          const percentage = status.percentage;
          const isComplete = status.state === MapboxGL.OfflinePackDownloadState.Complete;

          if (isComplete) {
            progressListener(100, 'Completado');
          } else {
            progressListener(percentage, `Descargando: ${percentage.toFixed(1)}%`);
          }
        },
        (region, err) => {
          console.error('Offline pack error:', err);
          progressListener(0, 'Error');
        }
      );
    } catch (error) {
      console.error('Error starting offline download:', error);
      throw error;
    }
  },

  /**
   * Verifica si ya existe un pack descargado
   */
  checkPackExists: async (name: string): Promise<boolean> => {
    try {
      const packs = await MapboxGL.offlineManager.getPacks();
      return packs.some(p => p.metadata && p.metadata.name === name);
    } catch (e) {
      return false;
    }
  },

  /**
   * Elimina un pack offline
   */
  deletePack: async (name: string) => {
    try {
      const packs = await MapboxGL.offlineManager.getPacks();
      const pack = packs.find(p => p.metadata && p.metadata.name === name);
      if (pack) {
        await MapboxGL.offlineManager.deletePack(name);
      }
    } catch (e) {
      console.error('Error deleting pack:', e);
    }
  }
};
