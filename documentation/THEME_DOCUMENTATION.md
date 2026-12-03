# Global Theme System Documentation

## Overview

This project now uses a comprehensive global theme system that provides consistent colors, typography, spacing, and component styles throughout the application.

## Key Features

### 🎨 **Centralized Color Palette**
- **Primary Colors**: Main brand colors (#1E3B4F dark blue, #A0E67E green)
- **Text Colors**: Hierarchy of grays for different text importance levels
- **Status Colors**: Success, warning, error, and info colors
- **Background Colors**: Consistent background and overlay colors

### ✨ **Elegant Typography System**
- **Primary Font**: System fonts (Roboto on Android, System on iOS)
- **Elegant Font**: Georgia/serif for titles and special text
- **Font Scale**: Consistent scale from xs (10px) to 5xl (28px)
- **Pre-defined Styles**: Headings, body text, captions, and specialized text styles

### 📏 **Consistent Spacing & Layout**
- **Spacing Scale**: From xs (2px) to 5xl (48px)
- **Border Radius**: Consistent rounded corner values
- **Shadows**: Platform-specific elevation and shadow styles

## Usage

### Basic Import
```typescript
import { colors, typography, spacing, borderRadius, shadows } from '@styles/theme';
```

### Using Colors
```typescript
// Direct color usage
backgroundColor: colors.primary.dark,
color: colors.text.primary,

// Status colors
backgroundColor: colors.status.success,
color: colors.status.error,
```

### Using Typography
```typescript
import { globalTextStyles } from '@styles/theme';

// Pre-defined text styles
<Text style={globalTextStyles.elegantTitle}>Beautiful Title</Text>
<Text style={globalTextStyles.heading1}>Main Heading</Text>
<Text style={globalTextStyles.bodyMedium}>Regular text content</Text>
<Text style={globalTextStyles.caption}>Small caption text</Text>

// Custom text with theme values
<Text style={{
  fontSize: typography.fontSize.lg,
  fontWeight: typography.fontWeight.bold,
  color: colors.text.primary,
  fontFamily: typography.fontFamily.primary,
}}>Custom styled text</Text>
```

### Using Global Component Styles
```typescript
import { globalComponentStyles } from '@styles/theme';

// Pre-built component styles
<View style={globalComponentStyles.container}>
  <View style={globalComponentStyles.contentContainer}>
    <TouchableOpacity style={globalComponentStyles.primaryButton}>
      <Text style={globalComponentStyles.primaryButtonText}>Button</Text>
    </TouchableOpacity>
    
    <View style={globalComponentStyles.card}>
      <Text>Card content</Text>
    </View>
  </View>
</View>
```

### Using Spacing and Layout
```typescript
// Consistent spacing
marginTop: spacing.lg,
paddingHorizontal: spacing.xl,
marginBottom: spacing.sm,

// Border radius
borderRadius: borderRadius.base,
borderTopLeftRadius: borderRadius.xl,

// Shadows
...shadows.md,
```

### Utility Functions
```typescript
import { createButtonStyle, createInputStyle, createCardStyle } from '@styles/utils';

// Create styled buttons
const primaryBtn = createButtonStyle('primary');
const warningBtn = createButtonStyle('warning');

// Create styled inputs
const inputStyle = createInputStyle('default');
const errorInputStyle = createInputStyle('error');

// Create styled cards
const cardStyle = createCardStyle('lg'); // with large shadow
```

## Color Palette Reference

### Primary Colors
- `colors.primary.dark` - #1E3B4F (Main dark blue)
- `colors.primary.green` - #A0E67E (Main green accent)
- `colors.primary.medium` - #304D63 (Medium blue)
- `colors.primary.light` - #2C495F (Light blue)

### Text Colors
- `colors.text.primary` - #E0E0E0 (Light text for dark backgrounds)
- `colors.text.secondary` - #B0B0B0 (Secondary light text)
- `colors.text.tertiary` - #A0A0A0 (Tertiary light text)
- `colors.text.dark` - #222 (Dark text for light backgrounds)
- `colors.text.medium` - #888 (Medium gray text)
- `colors.text.white` - #fff (Pure white text)

### Status Colors
- `colors.status.success` - #5cb85c
- `colors.status.successDark` - #25a52e
- `colors.status.warning` - #f0ad4e
- `colors.status.error` - #b00020
- `colors.status.errorLight` - #ffdddd
- `colors.status.info` - #007BFF

## Typography Scale

### Font Sizes
- `xs`: 10px - For badges and very small text
- `sm`: 12px - For captions and small labels
- `base`: 14px - Default body text size
- `lg`: 16px - Large body text
- `xl`: 18px - Small headings
- `2xl`: 20px - Medium headings
- `3xl`: 22px - Large headings
- `4xl`: 24px - Very large headings
- `5xl`: 28px - Display text

### Pre-defined Text Styles
- `globalTextStyles.elegantTitle` - Elegant serif title
- `globalTextStyles.elegantSubtitle` - Elegant serif subtitle (italic)
- `globalTextStyles.heading1` - Main heading
- `globalTextStyles.heading2` - Secondary heading
- `globalTextStyles.heading3` - Tertiary heading
- `globalTextStyles.bodyLarge` - Large body text
- `globalTextStyles.bodyMedium` - Regular body text
- `globalTextStyles.bodySmall` - Small body text
- `globalTextStyles.caption` - Caption text
- `globalTextStyles.button` - Button text
- `globalTextStyles.link` - Link text

## Best Practices

1. **Always use theme colors** instead of hardcoded hex values
2. **Use consistent spacing** from the spacing scale
3. **Apply typography styles** from the global text styles when possible
4. **Use component styles** for common UI patterns
5. **Maintain hierarchy** with proper heading and text styles
6. **Test on multiple platforms** to ensure fonts render correctly

## Migration from Old Styles

When updating existing components:

1. Replace hardcoded colors with theme colors
2. Replace hardcoded font sizes with typography scale
3. Replace hardcoded spacing with spacing scale
4. Use pre-defined text and component styles when possible
5. Maintain existing functionality while improving consistency

## Files

- `src/styles/theme.ts`: `colors`, `typography`, `spacing`, `borderRadius`, `shadows`, `theme`,
  `globalTextStyles`, `globalComponentStyles`.
- `src/styles/utils.ts`: `getColor`, `getSpacing`, `getFontSize`, `getBorderRadius`,
  `createTextShadow`, `withOpacity`, `createButtonStyle`, `createInputStyle`, `createCardStyle`.
- `src/styles/scaling.ts`: responsive scaling helpers for phone/tablet layouts.

Screen-specific styles live next to each screen in `*.styles.ts` files (e.g.
`MyRecordsScreen.styles.ts`). The `StyleShowcase.tsx` example component mentioned in earlier
versions of this document no longer exists.

This theme system ensures visual consistency, improves maintainability, and provides a solid foundation for scaling the application's design system.