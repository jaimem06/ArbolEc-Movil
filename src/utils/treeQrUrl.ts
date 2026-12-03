import { QR_URL_PREFIXES } from '@env';
import { API_CONFIG } from '@config/apiConfig';

/**
 * Contenido del QR de un árbol. El backend no genera imágenes de QR: la etiqueta física codifica la
 * URL pública del árbol en la web (`https://<host>/<prefijo>/<código>`), que es exactamente lo que
 * el escáner de la app sabe leer (`extractTreeCodeFromUrl` acepta los prefijos de QR_URL_PREFIXES,
 * por defecto tree, loja y cuenca). La web vive en el mismo host que la API (BASE_URL sin `/app2`).
 */
export const buildTreeQrUrl = (
  code: string,
  options?: { apiBaseUrl?: string; prefixes?: string },
): string | null => {
  const trimmed = (code ?? '').trim();
  if (!trimmed) return null;
  const apiBaseUrl = options?.apiBaseUrl ?? API_CONFIG.BASE_URL;
  const origin = apiBaseUrl?.match(/^https?:\/\/[^/]+/i)?.[0];
  if (!origin) return null;
  const prefix = (options?.prefixes ?? QR_URL_PREFIXES ?? '')
    .split(',')
    .map((part) => part.trim())
    .find(Boolean) ?? 'tree';
  return `${origin}/${prefix}/${encodeURIComponent(trimmed)}`;
};
