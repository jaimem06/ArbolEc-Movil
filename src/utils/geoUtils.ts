import { LOJA_GEOJSON } from '@utils/lojaGeoConfig';

/**
 * Ray casting algorithm para determinar si un punto está dentro de un polígono
 */
function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];

    const intersect = yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Determina si un punto está dentro de un polígono (Polygon o MultiPolygon)
 */
function pointInGeometry(lng: number, lat: number, geometry: any): boolean {
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((polygon: number[][][]) =>
      pointInRing(lng, lat, polygon[0])
    );
  }
  if (geometry.type === 'Polygon') {
    return pointInRing(lng, lat, geometry.coordinates[0]);
  }
  return false;
}

/**
 * Busca la parroquia que contiene las coordenadas dadas
 * @returns El nombre de la parroquia o null si no se encuentra
 */
export function findParroquiaByCoordinates(
  lat: number,
  lng: number
): string | null {
  for (const feature of LOJA_GEOJSON.features) {
    if (pointInGeometry(lng, lat, feature.geometry)) {
      const parishName = feature.properties?.NOMBRE;
      return typeof parishName === 'string' && parishName.trim().length > 0
        ? parishName
        : null;
    }
  }
  return null;
}
