import AppNavigator from './src/navigation/AppNavigator';
import { useEffect, useState } from 'react';
import { initializeDatabase, expoDb, refreshDatabaseConnection } from './src/modules/database/config';
import { View, ActivityIndicator } from 'react-native';
import { useDrizzleStudio } from 'expo-drizzle-studio-plugin';
import { runRuntimeMigrations } from './src/db';
import { AlertProvider } from './src/components/Alerts/AlertProvider';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SyncProvider } from './src/services/SyncProvider';
import './src/config/mapbox';

// Importar servicios de notificaciones
import { registerForPushNotifications, setupNotificationHandlers } from './src/services/NotificationService';
import { StorageService } from './src/utils/storage';

// Register background sync task at module level (expo-task-manager requirement)
import './src/services/backgroundSyncTask';

function DrizzleStudio() {
  useDrizzleStudio(expoDb);
  return null;
}

export default function App() {
  const [isDbReady, setIsDbReady] = useState(false);

  useEffect(() => {
    let cleanupNotifications: (() => void) | undefined;

    const init = async () => {
      // 1. Inicializar BD
      await initializeDatabase();
      runRuntimeMigrations(expoDb);
      refreshDatabaseConnection();

      // 2. Configurar listeners de notificaciones (tap → navegación)
      cleanupNotifications = setupNotificationHandlers();

      // 3. Marcar App como lista. El registro del push token va DESPUÉS y sin
      //    await: si getExpoPushTokenAsync falla o tarda (sin FCM, sin red),
      //    no puede colgar el arranque. Solo aplica con sesión iniciada — a un
      //    anónimo no se le pide permiso de notificaciones al abrir la app
      //    (LoginScreen lo registra al iniciar sesión).
      setIsDbReady(true);
      StorageService.getToken()
        .then(token => {
          if (token) registerForPushNotifications().catch(() => {});
        })
        .catch(() => {});
    };
    
    init();

    // Limpiar los listeners al desmontar
    return () => {
      if (cleanupNotifications) {
        cleanupNotifications();
      }
    };
  }, []);

  if (!isDbReady) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <DrizzleStudio />
      <KeyboardProvider>
        <AlertProvider>
          <SyncProvider>
            <AppNavigator />
          </SyncProvider>
        </AlertProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}