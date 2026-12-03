import { Platform, StyleSheet } from 'react-native';
import { scale } from './scaling';

// Paleta de colores:
export const colors = {
  // Colores primarios
  primary: {
    dark: '#1E3B4F',      // Azul oscuro principal
    green: '#A0E67E',     // Verde principal
    medium: '#2C495F',    // Azul medio para elementos secundarios
    light: '#304D63',     // Azul claro para bordes y divisores
    white: '#FFFFFF',     // Blanco puro
  },

  pointsMap: {
    unverified: '#d63384',   // Magenta para puntos sincronizados no verificados
    verified: '#0dcaf0',     // Cyan para puntos sincronizados verificados
    localDraft: '#FFC107',   // Amber para borradores locales de días anteriores
    circleStroke: '#052c65', // Color del borde de los círculos en el mapa
  },

  // Marcadores del mapa por estado de registro (paleta alineada con la web). Fuente única de la
  // paleta de marcadores del mapa de inventario y su leyenda.
  treeMarkers: {
    verified: '#1e00ff',           // Azul: estadoRegistro = verificado
    unverified: '#DC143C',         // Carmesí: estadoRegistro = no_verificado
    toCorrect: '#f59e0b',          // Naranja: en_revision (por corregir)
    corrected: '#14b8a6',          // Teal: en_revision + corrección aplicada
    newRegistration: '#00C853',    // Verde: último registro nuevo (resaltado)
    registerDraft: '#9E9E9E',      // Gris: borrador incompleto con coordenadas
    stroke: '#052c65',             // Borde de los círculos
  },

  // Colores secundarios
  secondary: {
    darkOverlay: 'rgba(30, 59, 79, 0.85)',
    mediumOverlay: 'rgba(30, 59, 79, 0.7)',
    lightOverlay: 'rgba(255, 255, 255, 0.92)',
    mapGlass: 'rgba(21, 33, 43, 0.9)', // Controles sobre el mapa (barra, leyenda)
  },

  // Colores de texto
  text: {
    primary: '#E0E0E0',    // Texto claro para fondos oscuros
    secondary: '#B0B0B0',  // Texto claro secundario
    tertiary: '#A0A0A0',   // Texto claro terciario
    dark: '#222',          // Texto oscuro para fondos claros
    medium: '#888',        // Texto gris medio
    white: '#fff',         // Texto blanco puro
  },

  // Colores de estado
  status: {
    success: '#4CAF50',      // Verde Material Design
    successDark: '#388E3C',  // Verde oscuro
    warning: '#FF9800',      // Naranja Material Design
    warningDark: '#F57C00',  // Naranja oscuro
    error: '#F44336',        // Rojo Material Design
    errorLight: '#ffdddd',
    errorDark: '#D32F2F',    // Rojo oscuro
    extended: '#8E24AA',     // Morado para 4to estado de semáforo
    info: '#2196F3',         // Azul Material Design
    infoDark: '#1976D2',     // Azul oscuro
  },

  // Colores de fondo
  background: {
    transparent: 'transparent',
    primary: '#1E3B4F',
    dark: '#15212bff',
    input: 'rgba(255, 255, 255, 0.92)',
    card: '#263d51',  // Card background color
  },

  // Colores de borde
  border: {
    light: 'rgba(255, 255, 255, 0.1)',  // Light border for dark backgrounds
    medium: 'rgba(255, 255, 255, 0.2)',
  },

  // Colores de acento
  accent: {
    blue: '#3498DB',  // Accent blue for location icons
    orange: '#F39C12',  // Accent orange for warnings
  },

  // Medición de distancia en mapas. Paleta de alto contraste sobre satélite:
  // A (referencia) ámbar, B (captura) cian, línea blanca punteada. Los halos
  // dan la "sombra clara" de cada punto.
  measure: {
    reference: '#FFB020',                  // Punto A (referencia)
    referenceHalo: 'rgba(255, 176, 32, 0.30)',
    capture: '#22D3EE',                    // Punto B (captura / centro vivo)
    captureHalo: 'rgba(34, 211, 238, 0.30)',
    line: 'rgba(255, 255, 255, 0.85)',     // Línea de medición
  },
};

// Sistema tipográfico:
export const typography = {
  // Familias tipográficas:
  fontFamily: {
    primary: Platform.select({
      ios: 'System',
      android: 'Roboto',
      web: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }),
    elegant: Platform.select({
      ios: 'Georgia',
      android: 'serif',
      web: 'Georgia, "Times New Roman", Times, serif',
    }),
  },

  // Tamaños de fuente siguiendo una escala consistente (Responsiva)
  fontSize: {
    xs: scale(8),
    sm: scale(12),
    base: scale(14),
    lg: scale(16),
    xl: scale(18),
    '2xl': scale(20),
    '3xl': scale(22),
    '4xl': scale(24),
    '5xl': scale(28),
  },

  // Pesos de fuente
  fontWeight: {
    normal: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
  },

  // Alturas de línea para mejor legibilidad
  lineHeight: {
    tight: 1.2,
    normal: 1.4,
    relaxed: 1.6,
  }
};

// Sistema de espaciado para layouts consistentes (Responsivo)
export const spacing = {
  xs: scale(2),
  sm: scale(4),
  base: scale(8),
  md: scale(12),
  lg: scale(16),
  xl: scale(20),
  '2xl': scale(24),
  '3xl': scale(32),
  '4xl': scale(40),
  '5xl': scale(48),
};

// Valores de border radius (Responsivos)
export const borderRadius = {
  sm: scale(6),
  base: scale(8),
  md: scale(10),
  lg: scale(15),
  xl: scale(20),
  '2xl': scale(25),
  full: scale(50),
};

// Configuración de sombras para elevación
export const shadows = {
  sm: {
    ...Platform.select({
      android: { elevation: 2 },
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 2,
        shadowOffset: { width: 0, height: 1 },
      },
      web: {
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 2,
        shadowOffset: { width: 0, height: 1 },
      },
    }),
  },
  md: {
    ...Platform.select({
      android: { elevation: 4 },
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
      web: {
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  lg: {
    ...Platform.select({
      android: { elevation: 6 },
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      },
      web: {
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
};

// Objeto global de tema combinando todos los tokens de estilo
export const theme = {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
};

// Estilos globales de texto para tipografía consistente
export const globalTextStyles = StyleSheet.create({
  // Encabezados
  heading1: {
    fontSize: typography.fontSize['3xl'],
    fontWeight: typography.fontWeight.bold,
    color: colors.text.primary,
    lineHeight: typography.fontSize['3xl'] * typography.lineHeight.tight,
    fontFamily: typography.fontFamily.primary,
  },
  heading2: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
    color: colors.text.primary,
    lineHeight: typography.fontSize['2xl'] * typography.lineHeight.tight,
    fontFamily: typography.fontFamily.primary,
  },
  heading3: {
    fontSize: typography.fontSize.xl,
    fontWeight: typography.fontWeight.semibold,
    color: colors.text.primary,
    lineHeight: typography.fontSize.xl * typography.lineHeight.normal,
    fontFamily: typography.fontFamily.primary,
  },

  // Texto principal
  bodyLarge: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.normal,
    color: colors.text.primary,
    lineHeight: typography.fontSize.lg * typography.lineHeight.normal,
    fontFamily: typography.fontFamily.primary,
  },
  bodyMedium: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.normal,
    color: colors.text.primary,
    lineHeight: typography.fontSize.base * typography.lineHeight.normal,
    fontFamily: typography.fontFamily.primary,
  },
  bodySmall: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.normal,
    color: colors.text.secondary,
    lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
    fontFamily: typography.fontFamily.primary,
  },

  // Estilos especiales de texto
  caption: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.normal,
    color: colors.text.tertiary,
    lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
    fontFamily: typography.fontFamily.primary,
  },
  button: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  link: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    textDecorationLine: 'underline',
    fontFamily: typography.fontFamily.primary,
  },

  // Texto elegante para elementos especiales
  elegantTitle: {
    fontSize: typography.fontSize['3xl'],
    fontWeight: typography.fontWeight.bold,
    color: colors.text.primary,
    fontFamily: typography.fontFamily.elegant,
    lineHeight: typography.fontSize['3xl'] * typography.lineHeight.tight,
  },
  elegantSubtitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.normal,
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.elegant,
    fontStyle: 'italic',
    lineHeight: typography.fontSize.lg * typography.lineHeight.normal,
  },
});

// Estilos comunes de componentes
export const globalComponentStyles = StyleSheet.create({
  // Estilos de contenedor
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  contentContainer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },

  // Estilos de botón
  primaryButton: {
    backgroundColor: colors.primary.dark,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.base,
    alignItems: 'center',
    ...shadows.sm,
  },
  primaryButtonText: {
    ...globalTextStyles.button,
    color: colors.primary.green,
  },

  // Estilos de input
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background.input,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    ...shadows.sm,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.1)',
  },
  inputText: {
    flex: 1,
    ...globalTextStyles.bodyMedium,
    color: colors.text.dark,
    fontWeight: '500',
  },

  // Estilos de tarjeta
  card: {
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadows.md,
  },

  cardlight: {
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadows.md,
  },

  // Estilos de modal/overlay
  overlay: {
    flex: 1,
    backgroundColor: colors.secondary.mediumOverlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modal: {
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    maxWidth: '90%',
    ...shadows.lg,
  },

  // Estilos para formularios responsivos:
  formRow: {
    flexDirection: 'row',
    width: '100%',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  formCol: {
    flex: 1,
    minWidth: 0,
  },
  formColFull: {
    width: '100%',
    marginBottom: spacing.md,
  },
  formLabel: {
    marginBottom: spacing.sm,
  },
  formInput: {
    width: '100%',
  },
  formSelect: {
    width: '100%',
  },
});

export default theme;