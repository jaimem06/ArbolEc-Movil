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
const toDeg = (rad: number): number => (rad * 180) / Math.PI;

// Rosa de 8 rumbos: cada sector abarca 45°, centrado en su rumbo nominal.
const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] as const;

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

/**
 * Rumbo inicial (azimut directo) de `a` hacia `b`, en grados 0..360 desde el norte
 * geográfico y en sentido horario (0 = N, 90 = E, 180 = S, 270 = O).
 *
 * Es el rumbo del círculo máximo en el origen: a distancias de campo (metros a pocos
 * km) coincide en la práctica con el rumbo de la línea recta dibujada en el mapa.
 */
export function bearingDegrees(a: [number, number], b: [number, number]): number {
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;

  const lat1Rad = toRad(lat1);
  const lat2Rad = toRad(lat2);
  const dLng = toRad(lng2 - lng1);

  const y = Math.sin(dLng) * Math.cos(lat2Rad);
  const x =
    Math.cos(lat1Rad) * Math.sin(lat2Rad) -
    Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLng);

  // atan2 devuelve -180..180; se normaliza a 0..360.
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Etiqueta cardinal de 8 rumbos para un ángulo en grados, ej. `42 → "NE"`.
 * Inválido → `"—"`. Cada sector abarca 45° centrado en su rumbo nominal.
 */
export function bearingCardinal(degrees: number): string {
  if (!Number.isFinite(degrees)) return '—';
  const normalized = ((degrees % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % COMPASS_POINTS.length;
  return COMPASS_POINTS[index];
}

/**
 * Formatea un rumbo a cardinal + grados, ej. `"NE 42°"`. Inválido → `"—"`.
 */
export function formatBearing(degrees: number): string {
  if (!Number.isFinite(degrees)) return '—';
  const normalized = ((degrees % 360) + 360) % 360;
  return `${bearingCardinal(normalized)} ${Math.round(normalized)}°`;
}
