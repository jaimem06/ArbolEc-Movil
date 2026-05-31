import React, { useRef, useEffect } from 'react';
import { View, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';

interface Props {
  value: boolean;
  onValueChange: (value: boolean) => void;
}

const CustomToggle = React.memo(({ value, onValueChange }: Props) => {
  const slideAnim = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: value ? 1 : 0,
      friction: 6,
      tension: 80,
      useNativeDriver: true
    }).start();
  }, [value]);

  const thumbX = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 26]
  });

  return (
    <TouchableOpacity activeOpacity={0.8} onPress={() => onValueChange(!value)}>
      <View style={[s.track, { backgroundColor: value ? 'rgba(76, 175, 80, 0.25)' : 'rgba(200, 200, 200, 0.3)' }]}>
        <Animated.View style={[
          s.thumb,
          {
            transform: [{ translateX: thumbX }],
            backgroundColor: value ? colors.status.success : '#999'
          }
        ]}>
          <MaterialIcons
            name={value ? 'sync' : 'sync-disabled'}
            size={14}
            color="#fff"
          />
        </Animated.View>
      </View>
    </TouchableOpacity>
  );
});

const s = StyleSheet.create({
  track: {
    width: 52,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(0, 0, 0, 0.08)',
  },
  thumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
  },
});

export default CustomToggle;
