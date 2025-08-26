import { StyleSheet, Platform, Dimensions } from 'react-native';
import { colors, typography, spacing, borderRadius } from '@styles/theme';

const { width } = Dimensions.get('window');

export const styles = StyleSheet.create({
  // Contenedor principal del FAB
  fabContainer: {
    position: 'absolute',
    bottom: spacing.xl + (Platform.OS === 'ios' ? 34 : 0), // Safe area para iOS
    right: spacing.lg,
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabContainerTablet: {
    bottom: spacing['2xl'],
    right: spacing.xl,
  },
  fabContainerLandscape: {
    bottom: spacing.lg,
    right: spacing.xl,
  },

  // Botón flotante principal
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

  // Overlay del modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },

  // Contenido del modal
  modalContent: {
    position: 'absolute',
    bottom: 80 + (Platform.OS === 'ios' ? 34 : 0),
    right: spacing.lg,
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.sm,
    minWidth: 140,
    maxWidth: width * 0.6,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.15)',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4,
        shadowRadius: 16,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  modalContentTablet: {
    bottom: 90,
    right: spacing.xl,
    minWidth: 160, // Reducido de 180 a 160
    maxWidth: width * 0.35, // Reducido de sin límite a 35% del ancho
    paddingVertical: spacing.md,
  },
  modalContentLandscape: {
    bottom: 60,
    maxWidth: width * 0.3, // Reducido de 40% a 30%
  },

  // Header del modal
  modalHeader: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(160, 230, 126, 0.2)',
    marginBottom: spacing.xs,
  },
  modalTitle: {
    color: colors.primary.green,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },
  modalTitleTablet: {
    fontSize: typography.fontSize.sm, // Reducido de base a sm
  },

  // Opciones del menú
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginHorizontal: spacing.xs,
    borderRadius: borderRadius.sm,
    minHeight: 44, // Mejor área táctil
    backgroundColor: 'transparent',
  },
  optionTablet: {
    paddingVertical: spacing.sm, // Reducido de md a sm
    paddingHorizontal: spacing.md, // Reducido de lg a md
    minHeight: 48, // Reducido de 52 a 48
  },
  lastOption: {
    marginBottom: 0,
  },
  selectedOption: {
    backgroundColor: colors.primary.green,
    borderWidth: 1,
    borderColor: 'rgba(42, 42, 42, 0.1)',
  },

  // Contenido de cada opción
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  optionIcon: {
    marginRight: spacing.sm,
  },

  // Texto de las opciones
  optionText: {
    color: colors.primary.green,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    fontFamily: typography.fontFamily.primary,
    flex: 1,
  },
  optionTextTablet: {
    fontSize: typography.fontSize.sm, // Reducido de base a sm
  },
  selectedOptionText: {
    color: colors.primary.dark,
    fontWeight: typography.fontWeight.bold,
  },

  // Estilos adicionales para mejorar la experiencia
  container: {
    position: 'absolute',
    top: spacing.lg + (Platform.OS === 'ios' ? 44 : 0), // StatusBar height
    left: spacing.lg,
    zIndex: 20,
  },
  button: {
    backgroundColor: colors.primary.dark,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.base,
    borderRadius: borderRadius.base,
    minWidth: 70,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  buttonText: {
    color: colors.primary.green,
    fontWeight: typography.fontWeight.bold,
    fontSize: typography.fontSize.sm,
    fontFamily: typography.fontFamily.primary,
  },
});

// Estilos responsivos adicionales para diferentes tamaños de pantalla
export const responsiveStyles = StyleSheet.create({
  // Para pantallas pequeñas (< 375px)
  smallScreenFabButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  smallScreenModalContent: {
    minWidth: 120,
    right: spacing.sm,
  },
  smallScreenOption: {
    minHeight: 40,
    paddingVertical: spacing.xs,
  },
  smallScreenOptionText: {
    fontSize: typography.fontSize.xs,
  },
  
  // Para pantallas extra grandes (> 1024px)
  largeScreenFabButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  largeScreenModalContent: {
    minWidth: 180, // Reducido de 200 a 180
    maxWidth: width * 0.4, // Añadido límite máximo
    paddingVertical: spacing.md, // Reducido de lg a md
  },
  largeScreenOption: {
    minHeight: 56, // Reducido de 60 a 56
    paddingVertical: spacing.md, // Reducido de lg a md
  },
  largeScreenOptionText: {
    fontSize: typography.fontSize.base, // Reducido de lg a base
  },
});