import { StyleSheet } from 'react-native';
import { colors, spacing, borderRadius, globalTextStyles, typography } from '@styles/theme';
import { scale } from '@styles/scaling';

/** Lado mínimo de la pantalla a partir del cual se usa el tamaño de tablet. */
export const MAP_UNAVAILABLE_TABLET_MIN_SIDE = 600;

export const createMapUnavailableNoticeStyles = (isTablet: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
      backgroundColor: colors.background.dark,
    },
    card: {
      alignItems: 'center',
      gap: spacing.base,
      maxWidth: scale(isTablet ? 360 : 280),
      paddingVertical: spacing.lg,
      paddingHorizontal: spacing.xl,
      backgroundColor: colors.background.card,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border.medium,
    },
    title: {
      ...(isTablet ? globalTextStyles.bodyLarge : globalTextStyles.bodyMedium),
      color: colors.text.white,
      fontWeight: typography.fontWeight.bold,
      textAlign: 'center',
    },
    message: {
      ...(isTablet ? globalTextStyles.bodyMedium : globalTextStyles.bodySmall),
      textAlign: 'center',
    },
  });
