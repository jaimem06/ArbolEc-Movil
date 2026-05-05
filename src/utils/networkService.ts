import NetInfo from '@react-native-community/netinfo';

/**
 * Verifica si hay conexión a internet
 * @returns true si hay conexión, false en caso contrario
 */
export const hasInternetConnection = async (): Promise<boolean> => {
  try {
    const state = await NetInfo.fetch();
    return Boolean(state.isConnected) && state.isInternetReachable !== false;
  } catch (error) {
    console.error('Error al verificar la conexión a internet:', error);
    return false;
  }
};
