export type LngLat = [number, number];
export type GeoJsonLike = Record<string, any> | null | undefined;

const EPSILON = 1e-10;
const RING_CLOSE_EPSILON = 1e-5;

const isLngLat = (value: any): value is LngLat =>
  Array.isArray(value) &&
  value.length >= 2 &&
  Number.isFinite(value[0]) &&
  Number.isFinite(value[1]);

const isValidLatitude = (lat: number): boolean =>
  Number.isFinite(lat) && lat >= -90 && lat <= 90;

const isValidLongitude = (lng: number): boolean =>
  Number.isFinite(lng) && lng >= -180 && lng <= 180;

export const isValidLngLat = (value: any): value is LngLat => {
  if (!isLngLat(value)) return false;
  const [lng, lat] = value;
  return isValidLongitude(lng) && isValidLatitude(lat);
};

const isPointOnSegment = (point: LngLat, a: LngLat, b: LngLat): boolean => {
  const [px, py] = point;
  const [ax, ay] = a;
  const [bx, by] = b;

  const cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
  if (Math.abs(cross) > EPSILON) return false;

  const sqLen = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
  if (sqLen <= EPSILON) {
    return Math.abs(px - ax) <= EPSILON && Math.abs(py - ay) <= EPSILON;
  }

  const dot = (px - ax) * (bx - ax) + (py - ay) * (by - ay);
  if (dot < -EPSILON) return false;

  return dot - sqLen <= EPSILON;
};

const isPointInRing = (point: LngLat, ring: any): boolean => {
  if (!Array.isArray(ring) || ring.length < 3) return false;
  const [x, y] = point;
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ri = ring[i];
    const rj = ring[j];
    if (!isLngLat(ri) || !isLngLat(rj)) continue;

    if (isPointOnSegment(point, ri, rj)) return true;

    const xi = ri[0];
    const yi = ri[1];
    const xj = rj[0];
    const yj = rj[1];

    const intersects = ((yi > y) !== (yj > y)) &&
      (x < ((xj - xi) * (y - yi)) / (yj - yi + EPSILON) + xi);

    if (intersects) inside = !inside;
  }

  return inside;
};

const isPointInPolygonCoordinates = (point: LngLat, polygonCoordinates: any): boolean => {
  if (!Array.isArray(polygonCoordinates) || polygonCoordinates.length === 0) return false;

  const [outerRing, ...holes] = polygonCoordinates;
  if (!isPointInRing(point, outerRing)) return false;

  for (const hole of holes) {
    if (isPointInRing(point, hole)) return false;
  }

  return true;
};

const areLngLatClose = (a: LngLat, b: LngLat): boolean =>
  Math.abs(a[0] - b[0]) <= RING_CLOSE_EPSILON &&
  Math.abs(a[1] - b[1]) <= RING_CLOSE_EPSILON;

const getClosedRingFromLineString = (coordinates: any): LngLat[] | null => {
  if (!Array.isArray(coordinates) || coordinates.length < 4) return null;
  if (!coordinates.every(isLngLat)) return null;

  const ring = coordinates.map((coordinate: LngLat): LngLat => [coordinate[0], coordinate[1]]);
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (!areLngLatClose(first, last)) return null;

  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }

  return ring.length >= 4 ? ring : null;
};

const normalizeAreaGeometry = (geometry: any): Record<string, any> | null => {
  if (!geometry || typeof geometry !== 'object') return null;

  if (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon') {
    return geometry;
  }

  if (geometry.type === 'LineString') {
    const ring = getClosedRingFromLineString(geometry.coordinates);
    return ring ? { ...geometry, type: 'Polygon', coordinates: [ring] } : null;
  }

  if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
    const polygons = geometry.coordinates
      .map(getClosedRingFromLineString)
      .filter((ring: LngLat[] | null): ring is LngLat[] => Boolean(ring))
      .map((ring: LngLat[]) => [ring]);

    return polygons.length > 0
      ? { ...geometry, type: 'MultiPolygon', coordinates: polygons }
      : null;
  }

  return null;
};

const isPointInGeometry = (point: LngLat, geometry: any): boolean => {
  if (!geometry || typeof geometry !== 'object') return false;

  if (geometry.type === 'Polygon') {
    return isPointInPolygonCoordinates(point, geometry.coordinates);
  }

  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    return geometry.coordinates.some((polygonCoordinates: any) =>
      isPointInPolygonCoordinates(point, polygonCoordinates)
    );
  }

  if (geometry.type === 'LineString') {
    const ring = getClosedRingFromLineString(geometry.coordinates);
    return ring ? isPointInPolygonCoordinates(point, [ring]) : false;
  }

  if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
    return geometry.coordinates.some((coordinates: any) => {
      const ring = getClosedRingFromLineString(coordinates);
      return ring ? isPointInPolygonCoordinates(point, [ring]) : false;
    });
  }

  return false;
};

const isAreaGeometry = (geometry: any): boolean => {
  return normalizeAreaGeometry(geometry) !== null;
};

export const normalizeAreaBoundaryGeoJson = (boundary: GeoJsonLike): Record<string, any> | null => {
  if (!boundary || typeof boundary !== 'object') return null;

  if (boundary.type === 'FeatureCollection' && Array.isArray(boundary.features)) {
    const features = boundary.features
      .map((feature: any) => {
        const geometry = normalizeAreaGeometry(feature?.geometry);
        return geometry ? { ...feature, geometry } : null;
      })
      .filter(Boolean);

    return features.length > 0 ? { ...boundary, features } : null;
  }

  if (boundary.type === 'Feature') {
    const geometry = normalizeAreaGeometry((boundary as any).geometry);
    return geometry ? { ...(boundary as any), geometry } : null;
  }

  return normalizeAreaGeometry(boundary);
};

export const isAreaBoundaryGeoJson = (boundary: GeoJsonLike): boolean =>
  normalizeAreaBoundaryGeoJson(boundary) !== null;

export const isPointInsideBoundary = (point: LngLat, boundary: GeoJsonLike): boolean => {
  if (!isValidLngLat(point)) return false;
  if (!boundary || typeof boundary !== 'object') return false;

  if (boundary.type === 'FeatureCollection' && Array.isArray(boundary.features)) {
    return boundary.features.some((feature: any) => isPointInGeometry(point, feature?.geometry));
  }

  if (boundary.type === 'Feature') {
    return isPointInGeometry(point, (boundary as any).geometry);
  }

  return isPointInGeometry(point, boundary);
};
