import NetInfo from '@react-native-community/netinfo';
import { NativeModules } from 'react-native';
import { NetworkInfo } from 'react-native-network-info';
import * as Network from 'expo-network';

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

/**
 * Obtiene la dirección IP local del dispositivo de forma robusta.
 * Intenta usar react-native-network-info (mejor para Hotspots) y cae a expo-network si falla.
 * @returns Dirección IP o null si no se pudo detectar
 */
export const getLocalIpAddress = async (): Promise<string | null> => {
  let ip: string | null = null;

  try {
    // 1. Intentar con react-native-network-info
    // Verificamos si el módulo nativo existe antes de llamar para evitar el crash reportado
    const hasNativeModule = !!NativeModules.RNNetworkInfo;
    
    if (hasNativeModule) {
      ip = await NetworkInfo.getIPV4Address();
      if (ip && ip !== '0.0.0.0') {
        console.log('[NetworkService] IP obtenida vía NetworkInfo:', ip);
        return ip;
      }
    } else {
      console.warn('[NetworkService] NetworkInfo native module no detectado, usando fallback.');
    }
  } catch (error) {
    console.warn('[NetworkService] Error en NetworkInfo (posible falta de link nativo):', error);
  }

  try {
    // 2. Fallback a expo-network (funciona bien en WiFi estándar)
    ip = await Network.getIpAddressAsync();
    if (ip && ip !== '0.0.0.0') {
      console.log('[NetworkService] IP obtenida vía Expo Network:', ip);
      return ip;
    }
  } catch (error) {
    console.error('[NetworkService] Fallback de Expo Network falló:', error);
  }

  return null;
};
