import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as BackgroundFetch from 'expo-background-fetch';
import * as TaskManager from 'expo-task-manager';
import { initializeDatabase } from '@modules/database/config';
import { cleanOldSyncedTrees, getLocalTrees, syncLocalTree } from './localTreeService';

export const AUTO_SYNC_SETTINGS_KEY = 'autoSyncEnabled';

const AUTO_SYNC_TASK_NAME = 'arbolec-auto-sync-task';
const AUTO_SYNC_MIN_INTERVAL_SECONDS = 30 * 60;
const MAX_BACKGROUND_SYNC_BATCH = 2;
const MAX_FOREGROUND_SYNC_BATCH = 6;

let isSyncRunning = false;

const isAutoSyncEnabled = async (): Promise<boolean> => {
  const value = await AsyncStorage.getItem(AUTO_SYNC_SETTINGS_KEY);
  return value === 'true';
};

const isWifiConnected = async (): Promise<boolean> => {
  const state = await NetInfo.fetch();
  if (!state.isConnected) return false;
  return state.type === 'wifi';
};

const runSyncBatch = async (maxBatchSize: number): Promise<number> => {
  if (isSyncRunning) return 0;

  isSyncRunning = true;
  try {
    await initializeDatabase();
    await cleanOldSyncedTrees();

    const records = await getLocalTrees();
    const pending = records
      .filter((record) => !record.sincronizado)
      .slice(0, maxBatchSize);

    if (pending.length === 0) return 0;

    let syncedCount = 0;
    for (const record of pending) {
      try {
        await syncLocalTree(record.id);
        syncedCount += 1;
      } catch {
      }
    }

    return syncedCount;
  } finally {
    isSyncRunning = false;
  }
};

if (!TaskManager.isTaskDefined(AUTO_SYNC_TASK_NAME)) {
  TaskManager.defineTask(AUTO_SYNC_TASK_NAME, async () => {
    try {
      const enabled = await isAutoSyncEnabled();
      if (!enabled) return BackgroundFetch.BackgroundFetchResult.NoData;

      const onWifi = await isWifiConnected();
      if (!onWifi) return BackgroundFetch.BackgroundFetchResult.NoData;

      const syncedCount = await runSyncBatch(MAX_BACKGROUND_SYNC_BATCH);
      return syncedCount > 0
        ? BackgroundFetch.BackgroundFetchResult.NewData
        : BackgroundFetch.BackgroundFetchResult.NoData;
    } catch {
      return BackgroundFetch.BackgroundFetchResult.Failed;
    }
  });
}

export const registerAutoSyncTask = async (): Promise<void> => {
  const alreadyRegistered = await TaskManager.isTaskRegisteredAsync(AUTO_SYNC_TASK_NAME);
  if (alreadyRegistered) return;

  await BackgroundFetch.registerTaskAsync(AUTO_SYNC_TASK_NAME, {
    minimumInterval: AUTO_SYNC_MIN_INTERVAL_SECONDS,
    stopOnTerminate: false,
    startOnBoot: true,
  });
};

export const unregisterAutoSyncTask = async (): Promise<void> => {
  const alreadyRegistered = await TaskManager.isTaskRegisteredAsync(AUTO_SYNC_TASK_NAME);
  if (!alreadyRegistered) return;
  await BackgroundFetch.unregisterTaskAsync(AUTO_SYNC_TASK_NAME);
};

export const setAutoSyncEnabled = async (enabled: boolean): Promise<void> => {
  await AsyncStorage.setItem(AUTO_SYNC_SETTINGS_KEY, String(enabled));

  if (enabled) {
    await registerAutoSyncTask();
    const onWifi = await isWifiConnected();
    if (onWifi) {
      await runSyncBatch(MAX_FOREGROUND_SYNC_BATCH);
    }
    return;
  }

  await unregisterAutoSyncTask();
};

export const getAutoSyncEnabled = async (): Promise<boolean> => {
  return isAutoSyncEnabled();
};

export const triggerForegroundAutoSync = async (): Promise<number> => {
  const enabled = await isAutoSyncEnabled();
  if (!enabled) return 0;

  const onWifi = await isWifiConnected();
  if (!onWifi) return 0;

  return runSyncBatch(MAX_FOREGROUND_SYNC_BATCH);
};

export const initializeAutoSyncService = async (): Promise<void> => {
  const enabled = await isAutoSyncEnabled();
  if (!enabled) {
    await unregisterAutoSyncTask();
    return;
  }

  await registerAutoSyncTask();
};
