import { colors } from '@styles/theme';

type PolygonCoordinates = number[][][];
type MultiPolygonCoordinates = number[][][][];

type Geometry = {
  type: 'Polygon' | 'MultiPolygon' | string;
  coordinates: PolygonCoordinates | MultiPolygonCoordinates;
};

type LojaFeatureCollection = {
  features: Array<{
    geometry: Geometry;
    properties?: {
      NOMBRE?: string;
    };
  }>;
};

export const LOJA_GEOJSON = require('@assets/geo/loja.geojson') as LojaFeatureCollection;

function getRingsFromGeometry(geometry: Geometry): number[][][] {
  if (geometry.type === 'MultiPolygon') {
    return (geometry.coordinates as MultiPolygonCoordinates).flat();
  }
  if (geometry.type === 'Polygon') {
    return geometry.coordinates as PolygonCoordinates;
  }
  return [];
}

export function getGeoJsonBounds(
  geojson: LojaFeatureCollection = LOJA_GEOJSON,
  padding = 0.02
): [[number, number], [number, number]] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const feature of geojson.features) {
    const rings = getRingsFromGeometry(feature.geometry);
    for (const ring of rings) {
      for (const [lng, lat] of ring) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }

  return [
    [maxLng + padding, maxLat + padding],
    [minLng - padding, minLat - padding],
  ];
}

export function getGeoJsonCenter(
  geojson: LojaFeatureCollection = LOJA_GEOJSON
): [number, number] {
  const [ne, sw] = getGeoJsonBounds(geojson, 0);
  return [(sw[0] + ne[0]) / 2, (sw[1] + ne[1]) / 2];
}

export const LOJA_BOUNDARY_LAYER_STYLES = {
  fill: {
    fillColor: colors.primary.white,
    fillOpacity: 0.12,
  },
  line: {
    lineColor: colors.primary.green,
    lineWidth: 2,
    lineOpacity: 0.9,
  },
  label: {
    textField: ['get', 'NOMBRE'] as any,
    textSize: 10,
    textColor: colors.primary.dark,
    textHaloColor: colors.primary.green,
    textHaloWidth: 8,
    textHaloBlur: 0,
    textAllowOverlap: false,
    textIgnorePlacement: false,
    textFont: ['Open Sans Bold'],
    textTransform: 'uppercase' as const,
    textLetterSpacing: 0.1,
    textAnchor: 'center' as const,
    textOffset: [0, -1.5] as any,
    symbolSortKey: 1,
  },
};
