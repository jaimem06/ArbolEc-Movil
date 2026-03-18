import MapboxGL from '@rnmapbox/maps';
const lojaGeoJson = require('@assets/geo/loja.geojson');

type GeoJsonFeatureCollection = {
  features: Array<{
    geometry: {
      type: string;
      coordinates: number[][][][];
    };
  }>;
};

/**
 * Calcula el bounding box [minLng, minLat, maxLng, maxLat] de un GeoJSON
 */
function getBoundsFromGeoJson(
  geojson: GeoJsonFeatureCollection
): [[number, number], [number, number]] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const feature of geojson.features) {
    const { coordinates, type } = feature.geometry;
    const rings =
      type === 'MultiPolygon'
        ? coordinates.flat()
        : (coordinates as unknown as number[][][]);

    for (const ring of rings) {
      for (const [lng, lat] of ring) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }

  // Añadir padding (~0.02° ≈ ~2km) para cubrir bordes del polígono completo
  const padding = 0.02;
  return [
    [maxLng + padding, maxLat + padding], // NE con margen
    [minLng - padding, minLat - padding], // SW con margen
  ];
}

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
      const bounds = getBoundsFromGeoJson(lojaGeoJson as unknown as GeoJsonFeatureCollection);

      const options = {
        name,
        styleURL: MapboxGL.StyleURL.SatelliteStreet,
        bounds: bounds as any,
        minZoom: 8,
        maxZoom: 18,
        metadata: {
          name,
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
            console.log('Offline pack completed');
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
