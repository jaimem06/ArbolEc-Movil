import { Platform, StyleSheet } from 'react-native';

// Color palette based on the most frequently used colors in the app
export const colors = {
  // Primary Colors
  primary: {
    dark: '#1E3B4F',      // Main dark blue - most used background color
    green: '#A0E67E',     // Main green - most used accent color
    medium: '#304D63',    // Medium blue for secondary elements
    light: '#2C495F',     // Light blue for borders and dividers
  },
  
  // Secondary Colors
  secondary: {
    darkOverlay: 'rgba(30, 59, 79, 0.85)',
    mediumOverlay: 'rgba(30, 59, 79, 0.7)',
    lightOverlay: 'rgba(255, 255, 255, 0.92)',
  },
  
  // Text Colors
  text: {
    primary: '#E0E0E0',    // Light text for dark backgrounds
    secondary: '#B0B0B0',  // Secondary light text
    tertiary: '#A0A0A0',   // Tertiary light text
    dark: '#222',          // Dark text for light backgrounds
    medium: '#888',        // Medium gray text
    white: '#fff',         // Pure white text
  },
  
  // Status Colors
  status: {
    success: '#5cb85c',
    successDark: '#25a52e',
    warning: '#f0ad4e',
    error: '#b00020',
    errorLight: '#ffdddd',
    info: '#007BFF',
  },
  
  // Background Colors
  background: {
    transparent: 'transparent',
    primary: '#1E3B4F',
    input: 'rgba(255, 255, 255, 0.92)',
  }
};

// Typography system with elegant font hierarchy
export const typography = {
  // Font families - using system fonts for better performance and elegance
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
  
  // Font sizes following a consistent scale
  fontSize: {
    xs: 10,
    sm: 12,
    base: 14,
    lg: 16,
    xl: 18,
    '2xl': 20,
    '3xl': 22,
    '4xl': 24,
    '5xl': 28,
  },
  
  // Font weights
  fontWeight: {
    normal: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
  },
  
  // Line heights for better readability
  lineHeight: {
    tight: 1.2,
    normal: 1.4,
    relaxed: 1.6,
  }
};

// Spacing system for consistent layouts
export const spacing = {
  xs: 2,
  sm: 4,
  base: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
  '5xl': 48,
};

// Border radius values
export const borderRadius = {
  sm: 6,
  base: 8,
  md: 10,
  lg: 15,
  xl: 20,
  '2xl': 25,
  full: 50,
};

// Shadow configurations for elevation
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

// Global theme object combining all style tokens
export const theme = {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
};

// Global text styles for consistent typography
export const globalTextStyles = StyleSheet.create({
  // Headings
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
  
  // Body text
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
  
  // Special text styles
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
  
  // Elegant text for special elements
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

// Common component styles
export const globalComponentStyles = StyleSheet.create({
  // Container styles
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  contentContainer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  
  // Button styles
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
  
  // Input styles
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background.input,
    borderRadius: borderRadius.base,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  inputText: {
    flex: 1,
    ...globalTextStyles.bodyMedium,
    color: colors.text.dark,
  },
  
  // Card styles
  card: {
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadows.md,
  },
  
  // Modal/overlay styles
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
});

// Export default theme for easy importing
export default theme;