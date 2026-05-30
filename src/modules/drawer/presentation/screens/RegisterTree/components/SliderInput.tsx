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

const springConfig = { damping: 30, stiffness: 300, mass: 0.5 };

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

  // Local state para respuesta visual inmediata del texto durante el arrastre
  const [localValue, setLocalValue] = useState(value);
  const [trackWidthState, setTrackWidthState] = useState(0);

  const sliderHeight = isTablet ? 46 : TRACK_HEIGHT;
  const thumbSize = sliderHeight;
  const textPadding = isTablet ? 18 : TEXT_PADDING;
  const thumbHitSlop = isTablet ? 16 : THUMB_HIT_SLOP;

  // Reanimated Shared Values para movimiento a 60FPS en la GPU
  const trackWidth = useSharedValue(0);
  const position = useSharedValue(0);
  const isDragging = useSharedValue(false);
  const startPosition = useSharedValue(0);

  // Sincronizar valor externo al estado local cuando NO estamos arrastrando
  useEffect(() => {
    if (!isDragging.value) {
      setLocalValue(value);
    }
  }, [value]);

  // Manejo de teclado
  useEffect(() => {
    if (!isEditing) return;
    const keyboardHideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      requestAnimationFrame(() => setIsEditing(false));
    });
    return () => keyboardHideSubscription.remove();
  }, [isEditing]);

  // --- Lógica de Conversión Matemática ---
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

  // Sincronizar posición del pulgar cuando cambia el valor externo
  useEffect(() => {
    if (trackWidthState <= 0 || isDragging.value) return;
    const numericValue = parseNumericValue(value);
    const targetPos = valueToPos(numericValue, trackWidthState);
    position.value = targetPos; // Snap directo sin lag
  }, [value, trackWidthState, parseNumericValue, valueToPos]);

  // --- Callbacks para el hilo de JS ---
  const updateLocalUI = useCallback((newPos: number) => {
    const newVal = posToValue(newPos, trackWidthState);
    setLocalValue(String(newVal));
  }, [posToValue, trackWidthState]);

  const finalizeDrag = useCallback((newPos: number) => {
    const finalVal = posToValue(newPos, trackWidthState);
    const strVal = String(finalVal);
    setLocalValue(strVal);
    
    // NOTIFICACIÓN PESADA: Solo aquí actualizamos el formulario global de registro
    onChange(strVal);
    Haptics.selectionAsync();
    
    // Ajuste final al punto exacto (Snap)
    position.value = valueToPos(finalVal, trackWidthState);
  }, [posToValue, trackWidthState, onChange, valueToPos]);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setTrackWidthState(w);
    trackWidth.value = w;
  }, []);

  // --- Gesto de Arrastre ---
  const panGesture = Gesture.Pan()
    .maxPointers(1)
    .activeOffsetX([-DEAD_ZONE, DEAD_ZONE])
    .failOffsetY([-10, 10])
    .onStart(() => {
      'worklet';
      isDragging.value = true;
      startPosition.value = position.value;
      runOnJS(Haptics.selectionAsync)();
    })
    .onUpdate((e) => {
      'worklet';
      const effectiveW = Math.max(0, trackWidth.value - thumbSize);
      const newPos = Math.max(0, Math.min(effectiveW, startPosition.value + e.translationX * sensitivity));
      position.value = newPos;
      
      // Actualizamos el texto local de forma asíncrona pero rápida
      runOnJS(updateLocalUI)(newPos);
    })
    .onEnd(() => {
      'worklet';
      isDragging.value = false;
      runOnJS(finalizeDrag)(position.value);
    });

  // --- Estilos Animados ---
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: position.value },
      { scale: withSpring(isDragging.value ? 1.15 : 1, springConfig) },
    ],
    shadowOpacity: withSpring(isDragging.value ? 0.3 : 0, springConfig),
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: position.value + thumbSize,
  }));

  const textStyle = useAnimatedStyle(() => {
    const effectiveW = Math.max(0, trackWidth.value - thumbSize);
    const mid = effectiveW / 6;
    const thumbOnRight = position.value > mid;
    return {
      left: thumbOnRight ? textPadding : position.value + thumbSize + textPadding,
      right: thumbOnRight ? effectiveW - position.value + textPadding : textPadding,
      textAlign: thumbOnRight ? 'left' : 'right',
      color: thumbOnRight ? colors.primary.medium : colors.primary.green,
    } as any;
  });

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
          {/* Barra de Fondo */}
          <View style={[styles.track, { height: sliderHeight, borderRadius: sliderHeight / 2 }]} />
          
          {/* Barra de Progreso (Llenado) */}
          <Animated.View style={[styles.trackFill, fillStyle, { height: sliderHeight, borderRadius: sliderHeight / 2 }]} />
          
          {/* Texto del Valor */}
          <Animated.Text
            style={[styles.valueText, isTablet && styles.valueTextTablet, textStyle]}
            numberOfLines={1}
            pointerEvents="none"
          >
            {localValue || String(min)}
          </Animated.Text>

          {/* El Pulgar (Thumb) con el Gesto */}
          <GestureDetector gesture={panGesture}>
            <Animated.View
              style={[
                styles.thumb,
                { width: thumbSize, height: thumbSize, borderRadius: thumbSize / 2 },
                thumbStyle,
              ]}
              hitSlop={{ top: thumbHitSlop, bottom: thumbHitSlop, left: thumbHitSlop, right: thumbHitSlop }}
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
