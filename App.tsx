import AppNavigator from './src/navigation/AppNavigator';
import { useEffect, useState } from 'react';
import { initializeDatabase, expoDb, refreshDatabaseConnection } from './src/modules/database/config';
import * as NativeSplashScreen from 'expo-splash-screen';
import { useDrizzleStudio } from 'expo-drizzle-studio-plugin';
import { runRuntimeMigrations } from './src/db';
import { purgeBundledData } from './src/db/dataMigrations/purgeBundledData';
import { AlertProvider } from './src/components/Alerts/AlertProvider';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SyncProvider } from './src/services/SyncProvider';
import { setupNotificationHandlers } from './src/services/NotificationService';
import LaunchBackground from './src/modules/splash/presentation/components/LaunchBackground';
import FirstRunGate from './src/modules/splash/presentation/components/FirstRunGate';
import './src/config/mapbox';

// Register background sync task at module level (expo-task-manager requirement)
import './src/services/backgroundSyncTask';

// Keep the native splash until the first full-screen background has painted.
NativeSplashScreen.preventAutoHideAsync().catch((error) => {
  console.warn('[Splash] No se pudo mantener la pantalla nativa:', error);
});

function DrizzleStudio() {
  useDrizzleStudio(expoDb);
  return null;
}

export default function App() {
  const [isDbReady, setIsDbReady] = useState(false);

  // Antes de montar la navegación: un toque en una notificación con la app cerrada queda pendiente
  // hasta que el Splash valida la sesión. Incluye el listener de `catalog_update`.
  useEffect(() => setupNotificationHandlers(), []);

  useEffect(() => {
    const init = async () => {
      await initializeDatabase();
      runRuntimeMigrations(expoDb); // Sync schema with Drizzle definitions
      await purgeBundledData(expoDb); // Una sola vez: tras la migración, con todas las tablas creadas
      refreshDatabaseConnection(); // Flush prepared statement cache after schema modifications
      setIsDbReady(true);
    };
    init();
  }, []);

  if (!isDbReady) {
    return <LaunchBackground statusText="Preparando aplicación..." />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Solo en desarrollo: en release monta el listener del plugin sin ningún uso. */}
      {__DEV__ && <DrizzleStudio />}
      <KeyboardProvider>
        <AlertProvider>
          <SyncProvider>
            <FirstRunGate>
              <AppNavigator />
            </FirstRunGate>
          </SyncProvider>
        </AlertProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
