/**
 * Servicio de elevación por coordenada.
 *
 * El sensor del teléfono solo conoce la altitud de la posición física actual, así que para una
 * coordenada escrita a mano o tocada en el mapa se consulta la altitud del terreno a Open-Meteo
 * (API pública, gratuita, sin API key). Solo funciona con internet; el llamador decide el fallback
 * offline (mantener la altitud actual y avisar).
 */

const OPEN_METEO_ELEVATION_URL = 'https://api.open-meteo.com/v1/elevation';
const ELEVATION_REQUEST_TIMEOUT_MS = 8000;

/**
 * Obtiene la altitud del terreno (m s.n.m.) para una coordenada.
 * @returns metros redondeados, o `null` si el payload no trae un valor numérico válido.
 * @throws si la red falla, hay timeout o el servidor responde no-OK (el llamador clasifica offline/error).
 */
export const fetchElevationMeters = async (
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<number | null> => {
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), ELEVATION_REQUEST_TIMEOUT_MS);

  const onExternalAbort = () => timeoutController.abort();
  signal?.addEventListener('abort', onExternalAbort);

  try {
    const url = `${OPEN_METEO_ELEVATION_URL}?latitude=${lat}&longitude=${lng}`;
    const response = await fetch(url, { signal: timeoutController.signal });

    if (!response.ok) {
      throw new Error(`Open-Meteo elevation respondió ${response.status}`);
    }

    const payload = (await response.json()) as { elevation?: unknown };
    const elevation = Array.isArray(payload?.elevation) ? payload.elevation[0] : undefined;

    return typeof elevation === 'number' && Number.isFinite(elevation)
      ? Math.round(elevation)
      : null;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
};
