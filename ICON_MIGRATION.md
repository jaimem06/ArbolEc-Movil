# Icon Migration Documentation

This document describes the migration from local PNG icons to @expo/vector-icons.

## Changes Made

### 1. Navigation Icons (AppNavigator.tsx)
- **Before**: Local PNG files with Image components
- **After**: MaterialIcons with consistent sizing and theming

```typescript
// Before
icon: require('../assets/map_icon.png')

// After  
iconName: 'map'
<MaterialIcons name={config.iconName} size={iconSize} color={focused ? '#A0E67E' : 'gray'} />
```

### 2. Login Form Icons (LoginScreen.tsx)
- **Before**: PNG icons for user and password fields
- **After**: MaterialIcons with consistent styling

```typescript
// Before
<Image source={userIcon} style={{ width: 16, height: 16, marginRight: 6 }} />

// After
<MaterialIcons name="person" size={16} color="#666" style={{ marginRight: 6 }} />
```

### 3. Tree Detail Icons (TreeDetailBottomSheet.tsx)
- **Before**: PNG icons for close button and QR code
- **After**: MaterialIcons with proper sizing

```typescript
// Before  
<Image source={require('../../assets/close_icon.png')} style={styles.closeIcon} />

// After
<MaterialIcons name="close" size={24} color="#666" />
```

## Icon Mappings

| Old PNG File | New MaterialIcon | Size | Usage |
|--------------|------------------|------|-------|
| `map_icon.png` | `map` | 26px | Tab navigation |
| `qr_code_icon.png` | `qr-code` | 26px/24px | Tab navigation, Tree detail |
| `login_account_icon.png` | `person` | 26px/16px | Tab navigation, Login form |
| `lock_icon.png` | `lock` | 16px | Login form |
| `close_icon.png` | `close` | 24px | Tree detail sheet |

## Benefits

1. **Scalable**: Vector icons scale perfectly on all devices
2. **Consistent**: All icons from the same icon family
3. **Themeable**: Easy to change colors programmatically
4. **Performant**: No image loading required
5. **Maintainable**: Icons updated via library updates
6. **File Size**: Reduced app bundle size by removing PNG files

## Logo Preservation

The app logo (`logo.png`) was intentionally kept as it represents the brand identity and is not a functional UI icon.