import { colors } from '@styles/theme';
import type { ReportEstado, ReportPrioridad } from '../../domain/reportRules';

/**
 * Paleta clara del formulario público (la misma familia slate de `QRInfoScreen`, de donde llega el
 * ciudadano). Las pantallas con sesión usan la paleta oscura de `theme.ts`.
 */
export const lightUi = {
  background: '#FFFFFF',
  surface: '#F8FAFC',
  surfaceMuted: '#F1F5F9',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  text: '#0F172A',
  textStrong: '#1E293B',
  textMuted: '#475569',
  textSubtle: '#64748B',
  textHint: '#94A3B8',
  accent: '#1E293B',
  accentLeaf: '#16A34A',
  errorText: '#B91C1C',
  errorSurface: '#FEF2F2',
  errorBorder: '#FECACA',
  warningText: '#92400E',
  warningSurface: '#FFFBEB',
  warningBorder: '#FDE68A',
  okText: '#166534',
  okSurface: '#F0FDF4',
  okBorder: '#BBF7D0',
};

export const ESTADO_COLORS: Record<ReportEstado, string> = {
  pendiente: colors.status.warning,
  asignado: colors.status.info,
  en_atencion: colors.status.extended,
  resuelto: colors.status.success,
  descartado: colors.text.medium,
};

export const PRIORIDAD_COLORS: Record<ReportPrioridad, string> = {
  urgente: '#DC2626',
  alta: '#EA580C',
  media: '#D97706',
  baja: '#16A34A',
};

export const formatReportDate = (iso: string | null | undefined, withTime = false): string => {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
};
