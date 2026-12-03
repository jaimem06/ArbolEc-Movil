import { StyleSheet } from 'react-native';
import { borderRadius, colors, spacing, typography } from '@styles/theme';

export const styles = StyleSheet.create({
  container: {
    marginTop: spacing.sm,
    borderRadius: borderRadius.base,
    backgroundColor: colors.background.card,
    borderWidth: 1,
    borderColor: `${colors.primary.green}22`,
    padding: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: borderRadius.sm,
    backgroundColor: `${colors.primary.green}14`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  statusWrap: {
    minWidth: 58,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.xs,
  },
  label: {
    color: colors.text.primary,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semibold,
  },
  detail: {
    marginTop: 2,
    color: colors.text.secondary,
    fontSize: typography.fontSize.sm,
    lineHeight: 18,
  },
  percentage: {
    minWidth: 36,
    textAlign: 'right',
    color: colors.primary.green,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  track: {
    marginTop: spacing.sm,
    height: 6,
    borderRadius: borderRadius.sm,
    backgroundColor: `${colors.primary.green}1F`,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: borderRadius.sm,
    backgroundColor: colors.primary.green,
  },
});
