import React from 'react';
import { View } from 'react-native';
import { mapMeasureStyles as styles } from './MapMeasure.styles';

/**
 * Mira central (= punto de captura B) para mapas de inventario en modo medición.
 * Overlay no interactivo centrado sobre el mapa. En `MapModal` ya existe una mira
 * nativa, así que ahí no se usa este componente.
 */
export default function MeasureCrosshair() {
  return (
    <View style={styles.crosshairContainer} pointerEvents="none">
      <View style={styles.crosshairVertical} />
      <View style={styles.crosshairHorizontal} />
      <View style={styles.crosshairRing} />
    </View>
  );
}
