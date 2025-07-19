import { theme } from './theme';

/**
 * Utility functions for working with the global theme
 */

// Get color value by path (e.g., 'primary.dark', 'text.secondary')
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

// Get spacing value
export const getSpacing = (size: keyof typeof theme.spacing): number => {
  return theme.spacing[size];
};

// Get font size
export const getFontSize = (size: keyof typeof theme.typography.fontSize): number => {
  return theme.typography.fontSize[size];
};

// Get border radius
export const getBorderRadius = (size: keyof typeof theme.borderRadius): number => {
  return theme.borderRadius[size];
};

// Create consistent text shadows for better readability
export const createTextShadow = (color = 'rgba(0,0,0,0.25)', offset = { width: 0, height: 1 }, radius = 2) => ({
  textShadowColor: color,
  textShadowOffset: offset,
  textShadowRadius: radius,
});

// Create opacity variations of colors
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

// Common style combinations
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

// Create input container style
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

// Create card style with optional elevation
export const createCardStyle = (elevation: 'sm' | 'md' | 'lg' = 'md') => ({
  backgroundColor: theme.colors.primary.dark,
  borderRadius: theme.borderRadius.lg,
  padding: theme.spacing.lg,
  ...theme.shadows[elevation],
});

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
};