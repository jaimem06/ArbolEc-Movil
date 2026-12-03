import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

/**
 * UUID persistente del teléfono para el antispam de reportes ciudadanos (5 por día por
 * dispositivo). No está en `StorageService.clearAll()` a propósito: debe sobrevivir al logout.
 */
const DEVICE_ID_STORAGE_KEY = 'citizen_report_device_id';

let cachedDeviceId: string | null = null;

export const getDeviceId = async (): Promise<string> => {
  if (cachedDeviceId) return cachedDeviceId;
  const stored = await AsyncStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (stored) {
    cachedDeviceId = stored;
    return stored;
  }
  const generated = Crypto.randomUUID().toLowerCase();
  await AsyncStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
  cachedDeviceId = generated;
  return generated;
};
