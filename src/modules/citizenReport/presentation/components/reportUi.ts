import type { ReportEstado, ReportPrioridad } from '../../data/citizenReportService';

export const PRIORITY_COLORS: Record<ReportPrioridad, string> = {
  urgente: '#DC2626',
  alta: '#EA580C',
  media: '#D97706',
  baja: '#16A34A',
};

export const PRIORITY_LABELS: Record<ReportPrioridad, string> = {
  urgente: 'Urgente',
  alta: 'Alta',
  media: 'Media',
  baja: 'Baja',
};

export const ESTADO_LABELS: Record<ReportEstado, string> = {
  pendiente: 'Pendiente',
  asignado: 'Asignado',
  en_atencion: 'En atención',
  resuelto: 'Resuelto',
  descartado: 'Descartado',
};

export const formatReportDate = (iso: string | null): string => {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' });
};
