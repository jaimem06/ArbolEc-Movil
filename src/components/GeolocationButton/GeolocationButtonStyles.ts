import { StyleSheet, Platform } from 'react-native';
import { colors, spacing, borderRadius } from '@styles/theme';

export const styles = StyleSheet.create({
  // Posición y tamaño: slot `geolocation` de la columna de FAB (mapFabLayout).
  fabContainer: {
    position: 'absolute',
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Tamaño: getMapFabSizeStyle (mapFabLayout).
  fabButton: {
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