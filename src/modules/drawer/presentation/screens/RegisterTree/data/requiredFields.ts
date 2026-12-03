import type { RegisterTreeForm } from '../types';
import { MIN_TREE_PHOTOS } from './registerService';

export type RequiredFieldConfig = {
  keyPath: string;
  label: string;
  step: number;
  isMissing?: (source: RegisterTreeForm) => boolean;
};

// Validadores estrictos (regex-anclados): "abc", "0", "-3" o "1e5" pasaban el chequeo de
// "string no vacío" y llegaban al backend como parseFloat(...)||0.
export const isIntegerInRange = (value: unknown, min: number, max: number): boolean => {
  const text = String(value ?? '').trim();
  if (!/^\d+$/.test(text)) return false;
  const numericValue = Number(text);
  return numericValue >= min && numericValue <= max;
};

export const isNonNegativeDecimal = (value: unknown): boolean => {
  const text = String(value ?? '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(text) && Number(text) >= 0;
};

export const parsePositiveDecimal = (value: unknown): number | null => {
  const text = String(value ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const numericValue = Number(text);
  return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : null;
};

const isPositiveDecimal = (value: unknown): boolean => parsePositiveDecimal(value) !== null;

/**
 * Campos obligatorios para registrar un árbol, por paso del formulario. Fuente única para el
 * registro normal, la revisión del modo pipeline y la clasificación del guardado en lote.
 */
export const REQUIRED_FIELDS: RequiredFieldConfig[] = [
  { keyPath: 'lat', label: 'Latitud', step: 0 },
  { keyPath: 'lng', label: 'Longitud', step: 0 },
  { keyPath: 'sitio', label: 'Sitio', step: 0 },
  { keyPath: 'referencia_ubicacion', label: 'Referencia de ubicación', step: 0 },
  { keyPath: 'ejeVerde', label: 'Eje Verde', step: 0 },
  { keyPath: 'emplazamiento', label: 'Emplazamiento', step: 0 },
  { keyPath: 'familia', label: 'Familia', step: 1 },
  { keyPath: 'especie', label: 'Especie', step: 1 },
  { keyPath: 'nombreComun', label: 'Nombre común', step: 1 },
  {
    // Sin este mínimo aquí, un árbol offline con menos fotos se guardaba bien y luego el
    // sync fallaba con "Se requieren al menos 5 fotos" en CADA reintento hasta agotarlos.
    keyPath: 'photoUris',
    label: `Fotografías (mínimo ${MIN_TREE_PHOTOS})`,
    step: 1,
    isMissing: (source) => (source.photoUris || []).length < MIN_TREE_PHOTOS,
  },
  { keyPath: 'colector', label: 'Colector', step: 1 },
  { keyPath: 'alturaTotal', label: 'Altura total', step: 2, isMissing: (s) => !isPositiveDecimal(s.alturaTotal) },
  { keyPath: 'circunferencia', label: 'Circunferencia', step: 2, isMissing: (s) => !isPositiveDecimal(s.circunferencia) },
  { keyPath: 'diametro', label: 'Diámetro', step: 2, isMissing: (s) => !isPositiveDecimal(s.diametro) },
  { keyPath: 'alturaComercial', label: 'Altura comercial', step: 2, isMissing: (s) => !isPositiveDecimal(s.alturaComercial) },
  {
    keyPath: 'bifurcaciones',
    label: 'Bifurcaciones en raíz',
    step: 2,
    // Rango 0-10: el servidor acepta 0 como valor válido. Vacío sigue faltando.
    isMissing: (s) => !isIntegerInRange(s.bifurcaciones, 0, 10),
  },
  { keyPath: 'inclArbol', label: 'Inclinación de fuste - grados', step: 2, isMissing: (s) => !isNonNegativeDecimal(s.inclArbol) },
  { keyPath: 'compInclArbol', label: 'Inclinación de fuste - compensación', step: 2, isMissing: (s) => !isNonNegativeDecimal(s.compInclArbol) },
  { keyPath: 'copaNS', label: 'Copa N-S', step: 2, isMissing: (s) => !isPositiveDecimal(s.copaNS) },
  { keyPath: 'copaEO', label: 'Copa E-O', step: 2, isMissing: (s) => !isPositiveDecimal(s.copaEO) },
  { keyPath: 'follaje', label: 'Follaje', step: 2 },
  { keyPath: 'fitosanitario.copa', label: 'Estado de copa', step: 2 },
  { keyPath: 'madurez', label: 'Madurez', step: 2 },
  { keyPath: 'floracion', label: 'Floración', step: 2 },
  { keyPath: 'fructificacion', label: 'Fructificación', step: 2 },
  { keyPath: 'rectitud', label: 'Rectitud', step: 2 },
  { keyPath: 'espacioCrec', label: 'Espacio de crecimiento', step: 2 },
  // Fitosanitario y riesgos granulares: un solo item agrupado no dejaba ver CUAL falta ni
  // permitia saltar al campo, porque el modal de faltantes navega por (step, keyPath).
  { keyPath: 'fitosanitario.raiz', label: 'Estado fitosanitario - raíz', step: 3 },
  { keyPath: 'fitosanitario.fuste', label: 'Estado fitosanitario - fuste', step: 3 },
  { keyPath: 'fitosanitario.corteza', label: 'Estado fitosanitario - corteza', step: 3 },
  { keyPath: 'fitosanitario.ramas', label: 'Estado fitosanitario - ramas', step: 3 },
  { keyPath: 'fitosanitario.hojas', label: 'Estado fitosanitario - hojas', step: 3 },
  { keyPath: 'fitosanitario.cima', label: 'Estado fitosanitario - cima', step: 3 },
  { keyPath: 'riesgos.danoRaices', label: 'Daño por raíces', step: 4 },
  { keyPath: 'riesgos.construcciones', label: 'Afectación a construcciones', step: 4 },
  { keyPath: 'riesgos.circulacion', label: 'Interferencia en circulación', step: 4 },
  { keyPath: 'riesgos.redesAereas', label: 'Interferencia en redes aéreas', step: 4 },
  { keyPath: 'riesgos.caida', label: 'Riesgo de caída', step: 4 },
  { keyPath: 'nivelRiesgoGeneral', label: 'Nivel de riesgos', step: 4 },
  { keyPath: 'prioridadAtencion', label: 'Prioridad de atención', step: 4 },
];

const getValueByPath = (source: any, path: string) =>
  path.split('.').reduce((current, key) => (current == null ? undefined : current[key]), source);

export const isFieldMissing = (form: RegisterTreeForm, field: RequiredFieldConfig): boolean => {
  if (field.isMissing) return field.isMissing(form);
  const value = getValueByPath(form, field.keyPath);
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
};

/** Campos obligatorios vacíos o inválidos; con `steps`, solo los de esos pasos. */
export const getMissingRequiredFields = (form: RegisterTreeForm, steps?: number[]): RequiredFieldConfig[] =>
  REQUIRED_FIELDS.filter((field) => (!steps || steps.includes(field.step)) && isFieldMissing(form, field));

/** Regla del backend: la altura comercial no puede superar la total. */
export const hasInvalidHeights = (form: RegisterTreeForm): boolean => {
  const total = parsePositiveDecimal(form.alturaTotal);
  const commercial = parsePositiveDecimal(form.alturaComercial);
  return total !== null && commercial !== null && commercial > total;
};
