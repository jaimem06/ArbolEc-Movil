import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEYS = {
  TOKEN: 'userToken',
  USER_DATA: 'userData',
  OFFLINE_MAP_VERSION: 'offlineMap_lastDownloaded',
};

export interface UserData {
  nombre: string;
  apellido: string;
  email: string;
  celular: string | null;
  estado_solicitud: string;
  foto: string | null;
  idTipoSolicitado: string;
}

export const StorageService = {
  // Token
  async saveToken(token: string): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, token);
  },

  async getToken(): Promise<string | null> {
    return await AsyncStorage.getItem(STORAGE_KEYS.TOKEN);
  },

  async removeToken(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.TOKEN);
  },

  // User Data
  async saveUserData(userData: UserData): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(userData));
  },

  async getUserData(): Promise<UserData | null> {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.USER_DATA);
    return data ? JSON.parse(data) : null;
  },

  async removeUserData(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.USER_DATA);
  },

  // Offline map version
  async getOfflineMapVersion(): Promise<string | null> {
    return await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_MAP_VERSION);
  },

  async saveOfflineMapVersion(version: string): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.OFFLINE_MAP_VERSION, version);
  },

  // Clear all
  async clearAll(): Promise<void> {
    await AsyncStorage.multiRemove([STORAGE_KEYS.TOKEN, STORAGE_KEYS.USER_DATA]);
  },
};
