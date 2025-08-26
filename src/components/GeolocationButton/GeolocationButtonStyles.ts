import { StyleSheet, Platform } from 'react-native';
import { colors, spacing, borderRadius } from '@styles/theme';

export const styles = StyleSheet.create({
  fabContainer: {
    position: 'absolute',
    bottom: spacing['5xl'] + spacing['3xl'] + (Platform.OS === 'ios' ? 34 : 0),
    right: spacing.lg,
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabContainerTablet: {
    bottom: spacing.xl + spacing['4xl'] + (Platform.OS === 'ios' ? 34 : 0),
    right: spacing.xl,
  },
  fabContainerLandscape: {
    bottom: spacing.lg,
    right: spacing.xl,
  },

  fabButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary.dark,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.2)',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  fabButtonTablet: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
});

// Estilos responsivos para diferentes tamaños de pantalla
export const responsiveStyles = StyleSheet.create({
  // Para pantallas pequeñas (< 375px)
  smallScreenFabButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },

  // Para pantallas extra grandes (> 1024px)
  largeScreenFabButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },

  // Contenedor para pantallas grandes
  largeScreenFabContainer: {
    top: spacing.xl + spacing.xl + spacing.lg,
  },

  // Contenedor adicional para pantallas muy pequeñas
  extraSmallScreenFabContainer: {
    top: spacing.xl + spacing.xl,
    right: spacing.sm,
  },
});