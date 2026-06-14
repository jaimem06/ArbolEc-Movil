import Mapbox, { type StyleURL } from '@rnmapbox/maps';

export const MAPBOX_STANDARD_SATELLITE_STYLE = 'mapbox://styles/mapbox/standard-satellite' as const;
export const MAPBOX_LEGACY_SATELLITE_STYLE = Mapbox.StyleURL.Satellite;
export const MAPBOX_3D_STYLE = 'mapbox://styles/j4ime06/cmhyammdp00gi01schuoo5t3f' as const;

export const MAPBOX_STANDARD_SATELLITE_STYLE_KEY = 'standard-satellite' as const;
export const MAPBOX_LEGACY_SATELLITE_STYLE_KEY = 'satellite-v9' as const;
export const MAPBOX_3D_STYLE_KEY = 'custom-3d' as const;

export type AppMapStyleURL = StyleURL | typeof MAPBOX_STANDARD_SATELLITE_STYLE | typeof MAPBOX_3D_STYLE | string;

export const getMapStyleKey = (style?: string | null): string => {
  if (!style) return 'unknown';
  if (style === MAPBOX_STANDARD_SATELLITE_STYLE) return MAPBOX_STANDARD_SATELLITE_STYLE_KEY;
  if (style === MAPBOX_LEGACY_SATELLITE_STYLE) return MAPBOX_LEGACY_SATELLITE_STYLE_KEY;
  if (style === MAPBOX_3D_STYLE || style.includes('mapbox://styles/j4ime06/')) {
    return MAPBOX_3D_STYLE_KEY;
  }
  return style
    .replace(/^mapbox:\/\/styles\//, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
};

export const isStandardSatelliteStyle = (style?: string | null): boolean => style === MAPBOX_STANDARD_SATELLITE_STYLE;

export const isSatelliteStyle = (style?: string | null): boolean => {
  if (!style) return false;
  return style === MAPBOX_LEGACY_SATELLITE_STYLE || style.toLowerCase().includes('satellite');
};

export const is3DMapStyle = (style?: string | null): boolean => {
  if (!style) return false;
  return style === MAPBOX_3D_STYLE || style.includes('mapbox://styles/j4ime06/');
};
