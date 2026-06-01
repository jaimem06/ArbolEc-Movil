import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet, LayoutChangeEvent, Keyboard, Animated, PanResponder, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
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

const SliderInput = React.memo(({
  value,
  onChange,
  placeholder,
  min,
  max,
  step = 1,
  sensitivity = 1,
}: SliderInputProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const { isTablet } = useScreenDimensions();

  const [localValue, setLocalValue] = useState(value);
  const [trackWidthState, setTrackWidthState] = useState(0);
  const isDragging = useRef(false);

  const sliderHeight = isTablet ? 46 : TRACK_HEIGHT;
  const thumbSize = sliderHeight;
  const textPadding = isTablet ? 18 : TEXT_PADDING;
  const thumbHitSlop = isTablet ? 16 : THUMB_HIT_SLOP;

  const position = useRef(new Animated.Value(0)).current;
  const textRef = useRef<TextInput>(null);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const shadowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isDragging.current) {
      setLocalValue(value);
    }
  }, [value]);

  useEffect(() => {
    if (!isEditing) return;
    const keyboardHideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      requestAnimationFrame(() => setIsEditing(false));
    });
    return () => keyboardHideSubscription.remove();
  }, [isEditing]);

  const parseNumericValue = useCallback((rawValue: string) => {
    const normalized = rawValue.replace(',', '.');
    const parsed = parseFloat(normalized);
    return Number.isNaN(parsed) ? min : parsed;
  }, [min]);

  const valueToPos = useCallback((val: number, currentWidth: number) => {
    const effectiveW = Math.max(0, currentWidth - thumbSize);
    if (effectiveW <= 0 || max === min) return 0;
    const clamped = Math.max(min, Math.min(max, val));
    return ((clamped - min) / (max - min)) * effectiveW;
  }, [min, max, thumbSize]);

  const posToValue = useCallback((pos: number, currentWidth: number) => {
    const effectiveW = Math.max(0, currentWidth - thumbSize);
    if (effectiveW <= 0) return min;
    const pct = Math.max(0, Math.min(1, pos / effectiveW));
    const raw = min + pct * (max - min);
    const stepped = Math.round(raw / step) * step;
    const clamped = Math.max(min, Math.min(max, stepped));
    const decimals = step.toString().split('.')[1]?.length ?? 0;
    return parseFloat(clamped.toFixed(decimals));
  }, [min, max, step, thumbSize]);

  useEffect(() => {
    if (trackWidthState <= 0 || isDragging.current) return;
    const numericValue = parseNumericValue(value);
    const targetPos = valueToPos(numericValue, trackWidthState);
    position.setValue(targetPos);
  }, [value, trackWidthState, parseNumericValue, valueToPos]);

  const updateLocalUI = useCallback((newPos: number) => {
    const newVal = posToValue(newPos, trackWidthState);
    setLocalValue(String(newVal));
  }, [posToValue, trackWidthState]);

  const finalizeDrag = useCallback((newPos: number) => {
    const finalVal = posToValue(newPos, trackWidthState);
    const strVal = String(finalVal);
    setLocalValue(strVal);
    onChange(strVal);
    Haptics.selectionAsync();
    Animated.spring(position, {
      toValue: valueToPos(finalVal, trackWidthState),
      useNativeDriver: false,
      friction: 8,
      tension: 40
    }).start();
  }, [posToValue, trackWidthState, onChange, valueToPos]);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setTrackWidthState(w);
  }, []);

  const trackWidthRef = useRef(0);
  useEffect(() => {
    trackWidthRef.current = trackWidthState;
  }, [trackWidthState]);

  const panResponder = useMemo(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        isDragging.current = true;
        position.setOffset((position as any)._value);
        position.setValue(0);
        Haptics.selectionAsync();
        Animated.parallel([
          Animated.spring(scaleAnim, { toValue: 1.15, useNativeDriver: false }),
          Animated.spring(shadowAnim, { toValue: 0.3, useNativeDriver: false })
        ]).start();
      },
      onPanResponderMove: (e, gestureState) => {
        const currentWidth = trackWidthRef.current;
        const effectiveW = Math.max(0, currentWidth - thumbSize);
        let newPos = (position as any)._offset + gestureState.dx * sensitivity;
        newPos = Math.max(0, Math.min(effectiveW, newPos));
        position.setValue(newPos - (position as any)._offset);
        
        const newVal = posToValue(newPos, currentWidth);
        if (textRef.current) {
          textRef.current.setNativeProps({ text: String(newVal) });
        }
      },
      onPanResponderRelease: () => {
        isDragging.current = false;
        position.flattenOffset();
        Animated.parallel([
          Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: false }),
          Animated.spring(shadowAnim, { toValue: 0, useNativeDriver: false })
        ]).start();
        
        const currentWidth = trackWidthRef.current;
        const finalVal = posToValue((position as any)._value, currentWidth);
        const strVal = String(finalVal);
        setLocalValue(strVal);
        onChange(strVal);
        Haptics.selectionAsync();
        Animated.spring(position, {
          toValue: valueToPos(finalVal, currentWidth),
          useNativeDriver: false,
          friction: 8,
          tension: 40
        }).start();
      }
    }),
    [thumbSize, sensitivity, posToValue, onChange, valueToPos]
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
          
          <Animated.View style={[styles.trackFill, { height: sliderHeight, borderRadius: sliderHeight / 2, width: Animated.add(position, thumbSize) as any }]} />
          
          <TextInput
            ref={textRef}
            style={[styles.valueText, isTablet && styles.valueTextTablet, { right: textPadding, color: colors.primary.green, padding: 0, margin: 0, borderTopWidth: 0, borderBottomWidth: 0 }]}
            pointerEvents="none"
            editable={false}
            defaultValue={localValue || String(min)}
          />

          <Animated.View
            {...panResponder.panHandlers}
            style={[
              styles.thumb,
              { width: thumbSize, height: thumbSize, borderRadius: thumbSize / 2 },
              { transform: [{ translateX: position }, { scale: scaleAnim }], shadowOpacity: shadowAnim as any },
            ]}
            hitSlop={{ top: thumbHitSlop, bottom: thumbHitSlop, left: thumbHitSlop, right: thumbHitSlop }}
          />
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
});

export default SliderInput;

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
