import SecureStorage from '@modules/auth/data/secureStorage';
import { API_CONFIG } from '@config/apiConfig';
import { handleAccountDisabledResponse } from '@services/sessionGuard';

export interface ApiHeaders {
  'Content-Type': 'application/json';
  Authorization: string;
  [key: string]: string;
}

export const getAuthHeaders = async (): Promise<ApiHeaders> => {
  const token = await SecureStorage.getToken();
  if (!token) {
    throw new Error('Token de autenticación no encontrado.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
};

const DEFAULT_API_TIMEOUT_MS = 30000;

/**
 * Error de API que conserva el status y el body JSON del backend (no solo el texto), para que
 * los callers puedan leer `retryable`, `userMessage`, `treeCreated`, `treeId`, etc.
 * `retryable` es true ante timeout/fallo de red, 5xx, o si el backend lo marca explícitamente.
 */
export class ApiError extends Error {
  status: number;
  body: any;
  retryable: boolean;
  timeout: boolean;

  constructor(status: number, body: any, fallbackText: string, timeout = false) {
    // Prioridad del texto: `userMessage` (pensado para mostrar) → `action.message` (motivo de un
    // rechazo de sitio en register-site) → `message` (register-complete no trae userMessage en los
    // 400 de sitio, y el texto crudo "Error de API (400): {...}" no sirve al usuario).
    const isObject = body && typeof body === 'object';
    const userMessage = isObject ? body.userMessage : undefined;
    const actionMessage = isObject && body.action && typeof body.action === 'object' ? body.action.message : undefined;
    const bodyMessage = isObject && status >= 400 && status < 500 ? body.message : undefined;
    const readable = [userMessage, actionMessage, bodyMessage].find((v) => typeof v === 'string' && v.trim());
    super(readable || `Error de API (${status}): ${fallbackText || ''}`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body ?? null;
    this.timeout = timeout;
    this.retryable = timeout || status === 0 || status >= 500 || body?.retryable === true;
  }
}

export const isApiError = (err: unknown): err is ApiError =>
  err instanceof ApiError || (typeof err === 'object' && err !== null && (err as any).name === 'ApiError');

/** Cabeceras para endpoints públicos (sin sesión). */
export const PUBLIC_JSON_HEADERS: Record<string, string> = { 'Content-Type': 'application/json' };

export const apiFetch = async <T>(
  endpoint: string,
  options: RequestInit = {},
  headers: Record<string, string>,
  timeoutMs: number = DEFAULT_API_TIMEOUT_MS,
): Promise<T> => {
  const fullUrl = endpoint.startsWith('http') ? endpoint : `${API_CONFIG.BASE_URL}${endpoint}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(fullUrl, { ...options, headers, signal: controller.signal });
  } catch (err: any) {
    // Timeout o fallo de red: outcome AMBIGUO (el backend pudo haber creado el árbol) → reintentable.
    const isTimeout = err?.name === 'AbortError';
    console.error(`[API ${isTimeout ? 'Timeout' : 'Network'}] URL: ${fullUrl} ${err?.message ?? ''}`);
    throw new ApiError(0, { retryable: true }, isTimeout ? 'Tiempo de espera agotado' : (err?.message || 'Error de red'), isTimeout);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const text = await response.text();
    let body: any = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = null; }
    console.error(`[API Error] Status: ${response.status} URL: ${fullUrl} Body: ${text}`);
    // 401 accountDisabled: la cuenta o el rol fueron deshabilitados → cerrar la sesión (punto único).
    handleAccountDisabledResponse(response.status, body);
    throw new ApiError(response.status, body, text || response.statusText);
  }

  return (await response.json()) as T;
};
