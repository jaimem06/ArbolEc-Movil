import React, { useState, useEffect } from 'react';
import { TouchableOpacity, View, Dimensions } from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { styles } from './GeolocationButtonStyles';
import { scale } from '@styles/utils';
import { WarningAlert, ErrorAlert, ConfirmationAlert } from '@components/Alerts';

interface GeolocationButtonProps {
  onLocationReceived: (coordinates: [number, number]) => void;
  style?: any;
  buttonStyle?: any;
  iconColor?: string;
  iconSize?: number;
}

const GeolocationButton = React.memo(({
  onLocationReceived,
  style,
  buttonStyle,
  iconColor = colors.primary.green,
  iconSize
}: GeolocationButtonProps) => {
  const [locationPermission, setLocationPermission] = useState<boolean>(false);
  const [screenData, setScreenData] = useState(Dimensions.get('window'));

  // Estados para alertas
  const [permissionAlert, setPermissionAlert] = useState(false);
  const [locationErrorAlert, setLocationErrorAlert] = useState(false);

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
      setPermissionAlert(true);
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
      setLocationErrorAlert(true);
    }
  };

  const isTablet = screenData.width >= 768;
  const finalIconSize = iconSize || (isTablet ? 28 : 22);

  return (
    <View style={[
      styles.fabContainer,
      isTablet && styles.fabContainerTablet,
      style
    ]}>
      <TouchableOpacity
        style={[
          styles.fabButton,
          isTablet && styles.fabButtonTablet,
          buttonStyle
        ]}
        onPress={getCurrentLocation}
        activeOpacity={0.8}
      >
        <Ionicons
          name="location"
          size={finalIconSize}
          color={iconColor}
        />
      </TouchableOpacity>

      {/* Alertas */}
      <ConfirmationAlert
        visible={permissionAlert}
        title="Permiso requerido"
        message="Necesitamos acceso a la ubicación para mostrar tu posición"
        onCancel={() => setPermissionAlert(false)}
        onConfirm={() => {
          setPermissionAlert(false);
          requestLocationPermission();
        }}
        cancelText="Cancelar"
        confirmText="Configurar"
        variant="warning"
      />

      <ErrorAlert
        visible={locationErrorAlert}
        title="Error"
        message="No se pudo obtener la ubicación actual"
        onClose={() => setLocationErrorAlert(false)}
      />
    </View>
  );  
});

export default GeolocationButton;
