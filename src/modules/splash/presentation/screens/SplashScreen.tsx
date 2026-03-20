import React, { useEffect, useState } from 'react';
import { ImageBackground, StyleSheet, ActivityIndicator, View, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Updates from 'expo-updates';
import { RootStackParamList } from '@navigation/AppNavigator';
import { StorageService } from '@utils/storage';
import { verifyToken } from '@modules/auth/data/authService';
import { OFFLINE_MAP_CONFIG, OfflineMapService } from '@utils/offlineMapService';
import { colors, typography, spacing, borderRadius } from '@styles/theme';

const backgroundImage = require('@assets/backgrounds/screen_splash.png');

const OFFLINE_PACK_NAME = 'Loja_Offline';

function downloadMapWithProgress(
  onProgress: (percentage: number, status: string) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    OfflineMapService.downloadMap(OFFLINE_PACK_NAME, (percentage, status) => {
      if (settled) return;
      onProgress(percentage, status);
      if (percentage === 100) {
        settled = true;
        resolve();
      }
      if (status === 'Error') {
        settled = true;
        reject(new Error('Offline map download failed'));
      }
    });
  });
}

export default function SplashScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [isDownloadingMap, setIsDownloadingMap] = useState(false);
  const [mapProgress, setMapProgress] = useState(0);
  const [mapStatus, setMapStatus] = useState('');

  useEffect(() => {
    const run = async () => {
      const startTime = Date.now();

      try {
        // --- Stage 1: Offline map check/download ---
        const runtimeVersion = Updates.runtimeVersion ?? 'dev';
        const currentSignature = `${runtimeVersion}:${OFFLINE_MAP_CONFIG.VERSION}`;
        const storedSignature = await StorageService.getOfflineMapVersion();

        if (currentSignature !== storedSignature) {
          // Delete stale pack if a previous version exists
          const packExists = await OfflineMapService.checkPackExists(OFFLINE_PACK_NAME);
          if (packExists) {
            await OfflineMapService.deletePack(OFFLINE_PACK_NAME);
          }

          setIsDownloadingMap(true);
          try {
            await downloadMapWithProgress((pct, status) => {
              setMapProgress(pct);
              setMapStatus(status);
            });
            await StorageService.saveOfflineMapVersion(currentSignature);
          } catch (e) {
            console.warn('Auto offline map download failed, continuing:', e);
            setMapStatus('Error al descargar (se intentará después)');
            await new Promise(r => setTimeout(r, 1500));
          }
          setIsDownloadingMap(false);
        }
      } catch (e) {
        console.warn('Offline map stage error:', e);
        setIsDownloadingMap(false);
      }

      // --- Stage 2: Auth check (keep min 2s splash) ---
      try {
        const elapsed = Date.now() - startTime;
        const remaining = Math.max(0, 2000 - elapsed);
        if (remaining > 0) await new Promise(r => setTimeout(r, remaining));

        const token = await StorageService.getToken();

        if (token) {
          const verifyResponse = await verifyToken(token);
          if (verifyResponse.auth) {
            navigation.replace('AppDrawer', { screen: 'Inicio' });
          } else {
            await StorageService.clearAll();
            navigation.replace('MainTabs', { screen: 'Login' });
          }
        } else {
          navigation.replace('MainTabs', { screen: 'Map' });
        }
      } catch (error) {
        console.error('Error checking authentication:', error);
        await StorageService.clearAll();
        navigation.replace('MainTabs', { screen: 'Login' });
      }
    };

    run();
  }, [navigation]);

  return (
    <ImageBackground source={backgroundImage} style={styles.container} resizeMode="cover">
      <View style={styles.bottomContainer}>
        {isDownloadingMap ? (
          <View style={styles.mapDownloadContainer}>
            <Text style={styles.mapDownloadLabel}>Preparando mapa offline de Loja...</Text>
            <View style={styles.progressBarTrack}>
              <View style={[styles.progressBarFill, { width: `${mapProgress}%` as any }]} />
            </View>
            <Text style={styles.progressText}>
              {Math.round(mapProgress)}%{'  '}{mapStatus}
            </Text>
          </View>
        ) : (
          <ActivityIndicator size="large" color={colors.primary.dark} />
        )}
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomContainer: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: spacing['2xl'],
    marginTop: '40%',
  },
  mapDownloadContainer: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.base,
  },
  mapDownloadLabel: {
    color: colors.primary.dark,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.medium,
    textAlign: 'center',
  },
  progressBarTrack: {
    width: '100%',
    height: 6,
    backgroundColor: 'rgba(30,59,79,0.15)',
    borderRadius: borderRadius.full,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.primary.green,
    borderRadius: borderRadius.full,
  },
  progressText: {
    color: colors.primary.green,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
});
