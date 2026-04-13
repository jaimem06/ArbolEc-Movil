import MapboxGL from '@rnmapbox/maps';
import { RNMAPBOX_MAPS_DOWNLOAD_TOKEN } from '@env';

const token = RNMAPBOX_MAPS_DOWNLOAD_TOKEN?.trim();

if (token) {
  MapboxGL.setAccessToken(token);
} else {
  console.warn('[Mapbox] RNMAPBOX_MAPS_DOWNLOAD_TOKEN is empty or missing.');
}

