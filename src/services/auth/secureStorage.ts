import * as SecureStore from 'expo-secure-store';

const STORAGE_KEYS = {
  AUTH_TOKEN: 'auth_token',
  REFRESH_TOKEN: 'refresh_token',
  USER_DATA: 'user_data',
} as const;

/**
 * Secure storage service using expo-secure-store
 * Replaces the old AsyncStorage-based implementation
 */
class SecureStorageService {
  /**
   * Store authentication token securely
   */
  static async setToken(token: string): Promise<boolean> {
    try {
      if (!token || typeof token !== 'string') {
        throw new Error('Invalid token provided');
      }
      
      await SecureStore.setItemAsync(STORAGE_KEYS.AUTH_TOKEN, token);
      console.log('[SecureStorage] Token stored successfully');
      return true;
    } catch (error) {
      console.error('[SecureStorage] Error storing token:', error);
      return false;
    }
  }

  /**
   * Retrieve authentication token
   */
  static async getToken(): Promise<string | null> {
    try {
      const token = await SecureStore.getItemAsync(STORAGE_KEYS.AUTH_TOKEN);
      return token;
    } catch (error) {
      console.error('[SecureStorage] Error retrieving token:', error);
      return null;
    }
  }

  /**
   * Store refresh token securely
   */
  static async setRefreshToken(refreshToken: string): Promise<boolean> {
    try {
      if (!refreshToken || typeof refreshToken !== 'string') {
        throw new Error('Invalid refresh token provided');
      }
      
      await SecureStore.setItemAsync(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
      return true;
    } catch (error) {
      console.error('[SecureStorage] Error storing refresh token:', error);
      return false;
    }
  }

  /**
   * Retrieve refresh token
   */
  static async getRefreshToken(): Promise<string | null> {
    try {
      const refreshToken = await SecureStore.getItemAsync(STORAGE_KEYS.REFRESH_TOKEN);
      return refreshToken;
    } catch (error) {
      console.error('[SecureStorage] Error retrieving refresh token:', error);
      return null;
    }
  }

  /**
   * Store user data securely
   */
  static async setUserData(userData: object): Promise<boolean> {
    try {
      if (!userData || typeof userData !== 'object') {
        throw new Error('Invalid user data provided');
      }
      
      const serializedData = JSON.stringify(userData);
      await SecureStore.setItemAsync(STORAGE_KEYS.USER_DATA, serializedData);
      return true;
    } catch (error) {
      console.error('[SecureStorage] Error storing user data:', error);
      return false;
    }
  }

  /**
   * Retrieve user data
   */
  static async getUserData(): Promise<object | null> {
    try {
      const userData = await SecureStore.getItemAsync(STORAGE_KEYS.USER_DATA);
      return userData ? JSON.parse(userData) : null;
    } catch (error) {
      console.error('[SecureStorage] Error retrieving user data:', error);
      return null;
    }
  }

  /**
   * Clear all authentication data
   */
  static async clearAuthData(): Promise<boolean> {
    try {
      await Promise.all([
        SecureStore.deleteItemAsync(STORAGE_KEYS.AUTH_TOKEN),
        SecureStore.deleteItemAsync(STORAGE_KEYS.REFRESH_TOKEN),
        SecureStore.deleteItemAsync(STORAGE_KEYS.USER_DATA),
      ]);
      console.log('[SecureStorage] All auth data cleared');
      return true;
    } catch (error) {
      console.error('[SecureStorage] Error clearing auth data:', error);
      return false;
    }
  }

  /**
   * Check if token is available and valid format
   */
  static async isTokenValid(): Promise<boolean> {
    try {
      const token = await this.getToken();
      if (!token) return false;
      
      // Basic token format validation
      // Add more sophisticated validation if needed (e.g., JWT parsing)
      return token.length > 0 && typeof token === 'string';
    } catch (error) {
      console.error('[SecureStorage] Error validating token:', error);
      return false;
    }
  }

  /**
   * Check if user is authenticated
   */
  static async isAuthenticated(): Promise<boolean> {
    try {
      const [hasToken, hasUserData] = await Promise.all([
        this.isTokenValid(),
        this.getUserData().then(data => !!data)
      ]);
      
      return hasToken && hasUserData;
    } catch (error) {
      console.error('[SecureStorage] Error checking authentication:', error);
      return false;
    }
  }

  /**
   * Store complete authentication session
   */
  static async setAuthSession(data: {
    token: string;
    refreshToken?: string;
    userData: object;
  }): Promise<boolean> {
    try {
      const promises = [
        this.setToken(data.token),
        this.setUserData(data.userData)
      ];

      if (data.refreshToken) {
        promises.push(this.setRefreshToken(data.refreshToken));
      }

      const results = await Promise.all(promises);
      const success = results.every(result => result === true);
      
      if (success) {
        console.log('[SecureStorage] Auth session stored successfully');
      } else {
        console.warn('[SecureStorage] Some auth data failed to store');
      }
      
      return success;
    } catch (error) {
      console.error('[SecureStorage] Error storing auth session:', error);
      return false;
    }
  }

  /**
   * Get complete authentication session
   */
  static async getAuthSession(): Promise<{
    token: string | null;
    refreshToken: string | null;
    userData: object | null;
  }> {
    try {
      const [token, refreshToken, userData] = await Promise.all([
        this.getToken(),
        this.getRefreshToken(),
        this.getUserData()
      ]);

      return {
        token,
        refreshToken,
        userData
      };
    } catch (error) {
      console.error('[SecureStorage] Error getting auth session:', error);
      return {
        token: null,
        refreshToken: null,
        userData: null
      };
    }
  }
}

export default SecureStorageService;