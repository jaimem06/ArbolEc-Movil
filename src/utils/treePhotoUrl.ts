import { API_CONFIG } from '@config/apiConfig';

/**
 * URLs de fotos de árboles servidas por el backend (`/app2/tree-photos/proxy/<clave>`).
 *
 * El servidor guarda cada foto nueva como `trees/<id>/<n>.webp` (hasta 1920 px) y genera tres
 * variantes junto a ella: `_th` (200 px), `_mb` (640 px) y `_md` (800 px). Las fotos legacy
 * (`arbolec/...`) no tienen variantes. Las listas piden la variante que les corresponde para no
 * bajar la foto completa en cada tarjeta; si la variante no existe (foto anterior al cambio), el
 * componente vuelve a la URL completa.
 *
 * Además el backend arma la URL con su propio `API_BASE_URL` (en desarrollo `localhost`, que en el
 * teléfono es el propio teléfono): se reemplaza solo el origen por el de la app, como en los reportes
 * ciudadanos. Las rutas locales (`file://`, `content://`) se devuelven tal cual.
 */

export type TreePhotoVariant = 'th' | 'mb' | 'md';

const PROXY_SEGMENT = '/tree-photos/proxy/';
const VARIANT_SUFFIX = /_(th|mb|md)\.webp$/i;

export const isRemotePhotoUri = (uri: string | null | undefined): boolean =>
  typeof uri === 'string' && /^https?:\/\//i.test(uri.trim());

/** Cambia el origen de una URL del proxy de fotos por el de la API configurada en la app. */
export const normalizeTreePhotoUri = (
  uri: string | null | undefined,
  apiBaseUrl: string = API_CONFIG.BASE_URL,
): string => {
  const value = typeof uri === 'string' ? uri.trim() : '';
  if (!value || !isRemotePhotoUri(value) || !value.includes(PROXY_SEGMENT)) return value;
  const origin = apiBaseUrl?.match(/^https?:\/\/[^/]+/i)?.[0];
  return origin ? value.replace(/^https?:\/\/[^/]+/i, origin) : value;
};

/**
 * URL de la variante reducida de una foto del proxy. Devuelve la URL normalizada sin cambios cuando
 * la foto es local, legacy, ya es una variante o no es `.webp`.
 */
export const treePhotoVariantUri = (
  uri: string | null | undefined,
  variant: TreePhotoVariant,
  apiBaseUrl: string = API_CONFIG.BASE_URL,
): string => {
  const normalized = normalizeTreePhotoUri(uri, apiBaseUrl);
  if (!normalized || !isRemotePhotoUri(normalized)) return normalized;
  const index = normalized.indexOf(PROXY_SEGMENT);
  if (index < 0) return normalized;
  const key = normalized.slice(index + PROXY_SEGMENT.length);
  if (!/^trees\//i.test(key) || !/\.webp$/i.test(key) || VARIANT_SUFFIX.test(key)) return normalized;
  return normalized.replace(/\.webp$/i, `_${variant}.webp`);
};

/** Par de URLs para mostrar una foto: la variante reducida y la completa como respaldo. */
export const resolveTreePhotoSources = (
  uri: string | null | undefined,
  variant?: TreePhotoVariant,
  apiBaseUrl: string = API_CONFIG.BASE_URL,
): { preview: string; full: string } => {
  const full = normalizeTreePhotoUri(uri, apiBaseUrl);
  const preview = variant ? treePhotoVariantUri(full, variant, apiBaseUrl) : full;
  return { preview, full };
};
