import React from 'react';
import { View, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { styles } from './QuantityTreeStyles';

interface QuantityTreeProps {
  count: number;
}

const QuantityTree = React.memo(({ count }: QuantityTreeProps) => {
  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <MaterialCommunityIcons 
          name="tree" 
          size={20} 
          color="#A0E67E" 
          style={styles.icon}
        />
        <Text style={styles.text}>
          {count} Árboles Registrados
        </Text>
      </View>
    </View>
  );
});

export default QuantityTree;