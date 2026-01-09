import React, { useEffect } from 'react';
import { ImageBackground, StyleSheet, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@navigation/AppNavigator';
import { StorageService } from '@utils/storage';
import { verifyToken } from '@modules/auth/data/authService';
import { colors } from '@styles/theme';

const backgroundImage = require('@assets/backgrounds/screen_splash.png');

export default function SplashScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  useEffect(() => {
    const checkAuthAndNavigate = async () => {
      try {
        // Esperar mínimo 2 segundos para mostrar el splash
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Verificar si existe un token guardado
        const token = await StorageService.getToken();

        if (token) {
          // Verificar el token con el servidor
          const verifyResponse = await verifyToken(token);
          if (verifyResponse.auth) {
            // Token válido, ir al drawer
            console.log(verifyResponse.isOffline ? 'Token validado offline' : 'Token validado online');
            navigation.replace('AppDrawer', { screen: 'Inicio' });
          } else {
            // Token inválido o expirado, limpiar storage y mandar a login
            await StorageService.clearAll();
            navigation.replace('MainTabs', { screen: 'Login' });
          }
        } else {
          // No hay token, ir a las tabs (login/mapa público)
          navigation.replace('MainTabs', { screen: 'Map' });
        }
      } catch (error) {
        console.error('Error checking authentication:', error);
        // En caso de error, limpiar storage y ir a login por seguridad
        await StorageService.clearAll();
        navigation.replace('MainTabs', { screen: 'Login' });
      }
    };

    checkAuthAndNavigate();
  }, [navigation]);

  return (
    <ImageBackground source={backgroundImage} style={styles.container} resizeMode="cover">
      <ActivityIndicator
        size="large"
        color={colors.primary.green}
        style={styles.loader}
      />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  loader: {
    marginBottom: 80,
  },
});