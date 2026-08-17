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

// Register background sync task at module level (expo-task-manager requirement)
import './src/services/backgroundSyncTask';

function DrizzleStudio() {
  useDrizzleStudio(expoDb);
  return null;
}

export default function App() {
  const [isDbReady, setIsDbReady] = useState(false);

  useEffect(() => {
    const init = async () => {
      await initializeDatabase();
      runRuntimeMigrations(expoDb); // Sync schema with Drizzle definitions
      refreshDatabaseConnection(); // Flush prepared statement cache after schema modifications
      setIsDbReady(true);
    };
    init();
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
      {/* Solo en desarrollo: en release monta el listener del plugin sin ningún uso. */}
      {__DEV__ && <DrizzleStudio />}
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
