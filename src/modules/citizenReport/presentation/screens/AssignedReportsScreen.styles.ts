import { StyleSheet } from 'react-native';
import { borderRadius, colors, spacing, typography } from '@styles/theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },

  tabsBar: {
    backgroundColor: colors.primary.dark,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.light,
  },
  tabsContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary.medium,
    borderWidth: 1,
    borderColor: colors.border.light,
  },
  tabActive: {
    backgroundColor: colors.primary.green,
    borderColor: colors.primary.green,
  },
  tabText: {
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  tabTextActive: {
    color: colors.primary.dark,
    fontWeight: typography.fontWeight.bold,
  },
  tabCount: {
    minWidth: 20,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.status.warning,
    alignItems: 'center',
  },
  tabCountActive: {
    backgroundColor: colors.primary.dark,
  },
  tabCountText: {
    color: colors.text.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  tabCountTextActive: {
    color: colors.primary.green,
  },

  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing['4xl'],
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
  },
  listEmpty: {
    flexGrow: 1,
  },
  footerLoader: {
    paddingVertical: spacing.lg,
  },
  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background.card,
    borderWidth: 1,
    borderColor: colors.status.warning,
  },
  inlineErrorText: {
    flex: 1,
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
  },

  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  stateTitle: {
    color: colors.text.primary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  stateText: {
    color: colors.text.secondary,
    fontSize: typography.fontSize.base,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
});
