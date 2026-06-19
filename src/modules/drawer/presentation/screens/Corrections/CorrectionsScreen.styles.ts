import { StyleSheet } from 'react-native';
import { colors, spacing, borderRadius, typography } from '@styles/theme';

// minWidth del badge de conteo.
const COUNT_BADGE_MIN_WIDTH = 22;

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing['4xl'],
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  stateText: {
    color: colors.text.secondary,
    fontSize: typography.fontSize.base,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  stateTitle: {
    color: colors.text.primary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    textAlign: 'center',
    marginTop: spacing.md,
  },

  // Sección colapsable
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.primary.medium,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  sectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
  },
  sectionTitle: {
    color: colors.text.primary,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },
  countBadge: {
    backgroundColor: colors.status.warning,
    minWidth: COUNT_BADGE_MIN_WIDTH,
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    color: colors.text.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },

  // Card de árbol
  card: {
    backgroundColor: colors.primary.light,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardHeaderLeft: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  cardCode: {
    color: colors.text.primary,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },
  cardSubtitle: {
    color: colors.text.secondary,
    fontSize: typography.fontSize.sm,
    marginTop: spacing.xs,
  },
  cardSiteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  cardSiteText: {
    color: colors.text.tertiary,
    fontSize: typography.fontSize.sm,
    flex: 1,
  },
  reviewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.status.warning,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  reviewBadgeText: {
    color: colors.text.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
  },
  obsCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  obsCountText: {
    color: colors.text.tertiary,
    fontSize: typography.fontSize.sm,
  },

  // Observaciones expandidas
  obsContainer: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.primary.medium,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  obsItem: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  obsBullet: {
    color: colors.status.warning,
    fontSize: typography.fontSize.base,
    lineHeight: typography.fontSize.base * 1.3,
  },
  obsTextWrap: {
    flex: 1,
  },
  obsText: {
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
    lineHeight: typography.fontSize.sm * 1.4,
  },
  obsDate: {
    color: colors.text.tertiary,
    fontSize: typography.fontSize.xs,
    marginTop: 2,
  },
  obsEmpty: {
    color: colors.text.tertiary,
    fontSize: typography.fontSize.sm,
    fontStyle: 'italic',
  },

  correctButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary.green,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.base,
    marginTop: spacing.md,
  },
  correctButtonText: {
    color: colors.primary.dark,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },

  preparingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.secondary.darkOverlay,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  preparingText: {
    color: colors.text.primary,
    fontSize: typography.fontSize.base,
  },
});
