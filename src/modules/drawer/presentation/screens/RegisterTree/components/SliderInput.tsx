import React, { useState, useCallback, useEffect } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet, LayoutChangeEvent, Keyboard } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, globalTextStyles, typography } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

interface SliderInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  min: number;
  max: number;
  step?: number;
  sensitivity?: number;
}

const TRACK_HEIGHT = 36;
const THUMB_HIT_SLOP = 12;
const DEAD_ZONE = 6;
const TEXT_PADDING = 14;

const springConfig = { damping: 20, stiffness: 200, mass: 0.6 };

export default function SliderInput({
  value,
  onChange,
  placeholder,
  min,
  max,
  step = 1,
  sensitivity = 1,
}: SliderInputProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [measuredTrackWidth, setMeasuredTrackWidth] = useState(0);
  const { isTablet } = useScreenDimensions();

  const sliderHeight = isTablet ? 46 : TRACK_HEIGHT;
  const thumbSize = sliderHeight;
  const textPadding = isTablet ? 18 : TEXT_PADDING;
  const thumbHitSlop = isTablet ? 16 : THUMB_HIT_SLOP;

  useEffect(() => {
    if (!isEditing) return;

    const keyboardHideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      requestAnimationFrame(() => {
        setIsEditing((prev) => (prev ? false : prev));
      });
    });

    return () => {
      keyboardHideSubscription.remove();
    };
  }, [isEditing]);

  const trackWidth = useSharedValue(0);
  const position = useSharedValue(0);
  const isActive = useSharedValue(false);
  const startX = useSharedValue(0);
  const lastStep = useSharedValue(0);

  const parseNumericValue = useCallback(
    (rawValue: string) => {
      const normalized = rawValue.replace(',', '.');
      const parsed = parseFloat(normalized);
      return Number.isNaN(parsed) ? min : parsed;
    },
    [min],
  );

  const valueToPosition = useCallback(
    (val: number, width: number) => {
      if (width <= 0 || max === min) return 0;
      const clamped = Math.max(min, Math.min(max, val));
      const effectiveWidth = Math.max(0, width - thumbSize);
      if (effectiveWidth === 0) return 0;
      return ((clamped - min) / (max - min)) * effectiveWidth;
    },
    [min, max, thumbSize],
  );

  const effectiveTrack = () => {
    'worklet';
    return trackWidth.value - thumbSize;
  };

  const valueToPos = (val: number) => {
    'worklet';
    if (trackWidth.value === 0) return 0;
    const clamped = Math.max(min, Math.min(max, val));
    return ((clamped - min) / (max - min)) * effectiveTrack();
  };

  const posToValue = (pos: number) => {
    'worklet';
    if (trackWidth.value === 0) return min;
    const pct = Math.max(0, Math.min(1, pos / effectiveTrack()));
    const raw = min + pct * (max - min);
    const stepped = Math.round(raw / step) * step;
    const clamped = Math.max(min, Math.min(max, stepped));
    const decimals = step.toString().split('.')[1]?.length ?? 0;
    return parseFloat(clamped.toFixed(decimals));
  };

  const triggerHaptic = useCallback(() => {
    Haptics.selectionAsync();
  }, []);

  useEffect(() => {
    if (measuredTrackWidth <= 0 || isActive.value) return;
    const numericValue = parseNumericValue(value);
    position.value = withSpring(
      valueToPosition(numericValue, measuredTrackWidth),
      springConfig,
    );
  }, [value, measuredTrackWidth, parseNumericValue, valueToPosition]);

  const panGesture = Gesture.Pan()
    .maxPointers(1)
    .activeOffsetX([-DEAD_ZONE, DEAD_ZONE])
    .failOffsetY([-10, 10])
    .onStart(() => {
      'worklet';
      startX.value = position.value;
      isActive.value = true;
      lastStep.value = posToValue(position.value);
    })
    .onUpdate((e) => {
      'worklet';
      const newPos = Math.max(
        0,
        Math.min(effectiveTrack(), startX.value + e.translationX * sensitivity),
      );
      position.value = newPos;
      const current = posToValue(newPos);
      if (current !== lastStep.value) {
        lastStep.value = current;
        runOnJS(triggerHaptic)();
        runOnJS(onChange)(String(current));
      }
    })
    .onEnd(() => {
      'worklet';
      const final = posToValue(position.value);
      runOnJS(onChange)(String(final));
      isActive.value = false;
    });

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: position.value },
      { scale: withSpring(isActive.value ? 1.12 : 1, springConfig) },
    ],
    shadowOpacity: withSpring(isActive.value ? 0.3 : 0, springConfig),
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: position.value + thumbSize,
  }));

  const valueTextStyle = useAnimatedStyle(() => {
    const mid = effectiveTrack() / 6; // Adjust text position based on thumb location
    const thumbOnRight = position.value > mid;
    const color = thumbOnRight ? colors.primary.medium : colors.primary.green;

    return {
      left: thumbOnRight ? textPadding : position.value + thumbSize + textPadding,
      right: thumbOnRight
        ? effectiveTrack() - position.value + textPadding
        : textPadding,
      textAlign: thumbOnRight ? 'left' : 'right',
      color,
    };
  });

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      setMeasuredTrackWidth(w);
      trackWidth.value = w;
      const num = parseNumericValue(value);
      position.value = valueToPosition(num, w);
    },
    [value, parseNumericValue, valueToPosition],
  );

  return (
    <View style={styles.wrapper}>
      {isEditing ? (
        <TextInput
          style={[styles.input, isTablet && styles.inputTablet, { height: sliderHeight }]}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.text.secondary}
          keyboardType="numeric"
          autoFocus
          onBlur={() => setIsEditing(false)}
          returnKeyType="done"
          onSubmitEditing={() => setIsEditing(false)}
        />
      ) : (
        <View style={styles.sliderContainer} onLayout={handleLayout}>
          <View style={[styles.track, { height: sliderHeight, borderRadius: sliderHeight / 2 }]} />

          <Animated.View style={[styles.trackFill, fillStyle, { height: sliderHeight, borderRadius: sliderHeight / 2 }]} />

          <Animated.Text
            style={[styles.valueText, isTablet && styles.valueTextTablet, valueTextStyle]}
            numberOfLines={1}
            pointerEvents="none"
          >
            {value || String(min)}
          </Animated.Text>

          <GestureDetector gesture={panGesture}>
            <Animated.View
              style={[
                styles.thumb,
                {
                  width: thumbSize,
                  height: thumbSize,
                  borderRadius: thumbSize / 2,
                },
                thumbStyle,
              ]}
              hitSlop={{
                top: thumbHitSlop,
                bottom: thumbHitSlop,
                left: thumbHitSlop,
                right: thumbHitSlop,
              }}
            />
          </GestureDetector>
        </View>
      )}

      <TouchableOpacity
        onPress={() => setIsEditing((v) => !v)}
        style={[styles.iconButton, isTablet && styles.iconButtonTablet]}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <MaterialIcons
          name={isEditing ? 'tune' : 'keyboard'}
          size={isTablet ? 28 : 20}
          color={colors.primary.green}
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sliderContainer: {
    flex: 1,
    height: TRACK_HEIGHT,
    justifyContent: 'center',
  },
  track: {
    backgroundColor: colors.border.medium,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    width: '100%',
    position: 'absolute',
  },
  trackFill: {
    backgroundColor: colors.primary.green,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    position: 'absolute',
  },
  valueText: {
    position: 'absolute',
    fontWeight: '700',
    fontSize: typography.fontSize.base,
    zIndex: 2,
  },
  valueTextTablet: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
  },
  thumb: {
    backgroundColor: colors.primary.green,
    position: 'absolute',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 6,
    elevation: 4,
    zIndex: 3,
  },
  input: {
    ...globalTextStyles.bodyMedium,
    flex: 1,
    color: colors.text.dark,
    fontWeight: '600',
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 0,
    textAlignVertical: 'center',
    height: TRACK_HEIGHT,
  },
  inputTablet: {
    fontSize: typography.fontSize.sm,
    lineHeight: typography.fontSize.xl,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  iconButton: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 36,
    height: 36,
  },
  iconButtonTablet: {
    width: 48,
    height: 48,
  },
});
