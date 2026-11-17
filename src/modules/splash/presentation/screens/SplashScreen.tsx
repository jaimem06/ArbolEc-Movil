import React, { useEffect, useState } from 'react';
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
import { ensureTenantBoundaryCached } from '@utils/tenantMapConfig';
import LaunchBackground from '../components/LaunchBackground';
import {
  consumePendingNotificationIntent,
  notificationIntentToDrawerParams,
  registerForPushNotifications,
} from '@services/NotificationService';
import { useTenantPermissionsStore } from '@store/slices/tenantPermissionsSlice';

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
                if (tokenTenantId) void ensureTenantBoundaryCached(tokenTenantId);
              }
            } catch (tenantSyncError) {
              console.warn('[Splash] No se pudo refrescar snapshot local de tenants:', tenantSyncError);
            }
            // Permisos de la asignación (canRegister/canUpdate) y contraseña temporal: is-verify los
            // devuelve en cada arranque; la UI los usa para ocultar acciones y forzar el cambio.
            if (!isPublicMode) {
              const temporaryPassword =
                verifyResponse.contrasena_temporal === true || verifyResponse.user?.contrasena_temporal === true;
              useTenantPermissionsStore.getState().setMustChangePassword(temporaryPassword);
            }
            void useTenantPermissionsStore.getState().refresh();

            await ensureMinimumSplash(startTime);

            if (!mounted) return;

            if (tokenTenantId) {
              await StorageService.saveSelectedTenantId(tokenTenantId);
              // Auto-login: también registra el token push (antes solo se hacía en el login manual).
              registerForPushNotifications().catch(() => {});
              // Arranque desde una notificación de reporte ciudadano: se abre el reporte sobre Inicio.
              const intent = isPublicMode ? null : consumePendingNotificationIntent();
              navigation.replace('AppDrawer', intent ? notificationIntentToDrawerParams(intent) : { screen: 'Inicio' });
              return;
            }

            setStatusText('Debes activar un tenant para continuar.');
            navigation.replace('AppDrawer', {
              screen: 'Settings',
              params: { requiredTenantSetup: true },
            } as any);
          } else {
            // Incluye 401 accountDisabled (usuario o rol deshabilitados aunque el JWT siga vigente).
            if (verifyResponse.error === 'accountDisabled') {
              setStatusText(verifyResponse.userMessage || 'Tu cuenta no está habilitada. Contacta al administrador.');
            }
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

  return <LaunchBackground statusText={statusText} />;
}
