import { StyleSheet, Platform, Dimensions } from 'react-native';
import { colors, typography, spacing, borderRadius } from '@styles/theme';

const { height } = Dimensions.get('window');

/** Trazos del panel: líneas finas del verde del tema sobre el azul oscuro, sin tarjetas. */
const HAIRLINE = 'rgba(160, 230, 126, 0.18)';
const HAIRLINE_SOFT = 'rgba(255, 255, 255, 0.08)';

export const treeDetailBottomSheetStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },

  backdrop: {
    flex: 1,
  },

  container: {
    backgroundColor: colors.background.dark,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    paddingHorizontal: spacing.lg,
    maxHeight: '85%',
    minHeight: height * 0.4,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
      },
      android: {
        elevation: 20,
      },
    }),
  },
  containerTablet: {
    paddingHorizontal: spacing['2xl'],
  },

  // Franja superior completa: toda ella arrastra (con 40 pt el panel "no se cerraba").
  dragHandle: {
    width: '100%',
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  dragIndicator: {
    width: 64,
    height: 5,
    backgroundColor: 'rgba(160, 230, 126, 0.4)',
    borderRadius: 3,
  },

  // Código del árbol como píldora centrada en la franja de arrastre; tocarla copia.
  codePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: HAIRLINE,
  },
  codePillText: {
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    letterSpacing: 0.8,
    fontFamily: typography.fontFamily.primary,
  },

  scrollContent: {
    paddingBottom: spacing.sm,
  },

  // ---- identidad ---------------------------------------------------------------------------
  identity: {
    alignItems: 'center',
    paddingBottom: spacing.lg,
  },
  commonName: {
    fontSize: typography.fontSize['3xl'],
    lineHeight: typography.fontSize['3xl'] * 1.25,
    fontWeight: typography.fontWeight.bold,
    color: colors.text.primary,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },
  commonNameTablet: {
    fontSize: typography.fontSize['4xl'],
    lineHeight: typography.fontSize['4xl'] * 1.25,
  },
  scientificName: {
    marginTop: 2,
    fontSize: typography.fontSize.base,
    fontStyle: 'italic',
    color: colors.primary.green,
    textAlign: 'center',
    fontFamily: typography.fontFamily.elegant,
  },
  identityMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    maxWidth: '100%',
  },
  healthDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  identityMeta: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.primary,
    flexShrink: 1,
  },
  identityMetaSeparator: {
    color: colors.text.tertiary,
    fontSize: typography.fontSize.sm,
  },

  // ---- métricas ----------------------------------------------------------------------------
  metricsRow: {
    flexDirection: 'row',
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: HAIRLINE,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.xs,
  },
  metricDivider: {
    borderLeftWidth: 1,
    borderLeftColor: HAIRLINE_SOFT,
  },
  metricValue: {
    fontSize: typography.fontSize.xl,
    fontWeight: typography.fontWeight.bold,
    color: colors.text.primary,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
    marginTop: 2,
  },
  metricValueEmpty: {
    fontSize: typography.fontSize.sm,
    color: colors.text.tertiary,
    fontWeight: typography.fontWeight.semibold,
  },
  metricLabel: {
    fontSize: typography.fontSize.xs + 2,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontWeight: typography.fontWeight.bold,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },
  metricCaption: {
    fontSize: typography.fontSize.xs + 2,
    color: colors.text.tertiary,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },

  // ---- avisos (línea lateral, sin recuadro) ----------------------------------------------------
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingLeft: spacing.md,
    paddingVertical: 2,
    borderLeftWidth: 2,
  },
  noticeBody: {
    flex: 1,
    gap: 2,
  },
  noticeTitle: {
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  noticeText: {
    flex: 1,
    color: colors.text.secondary,
    fontSize: typography.fontSize.sm,
    lineHeight: typography.fontSize.sm * 1.45,
    fontFamily: typography.fontFamily.primary,
  },

  // ---- datos 2 × 2 ---------------------------------------------------------------------------
  factsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  fact: {
    width: '50%',
    paddingRight: spacing.md,
    gap: 2,
  },
  factTablet: {
    width: '25%',
  },
  factLabel: {
    fontSize: typography.fontSize.xs + 2,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  factValue: {
    fontSize: typography.fontSize.base,
    color: colors.text.primary,
    fontWeight: typography.fontWeight.semibold,
    fontFamily: typography.fontFamily.primary,
  },

  // ---- salud ---------------------------------------------------------------------------------
  healthRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingBottom: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: HAIRLINE,
  },
  healthChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    borderWidth: 1,
  },
  healthChipText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    fontFamily: typography.fontFamily.primary,
  },
  healthOk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  healthOkText: {
    flex: 1,
    color: colors.text.secondary,
    fontSize: typography.fontSize.sm,
    fontFamily: typography.fontFamily.primary,
  },

  // ---- acciones: botones del mismo ancho ------------------------------------------------------
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.lg,
  },
  actionButton: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.45)',
  },
  actionButtonText: {
    color: colors.primary.green,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  actionButtonWarning: {
    borderColor: 'rgba(255, 152, 0, 0.6)',
  },
  actionButtonPrimary: {
    backgroundColor: colors.primary.green,
    borderColor: colors.primary.green,
  },
  actionButtonPrimaryText: {
    color: colors.primary.dark,
  },
  actionButtonDisabled: {
    opacity: 0.45,
  },

  deleteButton: {
    marginTop: spacing.sm,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(244, 67, 54, 0.55)',
  },
  deleteButtonText: {
    color: colors.status.error,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },

  // ---- estados -------------------------------------------------------------------------------
  stateContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing['2xl'],
  },
  stateText: {
    fontSize: typography.fontSize.base,
    color: colors.text.secondary,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },
});
