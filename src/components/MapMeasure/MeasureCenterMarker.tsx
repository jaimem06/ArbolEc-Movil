import React from 'react';
import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { mapMeasureStyles as styles, CENTER_PIN_SIZE } from './MapMeasure.styles';

/**
 * Marcador del punto de centrar (fase de mira): pin anclado al centro de la pantalla que
 * marca la coordenada que "Fijar" va a capturar.
 *
 * Se reposiciona desplazando el mapa: el pin no se mueve en pantalla, se mueve el terreno
 * bajo él. La punta del pin coincide con el centro exacto de la cámara — de ahí el
 * desplazamiento vertical de medio glifo — y el punto fino la marca con precisión.
 *
 * Overlay no interactivo: los toques deben llegar al mapa (para tocar árboles).
 */
export default function MeasureCenterMarker() {
  return (
    <View style={styles.centerMarkerContainer} pointerEvents="none">
      <View style={styles.centerMarkerPin}>
        <MaterialCommunityIcons
          name="map-marker"
          size={CENTER_PIN_SIZE}
          color={colors.measure.capture}
        />
      </View>
      <View style={styles.centerMarkerDot} />
    </View>
  );
}
