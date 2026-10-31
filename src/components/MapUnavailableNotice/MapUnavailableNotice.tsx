import React, { useMemo } from 'react';
import { View, Text, useWindowDimensions, StyleProp, ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { createMapUnavailableNoticeStyles, MAP_UNAVAILABLE_TABLET_MIN_SIDE } from './MapUnavailableNotice.styles';

const PHONE_ICON_SIZE = 32;
const TABLET_ICON_SIZE = 40;

interface MapUnavailableNoticeProps {
  style?: StyleProp<ViewStyle>;
}

/**
 * Ocupa el lugar del mapa cuando esta versión no trae el token público de Mapbox
 * (`isMapboxAvailable` de `@config/mapbox`): sin token, montar un MapView cerraría la app.
 */
export default function MapUnavailableNotice({ style }: MapUnavailableNoticeProps) {
  const { width, height } = useWindowDimensions();
  const isTablet = Math.min(width, height) >= MAP_UNAVAILABLE_TABLET_MIN_SIDE;
  const styles = useMemo(() => createMapUnavailableNoticeStyles(isTablet), [isTablet]);

  return (
    <View style={[styles.container, style]}>
      <View style={styles.card} accessibilityRole="alert">
        <MaterialIcons
          name="layers-clear"
          size={isTablet ? TABLET_ICON_SIZE : PHONE_ICON_SIZE}
          color={colors.status.warning}
        />
        <Text style={styles.title}>Mapa no disponible</Text>
        <Text style={styles.message}>
          Esta versión de la app no tiene configurado el acceso a Mapbox. El registro y la sincronización
          siguen funcionando.
        </Text>
      </View>
    </View>
  );
}
