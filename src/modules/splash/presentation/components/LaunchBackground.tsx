import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StatusBar, StyleSheet, Text, View } from 'react-native';
import * as NativeSplashScreen from 'expo-splash-screen';
import { colors, spacing, typography } from '@styles/theme';

const backgroundImage = require('@assets/backgrounds/screen_splash.webp');

interface LaunchBackgroundProps {
  statusText: string;
}

export default function LaunchBackground({ statusText }: LaunchBackgroundProps) {
  const [isImageReady, setIsImageReady] = useState(false);
  const [isLayoutReady, setIsLayoutReady] = useState(false);

  useEffect(() => {
    if (!isImageReady || !isLayoutReady) return;

    // Let the full-screen background paint before removing the native logo.
    const frame = requestAnimationFrame(() => {
      NativeSplashScreen.hideAsync().catch((error) => {
        console.warn('[Splash] No se pudo ocultar la pantalla nativa:', error);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [isImageReady, isLayoutReady]);

  return (
    <View style={styles.container} onLayout={() => setIsLayoutReady(true)}>
      <StatusBar barStyle="light-content" />
      <Image
        source={backgroundImage}
        style={styles.background}
        resizeMode="cover"
        onLoadEnd={() => setIsImageReady(true)}
        accessible={false}
      />
      <View style={styles.status}>
        <ActivityIndicator size="large" color={colors.primary.dark} />
        <Text style={styles.statusText}>{statusText}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  background: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  status: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: spacing['2xl'],
    marginTop: '40%',
    gap: spacing.md,
  },
  statusText: {
    color: colors.primary.dark,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    textAlign: 'center',
  },
});
