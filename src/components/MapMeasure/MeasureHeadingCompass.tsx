import React from 'react';
import { View, Text } from 'react-native';
import { moderateScale } from '@styles/scaling';
import { formatBearing } from '@utils/distanceUtils';
import MeasureCompass from './MeasureCompass';
import { mapMeasureStyles as styles } from './MapMeasure.styles';

interface MeasureHeadingCompassProps {
  /** Rumbo físico del dispositivo (0..360) o `null` (sin permiso / sin magnetómetro). */
  heading: number | null;
  size?: number;
}

/**
 * Brújula global de rumbo del dispositivo: dial estilo iOS + lectura compacta ("NE 42°"),
 * autocontenida y sin `MarkerView` (a diferencia de la vieja brújula por-punto). El llamador la
 * posiciona: en inventario como overlay arriba-derecha; en registro dentro del panel inferior.
 *
 * Si `heading` es `null`, el dial degrada a norte-arriba estático y la lectura muestra "—".
 */
export default function MeasureHeadingCompass({
  heading,
  size = moderateScale(52),
}: MeasureHeadingCompassProps) {
  const hasHeading = heading != null && Number.isFinite(heading);
  return (
    <View style={styles.headingCompass} pointerEvents="none">
      <MeasureCompass heading={heading} size={size} centered={false} />
      <View style={styles.headingCompassReadout}>
        <Text style={styles.headingCompassText} allowFontScaling={false}>
          {hasHeading ? formatBearing(heading as number) : '—'}
        </Text>
      </View>
    </View>
  );
}
