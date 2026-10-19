import { StyleSheet } from 'react-native';
import { borderRadius, colors, spacing, typography } from '@styles/theme';
import { scale } from '@styles/utils';

const PHOTO_SIZE = scale(150);

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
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
  retryButton: {
    marginTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary.green,
  },
  retryButtonText: {
    color: colors.primary.dark,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },

  photoStrip: {
    gap: spacing.md,
  },
  photo: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primary.medium,
  },
  noPhotos: {
    height: scale(90),
    borderRadius: borderRadius.md,
    backgroundColor: colors.background.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },

  card: {
    backgroundColor: colors.background.card,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border.light,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: {
    color: colors.text.white,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },
  cardLabel: {
    color: colors.text.tertiary,
    fontSize: scale(10),
    fontWeight: typography.fontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  spacedLabel: {
    marginTop: spacing.sm,
  },
  treeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  treeCode: {
    color: colors.text.white,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    marginTop: 2,
  },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.base,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.primary.green,
  },
  linkButtonText: {
    color: colors.primary.green,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  mutedText: {
    color: colors.text.tertiary,
    fontSize: typography.fontSize.sm,
  },
  bodyText: {
    color: colors.text.primary,
    fontSize: typography.fontSize.base,
    lineHeight: typography.fontSize.base * 1.4,
  },
  problemGroup: {
    gap: spacing.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary.medium,
    borderWidth: 1,
    borderColor: colors.border.medium,
  },
  chipText: {
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
  },
  contactText: {
    color: colors.primary.green,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semibold,
    textDecorationLine: 'underline',
  },

  timelineItem: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  timelineIcon: {
    width: scale(28),
    height: scale(28),
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineTitle: {
    color: colors.text.white,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semibold,
  },

  actionsBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.primary.dark,
    borderTopWidth: 1,
    borderTopColor: colors.border.medium,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary.medium,
    borderWidth: 1,
    borderColor: colors.border.medium,
  },
  actionButtonPrimary: {
    backgroundColor: colors.primary.green,
    borderColor: colors.primary.green,
  },
  actionButtonDestructive: {
    backgroundColor: 'transparent',
    borderColor: colors.status.error,
  },
  actionButtonText: {
    color: colors.text.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  actionButtonTextPrimary: {
    color: colors.primary.dark,
  },
  actionButtonTextDestructive: {
    color: colors.status.error,
  },
  disabled: {
    opacity: 0.5,
  },
});
