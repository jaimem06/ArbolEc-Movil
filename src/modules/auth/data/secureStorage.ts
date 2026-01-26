import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = 'userToken'; // Must match STORAGE_KEYS.TOKEN in storage.ts

/**
 * SecureStorage - Wrapper for token storage
 * Uses AsyncStorage for token persistence
 */
const SecureStorage = {
  /**
   * Get the stored authentication token
   */
  getToken: async (): Promise<string | null> => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_KEY);
      console.log('[SecureStorage] getToken:', token ? 'Token found' : 'No token');
      return token;
    } catch (error) {
      console.error('[SecureStorage] Error getting token:', error);
      return null;
    }
  },

  /**
   * Store the authentication token
   */
  setToken: async (token: string): Promise<void> => {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, token);
      console.log('[SecureStorage] Token saved');
    } catch (error) {
      console.error('[SecureStorage] Error saving token:', error);
      throw error;
    }
  },

  /**
   * Remove the stored token
   */
  removeToken: async (): Promise<void> => {
    try {
      await AsyncStorage.removeItem(TOKEN_KEY);
      console.log('[SecureStorage] Token removed');
    } catch (error) {
      console.error('[SecureStorage] Error removing token:', error);
      throw error;
    }
  },
};

export default SecureStorage;
