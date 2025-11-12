import React, { useState, useEffect } from 'react';
import { TouchableOpacity, Alert, View, Dimensions } from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { styles } from './GeolocationButtonStyles';
import { scale } from '@styles/utils';

interface GeolocationButtonProps {
  onLocationReceived: (coordinates: [number, number]) => void;
  style?: any;
}

const GeolocationButton: React.FC<GeolocationButtonProps> = ({ onLocationReceived, style }) => {
  const [locationPermission, setLocationPermission] = useState<boolean>(false);
  const [screenData, setScreenData] = useState(Dimensions.get('window'));

  useEffect(() => {
    const onChange = (result: { window: any }) => {
      setScreenData(result.window);
    };
    const subscription = Dimensions.addEventListener('change', onChange);
    return () => subscription?.remove();
  }, []);

  useEffect(() => {
    requestLocationPermission();
  }, []);

  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setLocationPermission(status === 'granted');
    } catch (error) {
      console.error('Error requesting location permission:', error);
    }
  };

  const getCurrentLocation = async () => {
    if (!locationPermission) {
      Alert.alert(
        'Permiso requerido',
        'Necesitamos acceso a la ubicación para mostrar tu posición',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Configurar', onPress: requestLocationPermission }
        ]
      );
      return;
    }

    try {
      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const coordinates: [number, number] = [
        currentLocation.coords.longitude,
        currentLocation.coords.latitude
      ];
      onLocationReceived(coordinates);
    } catch (error) {
      Alert.alert('Error', 'No se pudo obtener la ubicación actual');
    }
  };

  const isTablet = screenData.width >= 768;

  return (
    <View style={[
      styles.fabContainer,
      isTablet && styles.fabContainerTablet,
      style
    ]}>
      <TouchableOpacity
        style={[styles.fabButton, isTablet && styles.fabButtonTablet]}
        onPress={getCurrentLocation}
        activeOpacity={0.8}
      >
        <Ionicons
          name="location"
          size={isTablet ? 28 : 22}
          color={colors.primary.green}
        />
      </TouchableOpacity>
    </View>
  );
};

export default GeolocationButton;
