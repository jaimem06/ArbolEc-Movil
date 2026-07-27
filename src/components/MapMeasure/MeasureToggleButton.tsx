import React from 'react';
import { TouchableOpacity, ViewStyle, StyleProp } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { mapMeasureStyles as styles } from './MapMeasure.styles';

interface MeasureToggleButtonProps {
  active: boolean;
  onPress: () => void;
  /** Override de posición por mapa (p. ej. para librar el bottom-sheet del modal). */
  style?: StyleProp<ViewStyle>;
}

/**
 * FAB para activar/desactivar el modo medición. Solo se muestra en mapas
 * completos (nunca en minimapas). Estilo alineado con `GeolocationButton`.
 */
export default function MeasureToggleButton({
  active,
  onPress,
  style,
}: MeasureToggleButtonProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel="Medir distancia"
      style={[styles.toggleButton, active && styles.toggleButtonActive, style]}
    >
      <MaterialCommunityIcons
        name="ruler"
        size={22}
        color={active ? colors.primary.dark : colors.primary.white}
      />
    </TouchableOpacity>
  );
}
