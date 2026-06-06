import React, { useMemo } from 'react';
import { View, Text, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  createResponsiveStyles,
  getQuantityTreeIconSize,
  styles,
  type QuantityTreePlacement,
} from './QuantityTreeStyles';

interface QuantityTreeProps {
  count: number;
  placement?: QuantityTreePlacement;
}

const QuantityTree: React.FC<QuantityTreeProps> = ({ count, placement = 'default' }) => {
  const { width } = useWindowDimensions();
  const responsiveStyles = useMemo(
    () => createResponsiveStyles(width, placement),
    [placement, width],
  );
  const iconSize = useMemo(() => getQuantityTreeIconSize(width), [width]);

  return (
    <View style={[styles.container, responsiveStyles.container]}>
      <View style={styles.content}>
        <MaterialCommunityIcons 
          name="tree" 
          size={iconSize}
          color="#A0E67E" 
          style={[styles.icon, responsiveStyles.icon]}
        />
        <Text style={[styles.text, responsiveStyles.text]} numberOfLines={1}>
          {count} Árboles Registrados
        </Text>
      </View>
    </View>
  );
};

export default QuantityTree;
