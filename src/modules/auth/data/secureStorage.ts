import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

const STORAGE_KEYS = {
  AUTH_TOKEN: '@auth_token',
  REFRESH_TOKEN: '@refresh_token',
  USER_DATA: '@user_data',
} as const;

class SecureStorage {
  private static async encryptData(data: string): Promise<string> {
    try {
      // En producción, usar una clave más segura derivada del dispositivo
      const hash = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        data + 'secure_salt_key'
      );
      return hash;
    } catch (error) {
      console.error('Error encrypting data:', error);
      return data; // Fallback sin encriptación
    }
  }

  static async setToken(token: string): Promise<boolean> {
    try {
      if (!token || typeof token !== 'string') {
        throw new Error('Invalid token provided');
      }
      
      await AsyncStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, token);
      return true;
    } catch (error) {
      console.error('Error storing token:', error);
      return false;
    }
  }

  static async getToken(): Promise<string | null> {
    try {
      const token = await AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
      return token;
    } catch (error) {
      console.error('Error retrieving token:', error);
      return null;
    }
  }

  static async setRefreshToken(refreshToken: string): Promise<boolean> {
    try {
      if (!refreshToken || typeof refreshToken !== 'string') {
        throw new Error('Invalid refresh token provided');
      }
      
      await AsyncStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
      return true;
    } catch (error) {
      console.error('Error storing refresh token:', error);
      return false;
    }
  }

  static async getRefreshToken(): Promise<string | null> {
    try {
      const refreshToken = await AsyncStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
      return refreshToken;
    } catch (error) {
      console.error('Error retrieving refresh token:', error);
      return null;
    }
  }

  static async setUserData(userData: object): Promise<boolean> {
    try {
      if (!userData || typeof userData !== 'object') {
        throw new Error('Invalid user data provided');
      }
      
      const serializedData = JSON.stringify(userData);
      await AsyncStorage.setItem(STORAGE_KEYS.USER_DATA, serializedData);
      return true;
    } catch (error) {
      console.error('Error storing user data:', error);
      return false;
    }
  }

  static async getUserData(): Promise<object | null> {
    try {
      const userData = await AsyncStorage.getItem(STORAGE_KEYS.USER_DATA);
      return userData ? JSON.parse(userData) : null;
    } catch (error) {
      console.error('Error retrieving user data:', error);
      return null;
    }
  }

  static async clearAuthData(): Promise<boolean> {
    try {
      await AsyncStorage.multiRemove([
        STORAGE_KEYS.AUTH_TOKEN,
        STORAGE_KEYS.REFRESH_TOKEN,
        STORAGE_KEYS.USER_DATA,
      ]);
      return true;
    } catch (error) {
      console.error('Error clearing auth data:', error);
      return false;
    }
  }

  static async isTokenValid(): Promise<boolean> {
    try {
      const token = await this.getToken();
      if (!token) return false;
      
      // Aquí puedes agregar validación adicional del token
      // como verificar expiración, formato, etc.
      return token.length > 0;
    } catch (error) {
      console.error('Error validating token:', error);
      return false;
    }
  }
}

export default SecureStorage;
