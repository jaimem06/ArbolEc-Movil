/**
 * Reglas del reporte ciudadano (sin dependencias de React Native, para probarlas en Node).
 * Reflejan el contrato del backend `ArbolEc-B.v1/src/apiServices/citizenReport` (commit b9e233f).
 */

export type ReportEstado = 'pendiente' | 'asignado' | 'en_atencion' | 'resuelto' | 'descartado';
export type ReportPrioridad = 'baja' | 'media' | 'alta' | 'urgente';
export type StatusTarget = 'en_atencion' | 'resuelto';

export const OPEN_STATES: ReportEstado[] = ['pendiente', 'asignado', 'en_atencion'];
export const CLOSED_STATES: ReportEstado[] = ['resuelto', 'descartado'];
export const PRIORITIES: ReportPrioridad[] = ['urgente', 'alta', 'media', 'baja'];

export const ESTADO_LABELS: Record<ReportEstado, string> = {
  pendiente: 'Por asignar',
  asignado: 'Asignado',
  en_atencion: 'En atención',
  resuelto: 'Resuelto',
  descartado: 'Descartado',
};

export const PRIORIDAD_LABELS: Record<ReportPrioridad, string> = {
  urgente: 'Urgente',
  alta: 'Alta',
  media: 'Media',
  baja: 'Baja',
};

/** Límites del backend (validator + service). */
export const REPORT_LIMITS = {
  minPhotos: 3,
  maxPhotos: 5,
  maxPhotoBytes: 5 * 1024 * 1024,
  maxProblems: 20,
  descripcion: 1000,
  /** Mínimo propio de la app cuando no se marca ningún problema (el backend solo pide no vacío). */
  minDescripcionSinProblemas: 10,
  nombre: 100,
  contacto: 100,
  notaResolucion: 2000,
  motivoDescarte: 255,
} as const;

const STATUS_TRANSITIONS: Partial<Record<ReportEstado, StatusTarget[]>> = {
  asignado: ['en_atencion', 'resuelto'],
  en_atencion: ['resuelto'],
};

export const isClosed = (estado: ReportEstado): boolean => CLOSED_STATES.includes(estado);

export const allowedStatusTargets = (estado: ReportEstado): StatusTarget[] => STATUS_TRANSITIONS[estado] ?? [];

export interface ReportActions {
  canStart: boolean;
  canResolve: boolean;
  /** Admin: asignar (pendiente) o reasignar (asignado / en atención). */
  canAssign: boolean;
  /** Reasignar devuelve el reporte a "asignado" y vuelve a notificar (comportamiento del backend). */
  isReassign: boolean;
  canDiscard: boolean;
}

export const getReportActions = (params: {
  estado: ReportEstado;
  isAdmin: boolean;
  isAssignee: boolean;
}): ReportActions => {
  const { estado, isAdmin, isAssignee } = params;
  const targets = allowedStatusTargets(estado);
  const canManage = isAdmin || isAssignee;
  const open = !isClosed(estado);
  return {
    canStart: canManage && targets.includes('en_atencion'),
    canResolve: canManage && targets.includes('resuelto'),
    canAssign: isAdmin && open,
    isReassign: isAdmin && open && estado !== 'pendiente',
    canDiscard: isAdmin && open,
  };
};

// ---- Formulario ciudadano ----------------------------------------------------------------------

/** Solo letras (con tildes y ñ), espacios, apóstrofo y guion; se descarta lo demás al escribir. */
export const sanitizeNameInput = (text: string): string =>
  text.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ' -]/g, '').replace(/\s{2,}/g, ' ').slice(0, REPORT_LIMITS.nombre);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Contacto opcional: correo o teléfono (7 a 15 dígitos; admite +, espacios, guiones y paréntesis). */
export const validateContact = (raw: string): string | null => {
  const value = raw.trim();
  if (!value) return null;
  if (value.length > REPORT_LIMITS.contacto) return `Máximo ${REPORT_LIMITS.contacto} caracteres.`;
  if (value.includes('@')) return EMAIL_RE.test(value) ? null : 'El correo no es válido.';
  if (!/^\+?[\d\s()-]+$/.test(value)) return 'Escribe un teléfono o un correo válido.';
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? null : 'El teléfono debe tener entre 7 y 15 dígitos.';
};

export type CitizenFormField = 'problemas' | 'descripcion' | 'nombre' | 'contacto' | 'fotos';

export interface CitizenFormInput {
  problemIds: number[];
  descripcion: string;
  nombre: string;
  contacto: string;
  photoCount: number;
}

export interface CitizenFormValidation {
  ok: boolean;
  errors: Partial<Record<CitizenFormField, string>>;
  firstError: string | null;
}

export const validateCitizenForm = (input: CitizenFormInput): CitizenFormValidation => {
  const errors: Partial<Record<CitizenFormField, string>> = {};
  const descripcion = input.descripcion.trim();

  if (input.problemIds.length === 0 && descripcion.length < REPORT_LIMITS.minDescripcionSinProblemas) {
    errors.problemas = 'Marca al menos un problema o describe lo que observas (mínimo 10 caracteres).';
  }
  if (input.problemIds.length > REPORT_LIMITS.maxProblems) {
    errors.problemas = `Puedes marcar hasta ${REPORT_LIMITS.maxProblems} problemas.`;
  }
  if (descripcion.length > REPORT_LIMITS.descripcion) {
    errors.descripcion = `La descripción no debe superar los ${REPORT_LIMITS.descripcion} caracteres.`;
  }
  if (input.nombre.trim().length > REPORT_LIMITS.nombre) {
    errors.nombre = `El nombre no debe superar los ${REPORT_LIMITS.nombre} caracteres.`;
  }
  const contactError = validateContact(input.contacto);
  if (contactError) errors.contacto = contactError;
  if (input.photoCount < REPORT_LIMITS.minPhotos || input.photoCount > REPORT_LIMITS.maxPhotos) {
    errors.fotos = `Adjunta entre ${REPORT_LIMITS.minPhotos} y ${REPORT_LIMITS.maxPhotos} fotos del problema.`;
  }

  const order: CitizenFormField[] = ['problemas', 'descripcion', 'fotos', 'nombre', 'contacto'];
  const firstField = order.find((field) => errors[field]);
  return { ok: !firstField, errors, firstError: firstField ? errors[firstField]! : null };
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Solo se reportan árboles del servidor (UUID): los borradores locales (`local:…`) no existen allá. */
export const isReportableTreeId = (id: unknown): id is string => typeof id === 'string' && UUID_RE.test(id.trim());

// ---- Errores del backend ---------------------------------------------------------------------------

export type ReportErrorKind = 'offline' | 'retryable' | 'terminal' | 'refresh' | 'session' | 'forbidden';

export interface MappedReportError {
  message: string;
  kind: ReportErrorKind;
  code: string | null;
  /** El servidor ya tenía el reporte (409 tras un envío de resultado incierto). */
  alreadyReceived: boolean;
}

const FRIENDLY_MESSAGES: Record<string, { message: string; kind: ReportErrorKind }> = {
  duplicateOpenReport: { message: 'Ya enviaste un reporte de este árbol y todavía está en atención.', kind: 'terminal' },
  treeCooldown: { message: 'Ya reportaste este árbol en las últimas 24 horas. Inténtalo más tarde.', kind: 'terminal' },
  deviceRateLimitExceeded: { message: 'Alcanzaste el límite de 5 reportes por día desde este teléfono.', kind: 'terminal' },
  ipRateLimitExceeded: { message: 'Se alcanzó el límite de reportes por día desde esta red. Inténtalo mañana.', kind: 'terminal' },
  treeNotFound: { message: 'Este árbol no existe en el sistema.', kind: 'terminal' },
  treeNotAvailable: { message: 'Este árbol ya no está disponible para reportes.', kind: 'terminal' },
  photosRequired: { message: 'Adjunta entre 3 y 5 fotos del problema.', kind: 'terminal' },
  invalidPhotos: { message: 'Alguna foto no es válida (máximo 5 imágenes JPG, PNG o WebP de hasta 5 MB).', kind: 'terminal' },
  invalidImage: { message: 'No se pudo procesar una de las fotos. Quítala y tómala de nuevo.', kind: 'terminal' },
  invalidProblemTypes: { message: 'La lista de problemas cambió. Vuelve a abrir el formulario.', kind: 'refresh' },
  notAssignee: { message: 'Este reporte ya no está asignado a ti.', kind: 'refresh' },
  invalidTransition: { message: 'El estado del reporte cambió. Actualiza para ver su estado actual.', kind: 'refresh' },
  reportClosed: { message: 'El reporte ya fue resuelto o descartado.', kind: 'refresh' },
  userNotFound: { message: 'El usuario elegido no existe o está deshabilitado.', kind: 'terminal' },
  notFound: { message: 'El reporte ya no existe.', kind: 'refresh' },
  // API de permisos por asignación (nov. 2026).
  accountDisabled: { message: 'Tu cuenta no está habilitada. Contacta al administrador.', kind: 'session' },
  eventSessionNotAllowed: { message: 'Los reportes ciudadanos no están disponibles en una sesión de evento.', kind: 'forbidden' },
  detailNotAllowed: { message: 'No tienes acceso al detalle de este árbol. Contacta al administrador.', kind: 'forbidden' },
};

/**
 * Traduce un error de la API (`ApiError`: `status` + `body`) a un mensaje para el usuario.
 * `ambiguousRetry`: el intento anterior terminó por red o timeout, así que un 409 de duplicado
 * significa que el servidor sí recibió el reporte.
 */
export const mapReportError = (err: unknown, options: { ambiguousRetry?: boolean } = {}): MappedReportError => {
  const status = typeof (err as any)?.status === 'number' ? (err as any).status : null;
  const body = (err as any)?.body ?? null;
  const code: string | null = typeof body?.error === 'string' ? body.error : null;

  if (status === null) {
    return { message: 'No se pudo completar la operación. Inténtalo de nuevo.', kind: 'retryable', code: null, alreadyReceived: false };
  }
  if (status === 0) {
    return { message: 'Sin conexión con el servidor. Verifica tu internet e inténtalo de nuevo.', kind: 'offline', code: null, alreadyReceived: false };
  }
  if (code === 'duplicateOpenReport' && options.ambiguousRetry) {
    return { message: 'Tu reporte ya fue recibido.', kind: 'terminal', code, alreadyReceived: true };
  }
  if (code && FRIENDLY_MESSAGES[code]) {
    // El backend ya redacta `userMessage` para mostrar; se prefiere sobre el texto local cuando viene.
    const userMessage = typeof body?.userMessage === 'string' && body.userMessage.trim() ? body.userMessage : null;
    return { ...FRIENDLY_MESSAGES[code], ...(userMessage ? { message: userMessage } : {}), code, alreadyReceived: false };
  }
  if ((status === 401 || status === 403) && body?.auth === false) {
    return { message: 'Tu sesión expiró. Vuelve a iniciar sesión.', kind: 'session', code: 'sessionExpired', alreadyReceived: false };
  }
  if (status === 403) {
    return { message: 'No tienes permisos para esta acción.', kind: 'forbidden', code: 'forbidden', alreadyReceived: false };
  }
  if (status === 400 && Array.isArray(body?.errors) && body.errors.length > 0) {
    const first = body.errors[0];
    return { message: typeof first?.msg === 'string' ? first.msg : 'Los datos enviados no son válidos.', kind: 'terminal', code: 'validation', alreadyReceived: false };
  }
  if (status >= 500) {
    return { message: 'El servidor tuvo un problema. Inténtalo de nuevo en unos minutos.', kind: 'retryable', code, alreadyReceived: false };
  }
  return {
    message: typeof body?.message === 'string' && body.message ? body.message : 'No se pudo completar la operación.',
    kind: 'terminal',
    code,
    alreadyReceived: false,
  };
};

// ---- Utilidades de datos -------------------------------------------------------------------------

/**
 * El backend arma las URLs de fotos con su propio `API_BASE_URL` (en desarrollo `localhost`, que en
 * el teléfono es el propio teléfono). Se cambia solo el origen por el de la app y se conserva la ruta;
 * en producción queda igual.
 */
export const rebaseToApiHost = (url: string | null | undefined, apiBaseUrl: string): string | null => {
  if (!url) return null;
  const origin = apiBaseUrl.match(/^https?:\/\/[^/]+/i)?.[0];
  return origin ? url.replace(/^https?:\/\/[^/]+/i, origin) : url;
};

/** Une páginas sin repetir reportes (una inserción entre páginas desplaza el offset). */
export const mergeById = <T extends { id: number }>(current: T[], next: T[]): T[] => {
  const seen = new Set(current.map((item) => item.id));
  return [...current, ...next.filter((item) => !seen.has(item.id))];
};

export const dedupeBy = <T>(items: T[], key: (item: T) => string | null | undefined): T[] => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const value = key(item);
    if (!value || seen.has(value)) return false;
    seen.add(value);
    return true;
  });
};

// ---- Historial local de envíos (antispam previo a subir las fotos) ------------------------------

export interface SentReportEntry {
  treeId: string;
  reportId: number;
  createdAt: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_REPORTS_PER_DAY = 5;

/**
 * Comprueba en el teléfono las reglas del backend que no dependen del servidor (24 h por árbol y
 * 5 reportes por día), para no subir hasta 25 MB de fotos y recibir un 409/429. Es una aproximación:
 * el servidor sigue siendo la autoridad.
 */
export const checkLocalEligibility = (
  history: SentReportEntry[],
  treeId: string,
  now: number = Date.now(),
): { ok: true } | { ok: false; message: string } => {
  const recent = history.filter((entry) => now - entry.createdAt < DAY_MS);
  if (recent.some((entry) => entry.treeId === treeId)) {
    return { ok: false, message: FRIENDLY_MESSAGES.treeCooldown.message };
  }
  if (recent.length >= MAX_REPORTS_PER_DAY) {
    return { ok: false, message: FRIENDLY_MESSAGES.deviceRateLimitExceeded.message };
  }
  return { ok: true };
};

/** Conserva solo lo de las últimas 24 h para que el historial no crezca. */
export const pruneHistory = (history: SentReportEntry[], now: number = Date.now()): SentReportEntry[] =>
  history.filter((entry) => Number.isFinite(entry.createdAt) && now - entry.createdAt < DAY_MS);
