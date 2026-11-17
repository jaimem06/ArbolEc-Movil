import type { MaterialIcons } from '@expo/vector-icons';
import type { TreeDataItem, TreeFilters, TreeRegistrationStatus, TreeSort } from '../data/treeListService';

type IconName = keyof typeof MaterialIcons.glyphMap;

/**
 * Paleta de la lista sobre fondo oscuro. Mismos tonos que la leyenda del mapa (azul verificado,
 * carmesí sin verificar, naranja por corregir) pero aclarados para que se lean sobre `primary.dark`.
 */
export const LIST_COLORS = {
  cardBg: 'rgba(22, 44, 60, 0.96)',
  cardBorder: 'rgba(160, 230, 126, 0.12)',
  surface: 'rgba(255, 255, 255, 0.06)',
  surfaceStrong: 'rgba(255, 255, 255, 0.1)',
  divider: 'rgba(255, 255, 255, 0.08)',
  accent: '#A0E67E',
  textStrong: '#F4F7F5',
  textMuted: 'rgba(224, 224, 224, 0.68)',
  textSubtle: 'rgba(224, 224, 224, 0.45)',
  verified: '#60A5FA',
  unverified: '#F87171',
  review: '#FBBF24',
  local: '#C4B5FD',
  danger: '#F87171',
  warning: '#FBBF24',
  info: '#7DD3FC',
};

export const STATUS_META: Record<TreeRegistrationStatus, { label: string; color: string; icon: IconName }> = {
  verificado: { label: 'Verificado', color: LIST_COLORS.verified, icon: 'verified' },
  no_verificado: { label: 'Sin verificar', color: LIST_COLORS.unverified, icon: 'help-outline' },
  en_revision: { label: 'En revisión', color: LIST_COLORS.review, icon: 'rate-review' },
};

const SYNC_LABELS: Record<string, string> = {
  pending_full: 'Pendiente de envío',
  pending_draft: 'Borrador',
  pending_update: 'Edición pendiente',
  pending_photos: 'Fotos pendientes',
  synced: 'Enviado',
};

export const getSyncLabel = (item: TreeDataItem): string =>
  item.isLocal ? SYNC_LABELS[item.syncStatus ?? ''] ?? 'Registro local' : 'Sincronizado';

export const getRiskColor = (risk: string): string | null => {
  const level = risk.trim().toLowerCase();
  if (level === 'alto' || level === 'extremo') return LIST_COLORS.danger;
  if (level === 'medio') return LIST_COLORS.warning;
  if (level === 'bajo') return LIST_COLORS.accent;
  return null;
};

const numberFormatter = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });

/** "35,5 cm" o null si no hay medida (0 o vacío no se muestra como dato real). */
export const formatMeasure = (value: number | null, unit: string): string | null =>
  value === null || value <= 0 ? null : `${numberFormatter.format(value)} ${unit}`;

export const formatCount = (value: number): string => numberFormatter.format(value);

/** Diámetro medio de copa a partir de N-S y E-O. */
export const getCrownDiameter = (item: TreeDataItem): number | null => {
  const values = [item.copaNS, item.copaEW].filter((v): v is number => v !== null && v > 0);
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export const formatRelativeDate = (iso: string): string => {
  if (!iso) return 'Sin fecha';
  const date = new Date(iso);
  if (isNaN(date.getTime())) return 'Sin fecha';
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const days = Math.floor((startOfToday.getTime() - new Date(date).setHours(0, 0, 0, 0)) / DAY_MS);
  if (days <= 0) return 'Hoy';
  if (days === 1) return 'Ayer';
  if (days < 7) return `Hace ${days} días`;
  return date.toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const formatFullDate = (iso: string): string => {
  if (!iso) return 'Sin fecha';
  const date = new Date(iso);
  return isNaN(date.getTime())
    ? 'Sin fecha'
    : date.toLocaleString('es-EC', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const SORT_OPTIONS: { value: TreeSort; label: string; icon: IconName }[] = [
  { value: 'recent', label: 'Más recientes', icon: 'schedule' },
  { value: 'oldest', label: 'Más antiguos', icon: 'history' },
  { value: 'code', label: 'Código (A-Z)', icon: 'tag' },
  { value: 'species', label: 'Especie (A-Z)', icon: 'sort-by-alpha' },
  { value: 'dap', label: 'Mayor diámetro (DAP)', icon: 'radio-button-checked' },
  { value: 'height', label: 'Mayor altura', icon: 'height' },
];

export const RISK_OPTIONS = ['Bajo', 'Medio', 'Alto'];

/** Atajos de la barra rápida: cada uno fija UN campo de los filtros. */
export const QUICK_FILTERS: { key: string; label: string; icon: IconName; patch: Partial<TreeFilters> }[] = [
  { key: 'local', label: 'Pendientes', icon: 'cloud-upload', patch: { source: 'local' } },
  { key: 'synced', label: 'Sincronizados', icon: 'cloud-done', patch: { source: 'synced' } },
  { key: 'verified', label: 'Verificados', icon: 'verified', patch: { registrationStatus: 'verificado' } },
  { key: 'review', label: 'En revisión', icon: 'rate-review', patch: { registrationStatus: 'en_revision' } },
  { key: 'risk', label: 'Riesgo alto', icon: 'warning', patch: { riesgo: 'Alto' } },
  { key: 'dead', label: 'Muertos', icon: 'block', patch: { alive: false } },
];

export const isQuickFilterActive = (filters: TreeFilters, patch: Partial<TreeFilters>): boolean =>
  (Object.keys(patch) as (keyof TreeFilters)[]).every((key) => filters[key] === patch[key]);

/** Filtros avanzados aplicados (sin contar la búsqueda), con su etiqueta para chips removibles. */
export const describeActiveFilters = (filters: TreeFilters): { key: keyof TreeFilters; label: string }[] => {
  const chips: { key: keyof TreeFilters; label: string }[] = [];
  if (filters.source) chips.push({ key: 'source', label: filters.source === 'local' ? 'Pendientes' : 'Sincronizados' });
  if (filters.registrationStatus) chips.push({ key: 'registrationStatus', label: STATUS_META[filters.registrationStatus].label });
  if (filters.alive !== undefined) chips.push({ key: 'alive', label: filters.alive ? 'Vivos' : 'Muertos' });
  if (filters.riesgo) chips.push({ key: 'riesgo', label: `Riesgo ${filters.riesgo.toLowerCase()}` });
  // Varios problemas físicos se combinan con O; varios riesgos con Y (misma semántica que la web).
  if (filters.problemasFisicos?.length) {
    chips.push({ key: 'problemasFisicos', label: filters.problemasFisicos.join(' o ') });
  }
  if (filters.riesgos?.length) {
    chips.push({
      key: 'riesgos',
      label: filters.riesgos.map((r) => (r.nivel ? `${r.tipo}: ${r.nivel.toLowerCase()}` : r.tipo)).join(' y '),
    });
  }
  if (filters.madurez) chips.push({ key: 'madurez', label: filters.madurez });
  if (filters.familia) chips.push({ key: 'familia', label: filters.familia });
  if (filters.sitio) chips.push({ key: 'sitio', label: filters.sitio });
  if (filters.parroquia) chips.push({ key: 'parroquia', label: filters.parroquia });
  if (filters.section) chips.push({ key: 'section', label: `Sección ${filters.section}` });
  return chips;
};
