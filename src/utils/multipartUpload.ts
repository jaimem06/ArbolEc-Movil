import { ApiError } from './apiUtils';

export type MultipartResponse = {
  status: number;
  ok: boolean;
  text: string;
  /** JSON parseado de la respuesta, o null si no era JSON. */
  body: any;
};

export type MultipartOptions = {
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Avance de la subida entre 0 y 1. */
  onProgress?: (fraction: number) => void;
};

const DEFAULT_TIMEOUT_MS = 120000;

/**
 * POST multipart/form-data con XMLHttpRequest.
 *
 * NO usar `fetch` para subir archivos: Expo reemplaza el fetch global por `expo/fetch`
 * (`expo/src/winter/runtime.native.ts`) y su serializador de FormData rechaza el descriptor de
 * archivo por URI de React Native (`{ uri, name, type }`) con "Unsupported FormDataPart
 * implementation". XHR es la capa nativa de RN: sube el archivo desde su URI sin cargarlo en
 * memoria JS. Tampoco se fija `Content-Type`: RN lo genera con el boundary correcto.
 *
 * Resuelve con cualquier respuesta HTTP (el llamador decide qué hacer con un 4xx/5xx) y rechaza
 * con `ApiError(0)` reintentable ante fallo de red o timeout: el resultado es ambiguo (el servidor
 * pudo haber procesado el envío).
 */
export const postMultipart = (
  url: string,
  formData: FormData,
  options: MultipartOptions = {},
): Promise<MultipartResponse> =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.timeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    request.setRequestHeader('Accept', 'application/json');
    Object.entries(options.headers ?? {}).forEach(([name, value]) => {
      if (name.toLowerCase() !== 'content-type') request.setRequestHeader(name, value);
    });

    if (options.onProgress && request.upload) {
      request.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          options.onProgress?.(Math.min(1, event.loaded / event.total));
        }
      };
    }

    request.onload = () => {
      const text = request.responseText ?? '';
      let body: any = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = null;
      }
      resolve({ status: request.status, ok: request.status >= 200 && request.status < 300, text, body });
    };
    request.onerror = () => reject(new ApiError(0, { retryable: true }, 'No se pudo conectar con el servidor'));
    request.ontimeout = () => reject(new ApiError(0, { retryable: true }, 'Tiempo de espera agotado', true));

    request.send(formData);
  });
