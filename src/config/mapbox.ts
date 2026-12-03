import Mapbox from '@rnmapbox/maps';
import { MAPBOX_PUBLIC_TOKEN } from '@env';

/**
 * La app solo usa en ejecución un token PÚBLICO de Mapbox. react-native-dotenv escribe el valor como
 * literal en el bundle de cada APK y de cada OTA, así que un `sk.` (secreto) nunca debe llegar aquí.
 */
export const PUBLIC_TOKEN_PREFIX = 'pk.';

/** configured: token público fijado · missing: no hay token · rejected: el valor no es un `pk.`. */
export type MapboxTokenStatus = 'configured' | 'missing' | 'rejected';

const TOKEN_MISSING_WARNING =
  '[Mapbox] Falta MAPBOX_PUBLIC_TOKEN: los mapas quedan desactivados en esta versión.';
const TOKEN_REJECTED_MESSAGE =
  '[Mapbox] MAPBOX_PUBLIC_TOKEN no es un token público (pk.): se rechaza y los mapas quedan desactivados.';

const configureAccessToken = (rawToken: string | undefined): MapboxTokenStatus => {
  const token = rawToken?.trim();
  if (!token) {
    console.warn(TOKEN_MISSING_WARNING);
    return 'missing';
  }
  if (!token.startsWith(PUBLIC_TOKEN_PREFIX)) {
    // En desarrollo se corta el arranque para corregir el .env; en release la app sigue, sin mapa.
    if (__DEV__) throw new Error(TOKEN_REJECTED_MESSAGE);
    console.warn(TOKEN_REJECTED_MESSAGE);
    return 'rejected';
  }
  Mapbox.setAccessToken(token).catch((error: unknown) => {
    console.warn('[Mapbox] No se pudo fijar el token público:', error);
  });
  return 'configured';
};

export const MAPBOX_TOKEN_STATUS: MapboxTokenStatus = configureAccessToken(MAPBOX_PUBLIC_TOKEN);

/**
 * El SDK nativo lanza MapboxConfigurationException (y cierra la app) al crear un MapView sin token.
 * Sin token público no se monta ningún mapa ni se descargan mapas offline: se muestra un aviso.
 */
export const isMapboxAvailable = MAPBOX_TOKEN_STATUS === 'configured';
