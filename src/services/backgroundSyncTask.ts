import * as BackgroundFetch from 'expo-background-fetch';
import * as TaskManager from 'expo-task-manager';
import { SyncManager } from './SyncManager';
import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const BACKGROUND_SYNC_TASK = 'ARBOLEC_BACKGROUND_SYNC';

/**
 * Define the background task at the top level (requirement of expo-task-manager).
 * This file must be imported in index.ts or App.tsx — before any component renders.
 */
TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
  try {
    // 1. Check if auto-sync is enabled
    const autoSyncValue = await AsyncStorage.getItem('autoSyncEnabled');
    if (autoSyncValue !== 'true') {
      return BackgroundFetch.BackgroundFetchResult.NoData;
    }

    // 2. Check for WiFi connectivity (only sync on WiFi in background to save data)
    const netState = await NetInfo.fetch();
    if (!netState.isConnected || netState.type !== 'wifi') {
      return BackgroundFetch.BackgroundFetchResult.NoData;
    }

    // 3. Initialize SyncManager if needed and run sync
    await SyncManager.initialize();
    const syncedCount = await SyncManager.syncPendingTrees();

    return syncedCount > 0
      ? BackgroundFetch.BackgroundFetchResult.NewData
      : BackgroundFetch.BackgroundFetchResult.NoData;
  } catch (error) {
    console.error('[BackgroundSync] Error:', error);
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

/**
 * Register the background fetch task with the OS.
 * Call this once after the app initializes.
 * Safe to call multiple times — it will check if already registered.
 */
export async function registerBackgroundSync(): Promise<void> {
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK);
    if (isRegistered) return;

    await BackgroundFetch.registerTaskAsync(BACKGROUND_SYNC_TASK, {
      minimumInterval: 15 * 60, // 15 minutes (OS minimum on both platforms)
      stopOnTerminate: false,   // Android: continue after app is killed
      startOnBoot: true,        // Android: start after device reboot
    });

    console.log('[BackgroundSync] Task registered successfully');
  } catch (error) {
    console.warn('[BackgroundSync] Registration failed (expected on Expo Go):', error);
  }
}

/**
 * Unregister the background fetch task.
 * Call this when the user disables auto-sync.
 */
export async function unregisterBackgroundSync(): Promise<void> {
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK);
    if (!isRegistered) return;

    await BackgroundFetch.unregisterTaskAsync(BACKGROUND_SYNC_TASK);
    console.log('[BackgroundSync] Task unregistered');
  } catch (error) {
    console.warn('[BackgroundSync] Unregistration failed:', error);
  }
}
