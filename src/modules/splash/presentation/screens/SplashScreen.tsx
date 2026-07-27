import React, { useEffect, useState } from 'react';
import { StyleSheet, ActivityIndicator, View, Text, Image } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@navigation/AppNavigator';
import { StorageService } from '@utils/storage';
import {
  getTenantIdFromRawToken,
  verifyToken,
  isTestSessionExpired,
  getTestModeEndDateFromToken,
} from '@modules/auth/data/authService';
import { hasInternetConnection } from '@utils/networkService';
import { TenantLocalRepository } from '@modules/auth/data/tenantLocalRepository';
import { colors, typography, spacing } from '@styles/theme';

const backgroundImage = require('@assets/backgrounds/screen_splash.png');

const MIN_SPLASH_MS = 1200;

export default function SplashScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [statusText, setStatusText] = useState('Verificando sesión...');

  useEffect(() => {
    let mounted = true;

    const ensureMinimumSplash = async (startTime: number) => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, MIN_SPLASH_MS - elapsed);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
    };

    const run = async () => {
      const startTime = Date.now();

      try {
        const token = await StorageService.getToken();

        if (token) {
          const verifyResponse = await verifyToken(token);
          if (verifyResponse.auth) {
            const tokenTenantId = getTenantIdFromRawToken(token);

            // Verificar si la sesión pública de pruebas ya expiró
            const isPublicMode = await StorageService.getPublicMode();
            if (isPublicMode) {
              let testSessionEndDate = await StorageService.getTestModeEndDate();
              if (!testSessionEndDate) {
                testSessionEndDate = getTestModeEndDateFromToken(token);
              }
              if (testSessionEndDate && isTestSessionExpired(testSessionEndDate)) {
                setStatusText('La sesión de pruebas ha finalizado.');
                await StorageService.clearAll();
                await ensureMinimumSplash(startTime);
                if (!mounted) return;
                navigation.replace('MainTabs', { screen: 'Login' });
                return;
              }
            }

            try {
              const isOnline = await hasInternetConnection();
              if (isOnline) {
                await TenantLocalRepository.refreshCurrentUserAssignments();
              }
            } catch (tenantSyncError) {
              console.warn('[Splash] No se pudo refrescar snapshot local de tenants:', tenantSyncError);
            }

            await ensureMinimumSplash(startTime);

            if (!mounted) return;

            if (tokenTenantId) {
              await StorageService.saveSelectedTenantId(tokenTenantId);
              navigation.replace('AppDrawer', { screen: 'Inicio' });
              return;
            }

            setStatusText('Debes activar un tenant para continuar.');
            navigation.replace('AppDrawer', {
              screen: 'Settings',
              params: { requiredTenantSetup: true },
            } as any);
          } else {
            await StorageService.clearAll();
            await ensureMinimumSplash(startTime);
            if (!mounted) return;
            navigation.replace('MainTabs', { screen: 'Login' });
          }
        } else {
          await ensureMinimumSplash(startTime);
          if (!mounted) return;
          navigation.replace('MainTabs', { screen: 'Map' });
        }
      } catch (error) {
        console.error('Error checking authentication:', error);
        await StorageService.clearAll();
        await ensureMinimumSplash(startTime);
        if (!mounted) return;
        navigation.replace('MainTabs', { screen: 'Login' });
      }
    };

    run();
    return () => {
      mounted = false;
    };
  }, [navigation]);

  return (
    <View style={styles.container}>
      <Image
        source={backgroundImage}
        style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
        resizeMode="cover"
      />
      <View style={styles.bottomContainer}>
        <ActivityIndicator size="large" color={colors.primary.dark} />
        <Text style={styles.statusText}>{statusText}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    // Mismo azul del fondo de screen_splash.png y del splash nativo: evita un
    // destello blanco entre el splash del sistema y esta pantalla.
    backgroundColor: '#183B58',
  },
  bottomContainer: {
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
