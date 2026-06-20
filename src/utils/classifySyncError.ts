import { isApiError } from './apiUtils';

/**
 * Clasificación del error de un intento de sync de árbol, para decidir si reintentar
 * automáticamente o escalar a "necesita atención" (y ofrecer reintento manual / exportar / descartar).
 *
 * - `transient`: timeout, red, 5xx o el backend lo marca `retryable` → reintento automático con backoff.
 * - `terminal_conflict`: 400/422 o 409 idempotencyConflict → el reenvío fallará igual; requiere acción.
 * - `terminal_deleted`: 409 treeDeleted → el árbol ya no existe en el backend; nada que reenviar.
 * - `terminal_tenant`: 403 / CrossTenantTreeError → no es error de datos; se resuelve activando el
 *   tenant correcto. No penaliza (no cuenta hacia el tope ni se marca como error duro).
 */
export type SyncErrorKind = 'transient' | 'terminal_conflict' | 'terminal_deleted' | 'terminal_tenant';

export interface ClassifiedSyncError {
  kind: SyncErrorKind;
  /** true solo para `transient`: elegible para reintento automático. */
  autoRetry: boolean;
  /** HTTP status si el error proviene del backend; null en errores locales/red. */
  status: number | null;
  /** Código de negocio del backend (`body.error`), ej. 'treeDeleted', 'idempotencyConflict'. */
  code: string | null;
  /** Mensaje legible para mostrar al usuario. */
  message: string;
}

const errorName = (error: unknown): string =>
  (typeof error === 'object' && error !== null && 'name' in error)
    ? String((error as { name?: unknown }).name ?? '')
    : '';

const errorMessage = (error: unknown, fallback: string): string => {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
};

export const classifySyncError = (error: unknown): ClassifiedSyncError => {
  // Cross-tenant: detectado por name (no por instanceof) para no acoplar con localTreeService
  // (evita import circular). El backend equivalente responde 403.
  if (errorName(error) === 'CrossTenantTreeError') {
    return {
      kind: 'terminal_tenant',
      autoRetry: false,
      status: 403,
      code: 'crossTenant',
      message: errorMessage(error, 'El árbol pertenece a otro tenant. Activa el tenant correcto para sincronizarlo.'),
    };
  }

  // Subida de fotos incompleta: estado intermedio reintentable (el árbol ya existe en el servidor).
  if (errorName(error) === 'PendingPhotoUploadError') {
    return {
      kind: 'transient',
      autoRetry: true,
      status: null,
      code: 'pendingPhotos',
      message: errorMessage(error, 'El árbol se creó, pero faltan fotos por subir. Se reintentará.'),
    };
  }

  if (isApiError(error)) {
    const status = error.status ?? null;
    const code = (error.body && typeof error.body === 'object' ? (error.body.error ?? null) : null) as string | null;
    const userMessage = error.body && typeof error.body === 'object' ? error.body.userMessage : undefined;
    const message = errorMessage({ message: userMessage }, errorMessage(error, 'Error al sincronizar el árbol.'));

    // Transitorio: timeout / red / 5xx / marcado retryable por el backend.
    if (error.retryable) {
      return { kind: 'transient', autoRetry: true, status, code, message };
    }

    if (status === 403) {
      return { kind: 'terminal_tenant', autoRetry: false, status, code, message };
    }

    // 409 treeDeleted: el árbol fue eliminado en el backend; no puede reenviarse.
    if (status === 409 && code === 'treeDeleted') {
      return { kind: 'terminal_deleted', autoRetry: false, status, code, message };
    }

    // 409 idempotencyConflict u otros 409, 400, 422: el reenvío fallará igual → requiere acción.
    return { kind: 'terminal_conflict', autoRetry: false, status, code, message };
  }

  // Error local/desconocido (no ApiError): se trata como transitorio para no descartar datos por un
  // fallo posiblemente temporal; tras agotar los reintentos automáticos pasará a "necesita atención".
  return {
    kind: 'transient',
    autoRetry: true,
    status: null,
    code: null,
    message: errorMessage(error, 'Error al sincronizar el árbol.'),
  };
};
