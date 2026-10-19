import { StyleSheet } from 'react-native';
import { colors, spacing, borderRadius, typography, shadows } from '@styles/theme';
import { scale } from '@styles/scaling';

const MAP_GLASS = colors.secondary.mapGlass;

export const createMapLegendStyles = (isTablet: boolean) =>
  StyleSheet.create({
    container: {
      position: 'absolute',
      bottom: spacing.md,
      right: spacing.md,
      alignItems: 'flex-end',
      maxWidth: scale(isTablet ? 220 : 190),
    },
    // Píldora del mismo alto que la zona táctil recomendada (44): antes medía ~30 px y quedaba
    // pegada a la barra de navegación.
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: isTablet ? 48 : 42,
      paddingHorizontal: spacing.md + spacing.xs,
      backgroundColor: MAP_GLASS,
      borderRadius: borderRadius.full,
      borderWidth: 1,
      borderColor: colors.border.medium,
      ...shadows.md,
    },
    headerActive: {
      backgroundColor: colors.primary.green,
      borderColor: colors.primary.green,
    },
    headerText: {
      color: colors.primary.white,
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 0.2,
    },
    headerTextActive: {
      color: colors.primary.dark,
    },
    body: {
      marginBottom: spacing.sm,
      width: '100%',
      paddingTop: spacing.md,
      paddingBottom: spacing.xs,
      paddingHorizontal: spacing.md,
      backgroundColor: MAP_GLASS,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border.medium,
      ...shadows.md,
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
