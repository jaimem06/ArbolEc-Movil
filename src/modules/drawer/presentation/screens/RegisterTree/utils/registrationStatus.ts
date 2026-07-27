/**
 * Estado de registro de un árbol (espejo del contrato backend/web) y observaciones de revisión.
 *
 * El formulario móvil guarda `estadoRegistro` como label ES ('No verificado' | 'En revisión' |
 * 'Verificado') para mínima churn con el código existente; backend usa el enum snake_case. Estos
 * helpers convierten en los límites (push/hidratación) y centralizan el manejo de observaciones,
 * evitando duplicar la lógica que vivía en correctionsService.
 */

export const REGISTRATION_STATUS = {
  NO_VERIFICADO: 'no_verificado',
  EN_REVISION: 'en_revision',
  VERIFICADO: 'verificado',
} as const;

export type RegistrationStatusValue =
  (typeof REGISTRATION_STATUS)[keyof typeof REGISTRATION_STATUS];

export const REGISTRATION_STATUS_LABELS: Record<RegistrationStatusValue, string> = {
  [REGISTRATION_STATUS.NO_VERIFICADO]: 'No verificado',
  [REGISTRATION_STATUS.EN_REVISION]: 'En revisión',
  [REGISTRATION_STATUS.VERIFICADO]: 'Verificado',
};

const ENUM_VALUES: RegistrationStatusValue[] = Object.values(REGISTRATION_STATUS);

// Acepta tanto labels ES (con o sin tilde) como el propio enum.
const NORMALIZED_TO_ENUM: Record<string, RegistrationStatusValue> = {
  'no verificado': REGISTRATION_STATUS.NO_VERIFICADO,
  'no_verificado': REGISTRATION_STATUS.NO_VERIFICADO,
  'en revisión': REGISTRATION_STATUS.EN_REVISION,
  'en revision': REGISTRATION_STATUS.EN_REVISION,
  'en_revision': REGISTRATION_STATUS.EN_REVISION,
  'verificado': REGISTRATION_STATUS.VERIFICADO,
};

/** Convierte label ES o enum a enum snake_case. Default seguro: no_verificado. */
export const labelToEnum = (value?: string | null): RegistrationStatusValue => {
  if (!value) return REGISTRATION_STATUS.NO_VERIFICADO;
  const norm = String(value).trim().toLowerCase();
  return NORMALIZED_TO_ENUM[norm] ?? REGISTRATION_STATUS.NO_VERIFICADO;
};

/** Convierte enum o label a label ES para mostrar en el formulario. */
export const enumToLabel = (value?: string | null): string =>
  REGISTRATION_STATUS_LABELS[labelToEnum(value)];

export interface RevisionObservation {
  id?: string;
  texto: string;
  createdAt?: string;
  createdBy?: string | null;
}

/** Parsea observaciones desde string JSON, array o null; descarta entradas sin texto. */
export const parseObservaciones = (raw: unknown): RevisionObservation[] => {
  if (raw == null) return [];
  let source: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return [];
    try {
      source = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(source)) return [];
  return source
    .map((item: any): RevisionObservation | null => {
      const texto = String(item?.texto ?? item?.text ?? item ?? '').trim();
      if (!texto) return null;
      return {
        id: item?.id,
        texto,
        createdAt: item?.createdAt,
        createdBy: item?.createdBy ?? null,
      };
    })
    .filter((o): o is RevisionObservation => o !== null);
};

/** Observaciones con texto, recortado. Mismo criterio que el backend (normalizeRevisionObservations). */
export const cleanRevisionObservations = (
  value: RevisionObservation[] | null | undefined,
): RevisionObservation[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map(item => ({ ...item, texto: String(item?.texto ?? '').trim() }))
    .filter(item => item.texto);
};

export const hasRevisionObservations = (
  value: RevisionObservation[] | null | undefined,
): boolean => cleanRevisionObservations(value).length > 0;

/** Nueva observación vacía con metadata (para el editor del admin). */
export const createObservation = (userId?: string | null): RevisionObservation => ({
  id: `review-${Date.now()}`,
  texto: '',
  createdAt: new Date().toISOString(),
  createdBy: userId ?? null,
});

/**
 * Clave de CONTENIDO estable de observaciones (solo textos en orden, ignorando id/createdAt/
 * createdBy). Espejo de `revisionContentKey` del backend: permite detectar si el admin cambió las
 * observaciones respecto a un snapshot sin falsos positivos por metadata. Acepta string|array|null.
 */
export const revisionContentKey = (value: unknown): string => {
  const textos = parseObservaciones(value).map(o => o.texto);
  return JSON.stringify(textos);
};

/** Serializa observaciones limpias a JSON para persistir/enviar; null si no hay ninguna. */
export const serializeObservaciones = (
  value: RevisionObservation[] | null | undefined,
): string | null => {
  const clean = cleanRevisionObservations(value);
  return clean.length ? JSON.stringify(clean) : null;
};
