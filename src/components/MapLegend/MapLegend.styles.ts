import { StyleSheet } from 'react-native';
import { colors, spacing, borderRadius, typography } from '@styles/theme';
import { scale } from '@styles/scaling';

export const createMapLegendStyles = (isTablet: boolean) =>
  StyleSheet.create({
    container: {
      position: 'absolute',
      bottom: spacing.md,
      right: spacing.md,
      alignItems: 'flex-end',
      maxWidth: scale(isTablet ? 220 : 190),
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.secondary.darkOverlay,
      borderRadius: borderRadius.base,
      borderWidth: 1,
      borderColor: colors.border.medium,
    },
    headerText: {
      color: colors.primary.white,
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
    },
    body: {
      marginTop: spacing.sm,
      width: '100%',
      paddingVertical: spacing.base,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.secondary.darkOverlay,
      borderRadius: borderRadius.base,
      borderWidth: 1,
      borderColor: colors.border.medium,
    },
    group: {
      marginBottom: spacing.base,
    },
    groupTitle: {
      color: colors.text.secondary,
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.semibold,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: scale(2),
    },
    dot: {
      width: scale(isTablet ? 13 : 11),
      height: scale(isTablet ? 13 : 11),
      borderRadius: borderRadius.full,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.65)',
    },
    label: {
      flexShrink: 1,
      color: colors.text.primary,
      fontSize: typography.fontSize.sm,
    },
  });
