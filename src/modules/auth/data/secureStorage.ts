import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

/**
 * Token de sesión (JWT) en el almacén cifrado del sistema: Android Keystore / iOS Keychain vía
 * expo-secure-store. AsyncStorage guarda en claro en el sandbox de la app; con un teléfono rooteado,
 * un respaldo o una extracción forense el token salía legible. Las instalaciones anteriores lo tenían
 * en AsyncStorage con la misma clave: la primera lectura lo migra y borra la copia en claro.
 *
 * Sin `requireAuthentication`: la sincronización en segundo plano (expo-background-task) lee el token
 * sin usuario presente. En iOS, `AFTER_FIRST_UNLOCK` permite leerlo también con la pantalla bloqueada.
 */
const TOKEN_KEY = 'user_session_data';

const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

let migrationPromise: Promise<void> | null = null;

/** Mueve el token de AsyncStorage (versiones anteriores) al almacén cifrado. Una sola vez por arranque. */
const migrateLegacyToken = (): Promise<void> => {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      const legacy = await AsyncStorage.getItem(TOKEN_KEY);
      if (!legacy) return;
      const current = await SecureStore.getItemAsync(TOKEN_KEY, SECURE_OPTIONS);
      if (!current) await SecureStore.setItemAsync(TOKEN_KEY, legacy, SECURE_OPTIONS);
      await AsyncStorage.removeItem(TOKEN_KEY);
    })().catch((error) => {
      console.warn('[SecureStorage] No se pudo migrar el token al almacén cifrado:', error);
    });
  }
  return migrationPromise;
};

const SecureStorage = {
  getToken: async (): Promise<string | null> => {
    try {
      await migrateLegacyToken();
      return await SecureStore.getItemAsync(TOKEN_KEY, SECURE_OPTIONS);
    } catch (error) {
      console.error('[SecureStorage] Error leyendo el token:', error);
      return null;
    }
  },

  /** Guarda el token de sesión en el almacén cifrado. */
  setToken: async (token: string): Promise<void> => {
    try {
      await SecureStore.setItemAsync(TOKEN_KEY, token, SECURE_OPTIONS);
      // Nunca debe quedar una copia en claro de una sesión anterior.
      await AsyncStorage.removeItem(TOKEN_KEY);
    } catch (error) {
      console.error('[SecureStorage] Error guardando el token:', error);
      throw error;
    }
  },

  /** Elimina el token de los dos almacenes (cifrado y, por si quedara, el heredado en claro). */
  removeToken: async (): Promise<void> => {
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY, SECURE_OPTIONS);
      await AsyncStorage.removeItem(TOKEN_KEY);
    } catch (error) {
      console.error('[SecureStorage] Error eliminando el token:', error);
      throw error;
    }
  },
};

export default SecureStorage;
