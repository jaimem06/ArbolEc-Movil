/**
 * Construcción de la geometría GeoJSON de la medición por pares y agrupación de las
 * mediciones. Puerto de `ArbolEc-web/src/utils/measureGeometry.js`, con dos diferencias:
 *
 * - La distancia usa el `haversineMeters` local en vez de `@turf/distance` (móvil no
 *   incorpora turf).
 * - La etiqueta de cada segmento añade el rumbo además de la distancia, para orientar en
 *   campo junto a la brújula del marcador central.
 *
 * Coordenadas siempre en orden GeoJSON `[lng, lat]`.
 */

import type { Feature, LineString, Point } from 'geojson';
import {
  bearingDegrees,
  formatBearing,
  formatDistance,
  haversineMeters,
} from './distanceUtils';
import { measureSegmentColor } from '@config/measureStyle';
import type { MeasurePoint, MeasureSegment } from '@store/slices/measureSlice';

// ── Caché de distancias por par de coordenadas ──────────────────────────────
// Haversine es puro y determinista → cacheable por par. Clave normalizada por orden
// (A-B == B-A) y redondeada a ~1 cm. Cota FIFO para no crecer sin límite: durante el
// arrastre de un pin las etiquetas se recalculan en cada frame.
const distanceCache = new Map<string, number>();
const DISTANCE_CACHE_MAX = 2000;

const round7 = (n: number): number => Math.round(n * 1e7) / 1e7;

const pairKey = (a: [number, number], b: [number, number]): string => {
  const ka = `${round7(a[0])},${round7(a[1])}`;
  const kb = `${round7(b[0])},${round7(b[1])}`;
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
};

/** Distancia en metros entre dos coordenadas, memoizada por par. */
export const cachedDistanceMeters = (
  a: [number, number],
  b: [number, number]
): number => {
  const key = pairKey(a, b);
  const cached = distanceCache.get(key);
  if (cached !== undefined) return cached;

  const value = haversineMeters(a, b);
  if (distanceCache.size >= DISTANCE_CACHE_MAX) {
    const oldest = distanceCache.keys().next().value;
    if (oldest !== undefined) distanceCache.delete(oldest);
  }
  distanceCache.set(key, value);
  return value;
};

export const isValidCoord = (coord: unknown): coord is [number, number] =>
  Array.isArray(coord) &&
  coord.length === 2 &&
  Number.isFinite(coord[0]) &&
  Number.isFinite(coord[1]) &&
  coord[0] >= -180 &&
  coord[0] <= 180 &&
  coord[1] >= -90 &&
  coord[1] <= 90;

/** Busca un punto por id. */
export const pointById = (
  points: MeasurePoint[],
  id: number
): MeasurePoint | null => points.find((p) => p.id === id) ?? null;

const midpoint = (a: [number, number], b: [number, number]): [number, number] => [
  (a[0] + b[0]) / 2,
  (a[1] + b[1]) / 2,
];

/**
 * Resuelve los extremos válidos de un segmento. El orden se conserva (`aId` → `bId`)
 * porque el rumbo de la etiqueta se mide en ese sentido.
 */
const segmentCoords = (
  points: MeasurePoint[],
  segment: MeasureSegment | undefined
): [[number, number], [number, number]] | null => {
  if (!segment) return null;
  const a = pointById(points, segment.aId)?.coord;
  const b = pointById(points, segment.bId)?.coord;
  if (!isValidCoord(a) || !isValidCoord(b)) return null;
  return [a, b];
};

/** Una LineString por segmento, con color data-driven. */
export const buildSegmentLineFeatures = (
  points: MeasurePoint[],
  segments: MeasureSegment[]
): Feature<LineString>[] =>
  segments.reduce<Feature<LineString>[]>((acc, segment) => {
    const coords = segmentCoords(points, segment);
    if (!coords) return acc;
    acc.push({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: coords },
      properties: { id: segment.id, color: measureSegmentColor(segment.colorIndex) },
    });
    return acc;
  }, []);

/**
 * Una etiqueta (Point) por segmento en su punto medio: distancia y, debajo, el rumbo
 * de `aId` hacia `bId`.
 */
export const buildSegmentLabelFeatures = (
  points: MeasurePoint[],
  segments: MeasureSegment[]
): Feature<Point>[] =>
  segments.reduce<Feature<Point>[]>((acc, segment) => {
    const coords = segmentCoords(points, segment);
    if (!coords) return acc;
    const meters = cachedDistanceMeters(coords[0], coords[1]);
    const bearing = bearingDegrees(coords[0], coords[1]);
    acc.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: midpoint(coords[0], coords[1]) },
      properties: {
        label: `${formatDistance(meters)}\n${formatBearing(bearing)}`,
        color: measureSegmentColor(segment.colorIndex),
      },
    });
    return acc;
  }, []);

// Punta de flecha anclada cerca del extremo de llegada `bId` (sin quedar bajo el pin).
const ARROW_TIP_FRACTION = 0.9;
// Semiapertura del chevron respecto a la dirección de llegada.
const ARROW_HALF_ANGLE_DEG = 28;
// Largo de cada barba: proporcional al segmento, acotado para no dominar ni desaparecer.
const ARROW_ARM_MIN_M = 1.2;
const ARROW_ARM_MAX_M = 6;
const ARROW_ARM_FRACTION = 0.12;

const EARTH_RADIUS_M = 6_371_008.8;
const toRad = (deg: number): number => (deg * Math.PI) / 180;

const lerpCoord = (
  a: [number, number],
  b: [number, number],
  t: number
): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Destino aproximado (equirectangular, exacto a escala de metros) desde `origin`. */
const destinationPoint = (
  origin: [number, number],
  bearingDeg: number,
  meters: number
): [number, number] => {
  const [lng, lat] = origin;
  const brg = toRad(bearingDeg);
  const dLat = (meters * Math.cos(brg)) / EARTH_RADIUS_M;
  const dLng = (meters * Math.sin(brg)) / (EARTH_RADIUS_M * Math.cos(toRad(lat)));
  return [lng + (dLng * 180) / Math.PI, lat + (dLat * 180) / Math.PI];
};

/**
 * Un chevron (LineString en "V") por segmento, en el extremo de llegada `bId` y apuntando en
 * la dirección `aId → bId`: indica desde dónde vino la unión. Es geometría pura (no depende de
 * fuente ni de un icono), así que siempre renderiza; su tamaño es proporcional al segmento.
 */
export const buildSegmentArrowFeatures = (
  points: MeasurePoint[],
  segments: MeasureSegment[]
): Feature<LineString>[] =>
  segments.reduce<Feature<LineString>[]>((acc, segment) => {
    const coords = segmentCoords(points, segment);
    if (!coords) return acc;
    const bearing = bearingDegrees(coords[0], coords[1]);
    const tip = lerpCoord(coords[0], coords[1], ARROW_TIP_FRACTION);
    const armMeters = Math.min(
      ARROW_ARM_MAX_M,
      Math.max(ARROW_ARM_MIN_M, cachedDistanceMeters(coords[0], coords[1]) * ARROW_ARM_FRACTION)
    );
    // Las barbas salen HACIA ATRÁS del rumbo (bearing + 180 ± apertura).
    const left = destinationPoint(tip, bearing + 180 - ARROW_HALF_ANGLE_DEG, armMeters);
    const right = destinationPoint(tip, bearing + 180 + ARROW_HALF_ANGLE_DEG, armMeters);
    acc.push({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: [left, tip, right] },
      properties: {
        id: segment.id,
        color: measureSegmentColor(segment.colorIndex),
      },
    });
    return acc;
  }, []);

/** Distancia de un segmento (para el total de cada medición). Memoizada por par. */
export const segmentMeters = (
  points: MeasurePoint[],
  segment: MeasureSegment | undefined
): number | null => {
  const coords = segmentCoords(points, segment);
  return coords ? cachedDistanceMeters(coords[0], coords[1]) : null;
};

export interface MeasureGroup {
  pointIds: number[];
  segmentIds: number[];
  totalMeters: number;
  /** Anillo cerrado: el total es un perímetro, no un recorrido. */
  closed: boolean;
}

/**
 * Agrupa los puntos en "mediciones" = componentes conexas del grafo (puntos como nodos,
 * segmentos como aristas). Un punto aislado (p. ej. la referencia recién fijada) es su
 * propia medición.
 *
 * Marca `closed = true` cuando el grupo es un ciclo simple que pasa por todos sus puntos
 * (≥3 puntos, nº de segmentos = nº de puntos y todos con grado 2). En ese caso
 * `totalMeters` es el perímetro; si no, la longitud del recorrido.
 */
export const computeMeasureGroups = (
  points: MeasurePoint[],
  segments: MeasureSegment[]
): MeasureGroup[] => {
  const segmentById = new Map(segments.map((s) => [s.id, s]));

  // Union-find con compresión de camino.
  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let node = x;
    while (parent.get(node) !== node) {
      const grandparent = parent.get(parent.get(node)!)!;
      parent.set(node, grandparent);
      node = grandparent;
    }
    return node;
  };

  points.forEach((p) => parent.set(p.id, p.id));
  segments.forEach((s) => {
    if (!parent.has(s.aId) || !parent.has(s.bId)) return;
    parent.set(find(s.aId), find(s.bId));
  });

  const byRoot = new Map<number, { pointIds: number[]; segmentIds: number[] }>();
  points.forEach((p) => {
    const root = find(p.id);
    if (!byRoot.has(root)) byRoot.set(root, { pointIds: [], segmentIds: [] });
    byRoot.get(root)!.pointIds.push(p.id);
  });
  segments.forEach((s) => {
    if (!parent.has(s.aId)) return;
    byRoot.get(find(s.aId))?.segmentIds.push(s.id);
  });

  const groups = [...byRoot.values()].map<MeasureGroup>((group) => {
    const pointIds = [...group.pointIds].sort((a, b) => a - b);
    const totalMeters = group.segmentIds.reduce(
      (total, id) => total + (segmentMeters(points, segmentById.get(id)) ?? 0),
      0
    );

    const degree = new Map<number, number>(pointIds.map((id) => [id, 0]));
    group.segmentIds.forEach((id) => {
      const segment = segmentById.get(id);
      if (!segment) return;
      degree.set(segment.aId, (degree.get(segment.aId) ?? 0) + 1);
      degree.set(segment.bId, (degree.get(segment.bId) ?? 0) + 1);
    });
    const closed =
      pointIds.length >= 3 &&
      group.segmentIds.length === pointIds.length &&
      pointIds.every((id) => degree.get(id) === 2);

    return { pointIds, segmentIds: group.segmentIds, totalMeters, closed };
  });

  groups.sort((a, b) => Math.min(...a.pointIds) - Math.min(...b.pointIds));
  return groups;
};
