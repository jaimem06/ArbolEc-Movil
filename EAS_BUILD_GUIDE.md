# EAS Build Configuration Guide

## 🔧 Fixed Configuration Issues

This document summarizes the changes made to fix the EAS Android build configuration for the ArbolEc mobile app.

## 📋 Changes Made

### 1. **Entry Point Configuration** 
- ✅ Fixed `package.json` to use `index.js` as main entry point
- ✅ Ensured consistent app imports between `index.ts` and `index.js`

### 2. **EAS Configuration (`eas.json`)**
```json
{
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "android": {
        "buildType": "apk",
        "gradleCommand": ":app:assembleDebug"
      },
      "env": {
        "NODE_ENV": "development"
      }
    },
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      }
    },
    "production": {
      "autoIncrement": true,
      "android": {
        "buildType": "app-bundle"
      }
    }
  }
}
```

### 3. **App Configuration (`app.json`)**
- ✅ Added SDK version: `"sdkVersion": "53.0.0"`
- ✅ Updated Android configuration:
  - `compileSdkVersion: 34`
  - `targetSdkVersion: 34` 
  - `minSdkVersion: 23`
- ✅ Enhanced Mapbox plugin configuration

### 4. **Babel Configuration**
- ✅ Added `react-native-reanimated/plugin` as the last plugin (required for RN 0.76.6)
- ✅ Proper module resolution and environment variable handling

### 5. **Environment Variables**
- ✅ Created `.env.example` template
- ✅ Configured environment variables for Mapbox and API

## 🚀 How to Build

### Development Build
```bash
eas build --profile development --platform android
```

### Preview Build  
```bash
eas build --profile preview --platform android
```

### Production Build
```bash
eas build --profile production --platform android
```

## 📱 Android Build Specifics

### Gradle Configuration
- **Development**: Uses `:app:assembleDebug` gradle command for faster builds
- **Preview/Production**: Uses default gradle commands optimized for release

### Build Types
- **Development/Preview**: APK files for easier distribution during testing
- **Production**: App Bundle (AAB) for Google Play Store submission

### SDK Versions
- **Compile SDK**: 34 (Android 14)
- **Target SDK**: 34 (Android 14) 
- **Min SDK**: 23 (Android 6.0)
- **Kotlin**: 1.8.22

## 🔍 Troubleshooting

### Common Issues & Solutions

1. **Gradle Build Failures**
   - ✅ Fixed with proper gradle commands in EAS config
   - ✅ Added correct SDK versions for React Native 0.76.6

2. **Mapbox Integration Issues**
   - ✅ Updated plugin configuration with `RNMapboxMapsImpl: "mapbox"`
   - ✅ Proper download token configuration

3. **Environment Variables**
   - ✅ Copy `.env.example` to `.env` and update with your values
   - ✅ Ensure Mapbox token is valid

4. **Entry Point Issues**
   - ✅ Fixed inconsistent entry points
   - ✅ Proper app registration

## 📝 Next Steps

1. Copy `.env.example` to `.env` and update with your actual values
2. Test the build with: `eas build --profile development --platform android`
3. Monitor the build logs for any remaining issues
4. For production builds, ensure proper credentials are configured

## 🔐 Security Notes

- The `.env` file is gitignored for security
- Mapbox tokens should be kept secure
- Use different tokens for development vs production if needed