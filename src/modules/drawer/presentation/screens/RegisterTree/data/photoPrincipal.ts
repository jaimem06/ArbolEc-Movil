/**
 * Helpers puros para la "foto principal" del árbol.
 *
 * Representación:
 * - UI/estado: `principalPhotoIndex` (transitorio; estable ante crop/pin que cambian URIs in-place).
 * - Durable/sync: `principalPhotoUri` (string calculado al guardar, post-persist).
 *
 * Dos resolvedores DISTINTOS a propósito:
 * - `resolvePrincipalIndex`: para UI/estado. SIEMPRE devuelve un índice válido (fallback).
 * - `findPrincipalIndexInBatch`: para upload/sync. Devuelve `null` si la principal NO está en el
 *   batch → el caller NO debe enviar `principalIndex` (evita marcar mal la primera pendiente).
 */

/** Normaliza URIs: trim, sin vacíos y sin duplicados (preserva orden de inserción). Sin slice. */
export const normalizePhotoUris = (uris?: string[] | null): string[] =>
  Array.from(new Set((uris || []).map((uri) => String(uri || '').trim()).filter(Boolean)));

/**
 * Índice de la foto principal para PINTAR/SELECCIONAR en UI. Siempre válido:
 * si `principalPhotoUri` no está en `uris` (o es null), cae a `fallback` clampeado al rango.
 */
export const resolvePrincipalIndex = (
  uris: string[],
  principalPhotoUri?: string | null,
  fallback = 0,
): number => {
  if (!uris || uris.length === 0) return 0;
  const target = String(principalPhotoUri || '').trim();
  if (target) {
    const idx = uris.indexOf(target);
    if (idx >= 0) return idx;
  }
  return Math.min(Math.max(fallback, 0), uris.length - 1);
};

/**
 * Índice de la principal DENTRO de un batch para subir/sincronizar. `null` si no está presente
 * (p.ej. ya confirmada en el server) → NO enviar `principalIndex`.
 */
export const findPrincipalIndexInBatch = (
  batch: string[],
  principalPhotoUri?: string | null,
): number | null => {
  const target = String(principalPhotoUri || '').trim();
  if (!target || !batch?.length) return null;
  const idx = batch.indexOf(target);
  return idx >= 0 ? idx : null;
};
