/**
 * Utilidades puras para medición de distancia entre coordenadas.
 *
 * Todas las coordenadas siguen el orden GeoJSON `[lng, lat]`, igual que el resto
 * del código del mapa. Sin dependencias externas (haversine local).
 */

// Radio medio de la Tierra (metros), valor IUGG. Suficiente para distancias de
// campo (metros a pocos km) entre árboles de un mismo tenant.
const EARTH_RADIUS_M = 6_371_008.8;

const toRad = (deg: number): number => (deg * Math.PI) / 180;

/**
 * Distancia en metros entre dos coordenadas `[lng, lat]` usando haversine.
 */
export function haversineMeters(a: [number, number], b: [number, number]): number {
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const lat1Rad = toRad(lat1);
  const lat2Rad = toRad(lat2);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(lat1Rad) * Math.cos(lat2Rad) * sinDLng * sinDLng;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Formatea una distancia en metros a una etiqueta legible y compacta.
 * `< 1000 m` → metros con 1 decimal ("24.6 m"); `>= 1000 m` → km con 2 ("1.24 km").
 */
export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${meters.toFixed(1)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}
