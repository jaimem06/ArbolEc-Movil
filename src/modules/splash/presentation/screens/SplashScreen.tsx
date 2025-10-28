import React, { useEffect } from 'react';
import { View, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@navigation/AppNavigator';
import { StorageService } from '@utils/storage';
import { colors } from '@styles/theme';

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
          // Si hay token, verificar que también existan los datos del usuario
          const userData = await StorageService.getUserData();
          
          if (userData) {
            // Usuario autenticado, ir al drawer
            navigation.replace('AppDrawer', { screen: 'Inicio' });
          } else {
            // Hay token pero no datos de usuario (caso extraño), limpiar y mandar a login
            await StorageService.clearAll();
            navigation.replace('MainTabs', { screen: 'Login' });
          }
        } else {
          // No hay token, ir a las tabs (login/mapa público)
          navigation.replace('MainTabs', { screen: 'Map' });
        }
      } catch (error) {
        console.error('Error checking authentication:', error);
        // En caso de error, ir a las tabs por seguridad
        navigation.replace('MainTabs', { screen: 'Map' });
      }
    };

    checkAuthAndNavigate();
  }, [navigation]);

  return (
    <View style={styles.container}>
      {/* <Video
        source={require('@assets/splash.mp4')}
        style={styles.video}
        isMuted
        shouldPlay
        isLooping
        resizeMode={ResizeMode.COVER}
      /> */}
      <Image source={require('@assets/logo-arbol-ec.png')} style={styles.logo} />
      <ActivityIndicator 
        size="large" 
        color={colors.primary.green} 
        style={styles.loader}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    alignItems: 'center', 
    justifyContent: 'center',
    backgroundColor: colors.primary.dark,
  },
  logo: { 
    width: 200, 
    height: 200, 
    resizeMode: 'contain',
  },
  loader: {
    marginTop: 20,
  },
  /* video: {
    ...StyleSheet.absoluteFillObject,
  }, */
});