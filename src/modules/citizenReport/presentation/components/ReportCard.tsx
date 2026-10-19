import React, { memo } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { borderRadius, colors, spacing, typography } from '@styles/theme';
import { scale } from '@styles/utils';
import type { CitizenReportSummary } from '../../data/citizenReportService';
import { ESTADO_LABELS, PRIORIDAD_LABELS, type ReportEstado, type ReportPrioridad } from '../../domain/reportRules';
import { ESTADO_COLORS, formatReportDate, PRIORIDAD_COLORS } from './reportUi';

export const EstadoBadge = ({ estado }: { estado: ReportEstado }) => (
  <View style={[badgeStyles.badge, { backgroundColor: ESTADO_COLORS[estado] }]}>
    <Text style={badgeStyles.badgeText}>{ESTADO_LABELS[estado]}</Text>
  </View>
);

export const PrioridadBadge = ({ prioridad }: { prioridad: ReportPrioridad }) => (
  <View style={[badgeStyles.badge, badgeStyles.outline, { borderColor: PRIORIDAD_COLORS[prioridad] }]}>
    <MaterialIcons name="flag" size={scale(11)} color={PRIORIDAD_COLORS[prioridad]} />
    <Text style={[badgeStyles.badgeText, { color: PRIORIDAD_COLORS[prioridad] }]}>{PRIORIDAD_LABELS[prioridad]}</Text>
  </View>
);

interface ReportCardProps {
  report: CitizenReportSummary;
  onPress: (report: CitizenReportSummary) => void;
  /** Muestra a quién está asignado (pestañas del tenant). */
  showAssignee?: boolean;
  /** Nombre del tenant cuando el reporte es de otro cantón distinto al activo. */
  tenantLabel?: string | null;
}

const MAX_PROBLEMS_SHOWN = 2;

const ReportCard = memo(function ReportCard({ report, onPress, showAssignee, tenantLabel }: ReportCardProps) {
  const problemNames = report.problemas.map((problema) => problema.descripcion).filter(Boolean) as string[];
  const extraProblems = problemNames.length - MAX_PROBLEMS_SHOWN;
  const summary =
    problemNames.length > 0
      ? `${problemNames.slice(0, MAX_PROBLEMS_SHOWN).join(' · ')}${extraProblems > 0 ? ` · +${extraProblems}` : ''}`
      : report.descripcion || 'Sin descripción';

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => onPress(report)}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`Reporte ${report.id}, ${ESTADO_LABELS[report.estado]}`}
    >
      {report.thumbnail ? (
        <Image source={{ uri: report.thumbnail }} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, styles.thumbPlaceholder]}>
          <MaterialCommunityIcons name="tree" size={scale(26)} color={colors.text.tertiary} />
        </View>
      )}
      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text style={styles.code} numberOfLines={1}>
            {report.arbol.codigo || 'Árbol sin código'}
          </Text>
          <Text style={styles.reportId}>N.º {report.id}</Text>
        </View>
        <Text style={styles.summary} numberOfLines={2}>
          {summary}
        </Text>
        <View style={styles.badgeRow}>
          <EstadoBadge estado={report.estado} />
          {report.prioridad && <PrioridadBadge prioridad={report.prioridad} />}
          {!!tenantLabel && (
            <View style={[badgeStyles.badge, badgeStyles.outline, { borderColor: colors.border.medium }]}>
              <MaterialIcons name="location-city" size={scale(11)} color={colors.text.secondary} />
              <Text style={[badgeStyles.badgeText, { color: colors.text.secondary }]} numberOfLines={1}>
                {tenantLabel}
              </Text>
            </View>
          )}
        </View>
        <View style={styles.metaRow}>
          <MaterialIcons name="schedule" size={scale(12)} color={colors.text.tertiary} />
          <Text style={styles.metaText}>{formatReportDate(report.createdAt)}</Text>
          {showAssignee && (
            <>
              <MaterialIcons name="person-outline" size={scale(12)} color={colors.text.tertiary} />
              <Text style={styles.metaText} numberOfLines={1}>
                {report.asignado?.nombre || 'Sin asignar'}
              </Text>
            </>
          )}
          <MaterialIcons name="photo-library" size={scale(12)} color={colors.text.tertiary} />
          <Text style={styles.metaText}>{report.fotoCount}</Text>
        </View>
      </View>
      <MaterialIcons name="chevron-right" size={scale(22)} color={colors.text.tertiary} />
    </TouchableOpacity>
  );
});

export default ReportCard;

const badgeStyles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(3),
    paddingHorizontal: spacing.base,
    paddingVertical: scale(2),
    borderRadius: borderRadius.sm,
    maxWidth: '100%',
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
  },
  badgeText: {
    color: colors.text.white,
    fontSize: scale(10),
    fontWeight: typography.fontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});

const THUMB_SIZE = scale(64);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.background.card,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border.light,
    padding: spacing.md,
    marginBottom: spacing.base,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: borderRadius.base,
    backgroundColor: colors.primary.medium,
  },
  thumbPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  body: {
    flex: 1,
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  code: {
    flex: 1,
    color: colors.text.white,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },
  reportId: {
    color: colors.text.tertiary,
    fontSize: typography.fontSize.sm,
  },
  summary: {
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
    lineHeight: typography.fontSize.sm * 1.35,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  metaText: {
    color: colors.text.tertiary,
    fontSize: scale(11),
    marginRight: spacing.base,
    maxWidth: '45%',
  },
});
