import { theme } from './theme';
import { Dimensions, PixelRatio } from 'react-native';

/**
 * Funciones utilitarias para trabajar con el tema global
 */

// Obtener color por ruta (ejemplo: 'primary.dark', 'text.secondary')
export const getColor = (path: string): string => {
  const keys = path.split('.');
  let value: any = theme.colors;
  
  for (const key of keys) {
    value = value?.[key];
    if (value === undefined) {
      console.warn(`Color path "${path}" not found in theme`);
      return '#000'; // fallback color
    }
  }
  
  return value;
};

// Obtener valor de espaciado
export const getSpacing = (size: keyof typeof theme.spacing): number => {
  return theme.spacing[size];
};

// Obtener tamaño de fuente
export const getFontSize = (size: keyof typeof theme.typography.fontSize): number => {
  return theme.typography.fontSize[size];
};

// Obtener border radius
export const getBorderRadius = (size: keyof typeof theme.borderRadius): number => {
  return theme.borderRadius[size];
};

// Crear sombra de texto consistente para mejor legibilidad
export const createTextShadow = (color = 'rgba(0,0,0,0.25)', offset = { width: 0, height: 1 }, radius = 2) => ({
  textShadowColor: color,
  textShadowOffset: offset,
  textShadowRadius: radius,
});

// Crear variaciones de color con opacidad
export const withOpacity = (color: string, opacity: number): string => {
  // Simple implementation for rgba colors
  if (color.startsWith('rgba(')) {
    const rgba = color.match(/rgba?\(([^)]+)\)/)?.[1];
    if (rgba) {
      const [r, g, b] = rgba.split(',').map(v => v.trim());
      return `rgba(${r}, ${g}, ${b}, ${opacity})`;
    }
  }
  
  // For hex colors, convert to rgba
  if (color.startsWith('#')) {
    const hex = color.substring(1);
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }
  
  return color; // fallback
};

// Combinaciones comunes de estilos
export const createButtonStyle = (variant: 'primary' | 'secondary' | 'success' | 'warning' | 'error' = 'primary') => {
  const baseStyle = {
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.borderRadius.base,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    ...theme.shadows.sm,
  };

  switch (variant) {
    case 'primary':
      return {
        ...baseStyle,
        backgroundColor: theme.colors.primary.dark,
      };
    case 'secondary':
      return {
        ...baseStyle,
        backgroundColor: theme.colors.primary.medium,
      };
    case 'success':
      return {
        ...baseStyle,
        backgroundColor: theme.colors.status.success,
      };
    case 'warning':
      return {
        ...baseStyle,
        backgroundColor: theme.colors.status.warning,
      };
    case 'error':
      return {
        ...baseStyle,
        backgroundColor: theme.colors.status.error,
      };
    default:
      return baseStyle;
  }
};

// Crear estilo de input container
export const createInputStyle = (variant: 'default' | 'error' = 'default') => {
  const baseStyle = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    backgroundColor: theme.colors.background.input,
    borderRadius: theme.borderRadius.base,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
    ...theme.shadows.sm,
  };

  if (variant === 'error') {
    return {
      ...baseStyle,
      borderWidth: 1,
      borderColor: theme.colors.status.error,
    };
  }

  return baseStyle;
};

// Crear estilo de tarjeta con elevación opcional
export const createCardStyle = (elevation: 'sm' | 'md' | 'lg' = 'md') => ({
  backgroundColor: theme.colors.primary.dark,
  borderRadius: theme.borderRadius.lg,
  padding: theme.spacing.lg,
  ...theme.shadows[elevation],
});

/**
 * Utilidades de escalado responsivo
 */
const { width, height } = Dimensions.get('window');
const guidelineBaseWidth = 375; // Ancho base (iPhone 11 Pro)
const guidelineBaseHeight = 812; // Alto base (iPhone 11 Pro)

export const scale = (size: number) => width / guidelineBaseWidth * size;
export const verticalScale = (size: number) => height / guidelineBaseHeight * size;
export const moderateScale = (size: number, factor = 0.5) =>
  size + (scale(size) - size) * factor;

export default {
  getColor,
  getSpacing,
  getFontSize,
  getBorderRadius,
  createTextShadow,
  withOpacity,
  createButtonStyle,
  createInputStyle,
  createCardStyle,
  scale,
  verticalScale,
  moderateScale,
};