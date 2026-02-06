import MapboxGL from '@rnmapbox/maps';

const REGION_DELTA = 0.05; // Aprox 11km a la redonda

/**
 * Servicio para gestionar descargas de mapas offline
 */
export const OfflineMapService = {
  /**
   * Descarga un mapa offline para una región dada
   * @param name Nombre único del pack (ej: "Loja_Offline")
   * @param center Coordenadas centrales [lng, lat]
   * @param progressListener Callback para progreso
   */
  downloadMap: async (
    name: string,
    center: [number, number],
    progressListener: (percentage: number, status: string) => void
  ) => {
    try {
      const [lng, lat] = center;

      // Definir bounds (cuadrado alrededor del centro)
      const bounds = [
        [lng - REGION_DELTA, lat - REGION_DELTA], // NE (rnmapbox espera [ne, sw] o bounds object, let's check docs pattern)
        [lng + REGION_DELTA, lat + REGION_DELTA]  // SW
      ];

      // Mapbox V10 expects: [neLng, neLat, swLng, swLat] or similar. 
      // Actually OfflineManager.createPack takes options.

      const options = {
        name,
        styleURL: MapboxGL.StyleURL.SatelliteStreet,
        bounds: [
          [lng + REGION_DELTA, lat + REGION_DELTA], // NE
          [lng - REGION_DELTA, lat - REGION_DELTA], // SW
        ] as any,
        minZoom: 10,
        maxZoom: 16, // Zoom suficiente para ver calles
        metadata: {
          name,
        },
      };

      // Iniciar descarga
      MapboxGL.offlineManager.createPack(
        options,
        (region, status) => {
          // Progress callback
          const percentage = status.percentage;
          const isComplete = status.state === MapboxGL.OfflinePackDownloadState.Complete;

          if (isComplete) {
            progressListener(100, 'Completado');
            console.log('Offline pack completed');
          } else {
            progressListener(percentage, `Descargando: ${percentage.toFixed(1)}%`);
          }
        },
        (region, err) => {
          // Error callback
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
