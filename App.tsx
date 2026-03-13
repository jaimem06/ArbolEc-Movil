import AppNavigator from './src/navigation/AppNavigator';
import { useEffect, useState } from 'react';
import { initializeDatabase } from './src/modules/database/config';
import { View, ActivityIndicator } from 'react-native';
import { useDrizzleStudio } from 'expo-drizzle-studio-plugin';
import { expoDb, runRuntimeMigrations } from './src/db';
import { AlertProvider } from './src/components/Alerts/AlertProvider';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { initializeAutoSyncService } from './src/modules/drawer/presentation/screens/RegisterTree/data/autoSyncService';

export default function App() {
  useDrizzleStudio(expoDb);
  const [isDbReady, setIsDbReady] = useState(false);

  useEffect(() => {
    const init = async () => {
      await initializeDatabase();
      runRuntimeMigrations(); // Sync schema with Drizzle definitions
      await initializeAutoSyncService();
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
      <KeyboardProvider>
        <AlertProvider>
          <AppNavigator />
        </AlertProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}