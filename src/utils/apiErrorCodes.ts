/**
 * Códigos estables (`body.error`) que devuelve la API de permisos por asignación (backend develop,
 * noviembre 2026). Se decide por el código antes que por el status HTTP: un 403 ya no significa
 * "tenant equivocado" en la mayoría de los casos, sino "sin permiso".
 */

/** 401: el usuario o su rol fueron deshabilitados aunque el JWT siga vigente. Hay que cerrar la sesión. */
export const ACCOUNT_DISABLED_CODE = 'accountDisabled';

/** 403: sesión de evento que intenta cambiar de institución. Se mantiene como "tenant equivocado". */
export const TENANT_ACCESS_DENIED_CODE = 'tenantAccessDenied';

/**
 * Rechazos de permiso definitivos: activar otro tenant no los resuelve y reenviar fallaría igual.
 * - updateNotAllowed (403): sin `canUpdate` en el tenant del árbol, o mover/dejar sin institución sin ser admin.
 * - registerNotAllowed (422): sin `canRegister` en el tenant activo del token.
 * - detailNotAllowed (403): ficha completa sin asignación activa al tenant del árbol.
 * - eventTreeAccessDenied (403): sesión de evento que escribe en un árbol ajeno a su evento.
 * - eventSessionNotAllowed (403): sesión de evento usando funciones de la cuenta del designado.
 */
export const PERMISSION_ERROR_CODES = new Set<string>([
  'updateNotAllowed',
  'registerNotAllowed',
  'detailNotAllowed',
  'eventTreeAccessDenied',
  'eventSessionNotAllowed',
]);

export const getApiErrorCode = (body: unknown): string | null => {
  if (!body || typeof body !== 'object') return null;
  const code = (body as { error?: unknown }).error;
  return typeof code === 'string' && code.trim() ? code : null;
};

export const getApiUserMessage = (body: unknown): string | null => {
  if (!body || typeof body !== 'object') return null;
  const message = (body as { userMessage?: unknown }).userMessage;
  return typeof message === 'string' && message.trim() ? message : null;
};

export const isPermissionErrorCode = (code: string | null | undefined): boolean =>
  Boolean(code) && PERMISSION_ERROR_CODES.has(code as string);

export const isAccountDisabledResponse = (status: number, body: unknown): boolean =>
  status === 401 && getApiErrorCode(body) === ACCOUNT_DISABLED_CODE;
