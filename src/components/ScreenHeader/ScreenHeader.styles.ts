import { StyleSheet } from 'react-native';
import { colors, spacing, borderRadius, typography } from '@styles/theme';

export type TitleSize = 'sm' | 'md' | 'lg';

export const getTitleFontSize = (size: TitleSize, isTablet: boolean): number => {
  const sizes = {
    sm: isTablet ? typography.fontSize.xs: typography.fontSize.lg,
    md: isTablet ? typography.fontSize.xl : typography.fontSize.lg,
    lg: isTablet ? typography.fontSize['2xl'] : typography.fontSize.xl,
  };
  return sizes[size];
};

export const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: colors.primary.dark,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.primary.dark,
  },
  menuButton: {
    padding: spacing.sm,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.primary.medium,
  },
  titleContainer: {
    flex: 1,
    alignItems: 'center',
    padding: spacing.md,
  },
  titleWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  titleIcon: {
    marginRight: spacing.xs,
  },
  rightAction: {
    minWidth: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rightButton: {
    padding: spacing.xs,
  },
});
