import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, LayoutChangeEvent, Keyboard, Animated, PanResponder } from 'react-native';
import * as Haptics from 'expo-haptics';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, globalTextStyles, typography, shadows } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

interface SliderInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  min: number;
  max: number;
  step?: number;
  sensitivity?: number;
  showPercentageScale?: boolean;
  enableTrackGesture?: boolean;
}

const TRACK_HEIGHT = 36;
const THUMB_HIT_SLOP = 12;
const TEXT_PADDING = 14;
const SCALE_MAJOR_STEP = 10;
const SCALE_MINOR_STEP = 5;

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

export default function SliderInput({
  value,
  onChange,
  placeholder,
  min,
  max,
  step = 1,
  sensitivity = 1,
  showPercentageScale = false,
  enableTrackGesture = false,
}: SliderInputProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [localValue, setLocalValue] = useState(value);
  const [measuredTrackWidth, setMeasuredTrackWidth] = useState(0);

  useEffect(() => {
    setLocalValue(value);
  }, [value]);
  
  const staticTextRef = useRef<TextInput>(null);
  const followingTextRef = useRef<TextInput>(null);
  const { isTablet } = useScreenDimensions();

  const sliderHeight = isTablet ? 46 : TRACK_HEIGHT;
  const thumbSize = sliderHeight;
  const textPadding = isTablet ? 18 : TEXT_PADDING;
  const thumbHitSlop = isTablet ? 16 : THUMB_HIT_SLOP;

  useEffect(() => {
    if (!isEditing) return;
    const keyboardHideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      requestAnimationFrame(() => {
        setIsEditing(false);
      });
    });
    return () => {
      keyboardHideSubscription.remove();
    };
  }, [isEditing]);

  const position = useRef(new Animated.Value(0)).current;
  const isActive = useRef(new Animated.Value(0)).current;
  const trackWidthRef = useRef(0);
  const lastEmittedValue = useRef<number | null>(null);

  const parseNumericValue = useCallback((rawValue: string) => {
    const normalized = rawValue.replace(',', '.');
    const parsed = parseFloat(normalized);
    return Number.isNaN(parsed) ? min : parsed;
  }, [min]);

  const effectiveTrack = useCallback(() => {
    return Math.max(0, trackWidthRef.current - thumbSize);
  }, [thumbSize]);

  const valueToPosition = useCallback((val: number, width: number) => {
    if (width <= 0 || max === min) return 0;
    const clamped = Math.max(min, Math.min(max, val));
    const eWidth = Math.max(0, width - thumbSize);
    if (eWidth === 0) return 0;
    return ((clamped - min) / (max - min)) * eWidth;
  }, [min, max, thumbSize]);

  const posToValue = useCallback((pos: number) => {
    const avail = effectiveTrack();
    if (avail === 0) return min;
    const pct = Math.max(0, Math.min(1, pos / avail));
    const raw = min + pct * (max - min);
    const stepped = Math.round(raw / step) * step;
    const clamped = Math.max(min, Math.min(max, stepped));
    const decimals = step.toString().split('.')[1]?.length ?? 0;
    return parseFloat(clamped.toFixed(decimals));
  }, [effectiveTrack, min, max, step]);

  const valueToPos = useCallback((val: number) => {
    const avail = effectiveTrack();
    if (avail === 0 || max === min) return 0;
    const clamped = Math.max(min, Math.min(max, val));
    return ((clamped - min) / (max - min)) * avail;
  }, [effectiveTrack, min, max]);

  const triggerHaptic = useCallback(() => {
    Haptics.selectionAsync();
  }, []);

  const scaleTicks = useMemo(() => Array.from({ length: Math.floor((max - min) / SCALE_MINOR_STEP) + 1 }, (_, index) => min + index * SCALE_MINOR_STEP), [min, max]);
  const scaleLabels = useMemo(() => Array.from({ length: Math.floor((max - min) / SCALE_MAJOR_STEP) + 1 }, (_, index) => min + index * SCALE_MAJOR_STEP), [min, max]);

  useEffect(() => {
    if (measuredTrackWidth <= 0 || (isActive as any)._value === 1) return;
    const numericValue = parseNumericValue(value);
    const dest = valueToPosition(numericValue, measuredTrackWidth);
    Animated.spring(position, {
      toValue: dest,
      useNativeDriver: false,
      friction: 6,
      tension: 40,
    }).start();
  }, [value, measuredTrackWidth, parseNumericValue, valueToPosition]);

  const setPositionFromTrackX = useCallback((trackX: number, animated = false) => {
    const nextPosition = Math.max(0, Math.min(effectiveTrack(), trackX - thumbSize / 2));
    const current = posToValue(nextPosition);
    const snappedPosition = valueToPos(current);

    if (animated) {
      Animated.spring(position, { toValue: snappedPosition, useNativeDriver: false, friction: 6, tension: 40 }).start();
    } else {
      position.setValue(snappedPosition);
    }

    if (current !== lastEmittedValue.current) {
      lastEmittedValue.current = current;
      triggerHaptic();
      staticTextRef.current?.setNativeProps({ text: String(current) });
      followingTextRef.current?.setNativeProps({ text: String(current) });
    }
  }, [effectiveTrack, thumbSize, posToValue, valueToPos, position, triggerHaptic]);

  const panResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e, gestureState) => {
      isActive.setValue(1);
      position.setOffset((position as any)._value);
      position.setValue(0);
      lastEmittedValue.current = posToValue((position as any)._value + (position as any)._offset);
    },
    onPanResponderMove: (e, gestureState) => {
      const currentOffset = (position as any)._offset;
      const proposedPos = currentOffset + gestureState.dx * sensitivity;
      const newPos = Math.max(0, Math.min(effectiveTrack(), proposedPos));
      position.setValue(newPos - currentOffset);

      const current = posToValue(newPos);
      if (current !== lastEmittedValue.current) {
        lastEmittedValue.current = current;
        triggerHaptic();
        staticTextRef.current?.setNativeProps({ text: String(current) });
        followingTextRef.current?.setNativeProps({ text: String(current) });
      }
    },
    onPanResponderRelease: () => {
      position.flattenOffset();
      isActive.setValue(0);
      const finalVal = posToValue((position as any)._value);
      const snappedPosition = valueToPos(finalVal);
      Animated.spring(position, { toValue: snappedPosition, useNativeDriver: false, friction: 6, tension: 40 }).start();
      setLocalValue(String(finalVal));
      onChange(String(finalVal));
    },
    onPanResponderTerminate: () => {
      position.flattenOffset();
      isActive.setValue(0);
    }
  })).current;

  const initialTrackX = useRef(0);

  const trackPanResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => {
      isActive.setValue(1);
      initialTrackX.current = e.nativeEvent.locationX;
      setPositionFromTrackX(initialTrackX.current);
    },
    onPanResponderMove: (e, gestureState) => {
      setPositionFromTrackX(initialTrackX.current + gestureState.dx);
    },
    onPanResponderRelease: () => {
      isActive.setValue(0);
      const finalVal = posToValue((position as any)._value);
      const snappedPosition = valueToPos(finalVal);
      Animated.spring(position, { toValue: snappedPosition, useNativeDriver: false, friction: 6, tension: 40 }).start();
      setLocalValue(String(finalVal));
      onChange(String(finalVal));
    },
    onPanResponderTerminate: () => {
      isActive.setValue(0);
    }
  })).current;

  const thumbStyle = {
    transform: [
      { translateX: position },
      {
        scale: isActive.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 1.15],
        }),
      },
    ],
    shadowOpacity: isActive.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 0.4],
    }),
    elevation: isActive.interpolate({
      inputRange: [0, 1],
      outputRange: [4, 8],
    }),
  };

  const fillStyle = {
    width: Animated.add(position, thumbSize),
  };

  const [midPoint, setMidPoint] = useState(10);

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      setMeasuredTrackWidth(w);
      trackWidthRef.current = w;
      setMidPoint(Math.max(10, (w - thumbSize) / 6));
      const num = parseNumericValue(value);
      position.setValue(valueToPosition(num, w));
    },
    [value, parseNumericValue, valueToPosition, thumbSize],
  );

  const staticTextOpacity = position.interpolate({
    inputRange: [0, midPoint, midPoint + 1],
    outputRange: [0, 0, 1],
    extrapolate: 'clamp',
  });

  const followingTextOpacity = position.interpolate({
    inputRange: [0, midPoint, midPoint + 1],
    outputRange: [1, 1, 0],
    extrapolate: 'clamp',
  });

  const followingTextTranslateX = Animated.add(position, thumbSize + textPadding);

  const sliderControl = (
    <View style={styles.sliderColumn}>
      <View style={[styles.sliderContainer, { height: sliderHeight }]} onLayout={handleLayout} {...(enableTrackGesture ? trackPanResponder.panHandlers : {})}>
        <View style={[styles.track, { height: sliderHeight, borderRadius: sliderHeight / 2 }]} />
        <Animated.View style={[styles.trackFill, fillStyle, { height: sliderHeight, borderRadius: sliderHeight / 2 }]} />
        
        {/* Statically positioned text on the far left (visible when thumb is past mid) */}
        <AnimatedTextInput
          ref={staticTextRef}
          style={[styles.valueText, isTablet && styles.valueTextTablet, { height: sliderHeight, lineHeight: sliderHeight, left: textPadding, opacity: staticTextOpacity, color: colors.primary.dark }]}
          defaultValue={localValue || String(min)}
          editable={false}
          pointerEvents="none"
        />

        {/* Text following the thumb (visible when thumb is before mid) */}
        <AnimatedTextInput
          ref={followingTextRef}
          style={[styles.valueText, isTablet && styles.valueTextTablet, { height: sliderHeight, lineHeight: sliderHeight, transform: [{ translateX: followingTextTranslateX }], opacity: followingTextOpacity, color: colors.text.white }]}
          defaultValue={localValue || String(min)}
          editable={false}
          pointerEvents="none"
        />

        <Animated.View
          style={[styles.thumb, { width: thumbSize, height: thumbSize, borderRadius: thumbSize / 2 }, thumbStyle]}
          {...(enableTrackGesture ? {} : panResponder.panHandlers)}
          hitSlop={enableTrackGesture ? undefined : { top: thumbHitSlop, bottom: thumbHitSlop, left: thumbHitSlop, right: thumbHitSlop }}
          pointerEvents={enableTrackGesture ? 'none' : 'auto'}
        />
      </View>

      {showPercentageScale ? (
        <View style={styles.scaleContainer} pointerEvents="none">
          <View style={[styles.scaleTrackArea, { marginHorizontal: thumbSize / 2 }]}>
            {scaleTicks.map((tick) => {
              const isMajor = tick % SCALE_MAJOR_STEP === 0;
              const left = max === min ? 0 : ((tick - min) / (max - min)) * 100;
              return (
                <View key={`tick-${tick}`} style={[styles.tick, isMajor && styles.tickMajor, { left: `${left}%`, marginLeft: isMajor ? -0.75 : -0.5 }]} />
              );
            })}
          </View>
          <View style={[styles.labelLayer, { marginHorizontal: thumbSize / 2 }]}>
            {scaleLabels.map((label) => (
              <Text key={`label-${label}`} style={[styles.scaleLabel, { left: `${max === min ? 0 : ((label - min) / (max - min)) * 100}%` }]}>
                {label}
              </Text>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.wrapper, showPercentageScale && styles.wrapperWithScale]}>
      {isEditing ? (
        <TextInput
          style={[styles.input, isTablet && styles.inputTablet, { height: sliderHeight }]}
          value={localValue}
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
        sliderControl
      )}
      <TouchableOpacity
        onPress={() => setIsEditing((v) => !v)}
        style={[styles.iconButton, isTablet && styles.iconButtonTablet, showPercentageScale && styles.iconButtonWithScale]}
      >
        <MaterialIcons name={isEditing ? 'tune' : 'keyboard'} size={isTablet ? 28 : 24} color={colors.primary.medium} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md, paddingHorizontal: spacing.sm, minHeight: TRACK_HEIGHT },
  wrapperWithScale: { minHeight: TRACK_HEIGHT + 24, paddingBottom: 16 },
  sliderColumn: { flex: 1, marginRight: spacing.md, justifyContent: 'center' },
  sliderContainer: { flex: 1, justifyContent: 'center', position: 'relative' },
  track: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.background.card, borderWidth: 1, borderColor: colors.border.medium },
  trackFill: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: colors.primary.green, opacity: 0.95 },
  valueText: { ...globalTextStyles.bodyMedium, fontWeight: '700', position: 'absolute', top: 0, bottom: 0, textAlignVertical: 'center', padding: 0, margin: 0 },
  valueTextTablet: { fontSize: 18 },
  thumb: { position: 'absolute', left: 0, top: 0, backgroundColor: colors.primary.white, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowRadius: 5, shadowOpacity: 0.2 },
  scaleContainer: { position: 'absolute', bottom: -20, left: 0, right: 0, height: 20 },
  scaleTrackArea: { height: 6, position: 'relative' },
  tick: { position: 'absolute', top: 0, width: 1, height: 4, backgroundColor: colors.text.tertiary, opacity: 0.5 },
  tickMajor: { height: 6, width: 1.5, opacity: 0.8 },
  labelLayer: { height: 14, position: 'relative' },
  scaleLabel: { position: 'absolute', top: 0, transform: [{ translateX: -10 }], width: 20, textAlign: 'center', fontSize: 10, color: colors.text.tertiary, fontWeight: '500' },
  input: { flex: 1, marginRight: spacing.md, backgroundColor: colors.primary.white, borderRadius: borderRadius.full, paddingHorizontal: spacing.md, ...globalTextStyles.bodyMedium, ...shadows.sm },
  inputTablet: { fontSize: 18, paddingHorizontal: 24 },
  iconButton: { width: TRACK_HEIGHT, height: TRACK_HEIGHT, borderRadius: borderRadius.full, backgroundColor: '#F0F0F0', alignItems: 'center', justifyContent: 'center' },
  iconButtonTablet: { width: 46, height: 46 },
  iconButtonWithScale: { alignSelf: 'flex-start' },
});
