import { isApiError } from './apiUtils';
import {
  ACCOUNT_DISABLED_CODE,
  getApiErrorCode,
  getApiUserMessage,
  isPermissionErrorCode,
  TENANT_ACCESS_DENIED_CODE,
} from './apiErrorCodes';

/**
 * Clasificación del error de un intento de sync de árbol, para decidir si reintentar
 * automáticamente o escalar a "necesita atención" (y ofrecer reintento manual / exportar / descartar).
 *
 * Se decide primero por `body.error` (código estable de la API de permisos por asignación) y
 * después por el status:
 * - `transient`: timeout, red, 5xx o el backend lo marca `retryable` → reintento automático con backoff.
 * - `terminal_permission`: 401 accountDisabled, 403 updateNotAllowed/detailNotAllowed/
 *   eventTreeAccessDenied/eventSessionNotAllowed, 422 registerNotAllowed → rechazo por permiso.
 *   Activar otro tenant NO lo resuelve y reenviar fallaría igual; se muestra el `userMessage`.
 * - `terminal_conflict`: 400/422 o 409 idempotencyConflict → el reenvío fallará igual; requiere acción.
 * - `terminal_deleted`: 409 treeDeleted → el árbol ya no existe en el backend; nada que reenviar.
 * - `terminal_tenant`: 403 tenantAccessDenied (u otro 403 sin código conocido) / CrossTenantTreeError →
 *   no es error de datos; se resuelve activando el tenant correcto. No penaliza.
 */
export type SyncErrorKind =
  | 'transient'
  | 'terminal_conflict'
  | 'terminal_deleted'
  | 'terminal_tenant'
  | 'terminal_permission';

export interface ClassifiedSyncError {
  kind: SyncErrorKind;
  /** true solo para `transient`: elegible para reintento automático. */
  autoRetry: boolean;
  /** HTTP status si el error proviene del backend; null en errores locales/red. */
  status: number | null;
  /** Código de negocio del backend (`body.error`), ej. 'treeDeleted', 'updateNotAllowed'. */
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

const PERMISSION_FALLBACK_MESSAGE = 'No tienes permiso para esta acción en esta institución. Contacta al administrador.';

/** Clasifica por el código estable de la API; null si el código no decide por sí solo. */
const classifyByCode = (
  code: string | null,
  status: number | null,
  message: string,
): ClassifiedSyncError | null => {
  if (!code) return null;
  if (code === ACCOUNT_DISABLED_CODE) {
    // La sesión se cierra en sessionGuard; aquí solo evitamos reintentar.
    return { kind: 'terminal_permission', autoRetry: false, status, code, message };
  }
  if (isPermissionErrorCode(code)) {
    return { kind: 'terminal_permission', autoRetry: false, status, code, message };
  }
  if (code === TENANT_ACCESS_DENIED_CODE) {
    return { kind: 'terminal_tenant', autoRetry: false, status, code, message };
  }
  return null;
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

  // Subida de fotos incompleta: estado intermedio reintentable (el árbol ya existe en el servidor),
  // salvo que el servidor la haya rechazado por permiso (403 updateNotAllowed): reintentar fallaría igual.
  if (errorName(error) === 'PendingPhotoUploadError') {
    const photoError = error as { status?: number; code?: string | null };
    const photoStatus = typeof photoError.status === 'number' ? photoError.status : null;
    const byCode = classifyByCode(
      photoError.code ?? null,
      photoStatus,
      errorMessage(error, PERMISSION_FALLBACK_MESSAGE),
    );
    if (byCode) return byCode;
    return {
      kind: 'transient',
      autoRetry: true,
      status: photoStatus,
      code: 'pendingPhotos',
      message: errorMessage(error, 'El árbol se creó, pero faltan fotos por subir. Se reintentará.'),
    };
  }

  if (isApiError(error)) {
    const status = error.status ?? null;
    const code = getApiErrorCode(error.body);
    const userMessage = getApiUserMessage(error.body);
    const message = userMessage ?? errorMessage(error, 'Error al sincronizar el árbol.');

    // Códigos de permiso: deciden antes que el status (un 403 ya no es "tenant equivocado").
    const byCode = classifyByCode(code, status, userMessage ?? errorMessage(error, PERMISSION_FALLBACK_MESSAGE));
    if (byCode) return byCode;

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
