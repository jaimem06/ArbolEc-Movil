import type { MaterialCommunityIcons } from '@expo/vector-icons';

export type RegisterStepId = 'location' | 'info' | 'measure' | 'phyto' | 'risk' | 'review';

export interface RegisterStepMeta {
  id: RegisterStepId;
  /** Título del paso, tal como lo ve el usuario en el Stepper y en la revisión. */
  label: string;
  /** Ícono de MaterialCommunityIcons compartido por el Stepper, la revisión y la revisión pipeline. */
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  /** Color de acento de la sección en la revisión. */
  color: string;
}

/**
 * Fuente única de los pasos del registro. El índice coincide con `step` de `requiredFields.ts`
 * (location=0, info=1, measure=2, phyto=3, risk=4, review=5): si se reordena, hay que reordenar ahí.
 * Mantener íconos y títulos iguales en todas las pantallas evita que el usuario tenga que
 * "traducir" la revisión al paso donde corrige.
 */
export const REGISTER_STEPS: readonly RegisterStepMeta[] = [
  { id: 'location', label: 'Ubicación Geográfica', icon: 'map-marker', color: '#1976D2' },
  { id: 'info', label: 'Información General', icon: 'information-outline', color: '#388E3C' },
  { id: 'measure', label: 'Mediciones Avanzadas', icon: 'ruler-square-compass', color: '#7B1FA2' },
  { id: 'phyto', label: 'Estado Fitosanitario', icon: 'bug', color: '#F57C00' },
  { id: 'risk', label: 'Riesgos del Árbol', icon: 'alert-outline', color: '#D32F2F' },
  { id: 'review', label: 'Revisión de Datos', icon: 'clipboard-check-outline', color: '#2E7D32' },
];

export const REGISTER_STEP_BY_ID: Readonly<Record<RegisterStepId, RegisterStepMeta>> = Object.fromEntries(
  REGISTER_STEPS.map((step) => [step.id, step]),
) as Record<RegisterStepId, RegisterStepMeta>;
