import React from 'react';
import { TouchableOpacity, ViewStyle, StyleProp, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { mapMeasureStyles as styles } from './MapMeasure.styles';
import {
  MAP_FAB_SLOT,
  getMapFabMetrics,
  getMapFabSizeStyle,
  getMapFabSlotStyle,
  useMapFabInsets,
} from '@components/MapComponent/mapFabLayout';

interface MeasureToggleButtonProps {
  active: boolean;
  onPress: () => void;
  /** Override de posición por mapa (p. ej. para librar el bottom-sheet del modal). */
  style?: StyleProp<ViewStyle>;
}

/**
 * FAB para activar/desactivar el modo medición. Solo se muestra en mapas
 * completos (nunca en minimapas). Por defecto ocupa el slot `measure` de la columna de FAB,
 * encima de `GeolocationButton`, con su mismo tamaño y borde.
 */
export default function MeasureToggleButton({
  active,
  onPress,
  style,
}: MeasureToggleButtonProps) {
  const { width } = useWindowDimensions();
  const fabInsets = useMapFabInsets();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel="Medir distancia"
      style={[
        styles.toggleButton,
        getMapFabSlotStyle(MAP_FAB_SLOT.measure, width, fabInsets),
        getMapFabSizeStyle(width),
        active && styles.toggleButtonActive,
        style,
      ]}
    >
      <MaterialCommunityIcons
        name="ruler"
        size={getMapFabMetrics(width).iconSize}
        color={active ? colors.primary.dark : colors.primary.white}
      />
    </TouchableOpacity>
  );
}
