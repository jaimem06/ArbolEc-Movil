import React, { useRef, useEffect } from 'react';
import { View, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';

interface Props {
  value: boolean;
  onValueChange: (value: boolean) => void;
  activeIcon?: string;
  inactiveIcon?: string;
  activeColor?: string;
  inactiveColor?: string;
  iconFamily?: 'MaterialIcons' | 'MaterialCommunityIcons';
}

const CustomToggle = React.memo(({ value, onValueChange, activeIcon, inactiveIcon, activeColor, inactiveColor, iconFamily }: Props) => {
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

  const IconComp: any = iconFamily === 'MaterialCommunityIcons' ? MaterialCommunityIcons : MaterialIcons;

  return (
    <TouchableOpacity activeOpacity={0.8} onPress={() => onValueChange(!value)}>
      <View style={[s.track, { backgroundColor: value ? (activeColor ? activeColor + '40' : 'rgba(76, 175, 80, 0.25)') : (inactiveColor ? inactiveColor + '40' : 'rgba(200, 200, 200, 0.3)') }]}>
        <Animated.View style={[
          s.thumb,
          {
            transform: [{ translateX: thumbX }],
            backgroundColor: value ? (activeColor || colors.status.success) : (inactiveColor || '#999')
          }
        ]}>
          <IconComp
            name={value ? (activeIcon || 'sync') : (inactiveIcon || 'sync-disabled')}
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
