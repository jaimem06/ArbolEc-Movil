import React, { useState, useEffect, useCallback } from 'react';
import { View, TouchableOpacity, StyleSheet, TextInput, Text, Platform, Pressable, Keyboard, Dimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { colors, spacing, borderRadius, globalTextStyles, shadows, typography } from '@styles/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

interface Props {
  value: string;
  onChange: (text: string) => void;
}

const BUBBLE_SIZE = 52;
const SPRING_CONFIG = { damping: 20, stiffness: 150, mass: 0.8 };
const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');

// Función auxiliar para cerrar el teclado de forma segura desde worklets
const handleDismissKeyboard = () => {
  Keyboard.dismiss();
};

export default function FloatingObservationButton({ value, onChange }: Props) {
  const [isRendered, setIsRendered] = useState(false);
  const insets = useSafeAreaInsets();
  const { isTablet } = useScreenDimensions();

  // Shared values for the floating bubble
  const bubbleX = useSharedValue(SCREEN_WIDTH - BUBBLE_SIZE - spacing.md);
  const bubbleY = useSharedValue(SCREEN_HEIGHT - BUBBLE_SIZE - insets.bottom - 120);
  const startBubbleX = useSharedValue(0);
  const startBubbleY = useSharedValue(0);

  // Shared values for the bottom sheet
  const sheetTranslateY = useSharedValue(SCREEN_HEIGHT);
  const startSheetY = useSharedValue(0);
  const keyboardHeight = useSharedValue(0);

  const FOOTER_APPROX_HEIGHT = (isTablet ? 65 : 60) + Math.max(24, insets.bottom);
  const SHEET_MAX_HEIGHT = isTablet ? 700 : SCREEN_HEIGHT * 0.75;

  // --- BUBBLE GESTURE ---
  const TOP_LIMIT = insets.top + spacing.md;
  const BOTTOM_LIMIT = SCREEN_HEIGHT - BUBBLE_SIZE - FOOTER_APPROX_HEIGHT - 20;
  const LEFT_LIMIT = spacing.md;
  const RIGHT_LIMIT = SCREEN_WIDTH - BUBBLE_SIZE - spacing.md;

  const bubblePanGesture = Gesture.Pan()
    .onStart(() => {
      'worklet';
      startBubbleX.value = bubbleX.value;
      startBubbleY.value = bubbleY.value;
    })
    .onUpdate((e) => {
      'worklet';
      bubbleX.value = Math.max(0, Math.min(SCREEN_WIDTH - BUBBLE_SIZE, startBubbleX.value + e.translationX));
      bubbleY.value = Math.max(TOP_LIMIT, Math.min(BOTTOM_LIMIT, startBubbleY.value + e.translationY));
    })
    .onEnd(() => {
      'worklet';
      const isLeft = bubbleX.value < SCREEN_WIDTH / 2 - BUBBLE_SIZE / 2;
      bubbleX.value = withSpring(isLeft ? LEFT_LIMIT : RIGHT_LIMIT, SPRING_CONFIG);
    });

  const bubbleAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: bubbleX.value },
      { translateY: bubbleY.value },
    ],
    opacity: withTiming(isRendered ? 0 : 1),
    pointerEvents: isRendered ? 'none' : 'auto',
  }));

  // --- SHEET SYNC ---
  const toggleSheet = (open: boolean) => {
    if (open) {
      setIsRendered(true);
      sheetTranslateY.value = withSpring(0, SPRING_CONFIG);
    } else {
      handleDismissKeyboard();
      sheetTranslateY.value = withSpring(SCREEN_HEIGHT, { ...SPRING_CONFIG, overshootClamping: true }, (finished) => {
        if (finished) {
          runOnJS(setIsRendered)(false);
        }
      });
    }
  };

  // Keyboard management
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      keyboardHeight.value = withTiming(e.endCoordinates.height, { 
        duration: Platform.OS === 'ios' ? e.duration : 250 
      });
    });
    const hideSub = Keyboard.addListener(hideEvent, (e) => {
      keyboardHeight.value = withTiming(0, { 
        duration: Platform.OS === 'ios' ? e.duration : 250 
      });
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [keyboardHeight]);

  const sheetPanGesture = Gesture.Pan()
    .onStart(() => {
      'worklet';
      startSheetY.value = sheetTranslateY.value;
      runOnJS(handleDismissKeyboard)();
    })
    .onUpdate((e) => {
      'worklet';
      const newTranslateY = startSheetY.value + e.translationY;
      sheetTranslateY.value = Math.max(newTranslateY, -50);
    })
    .onEnd((e) => {
      'worklet';
      if (e.velocityY > 500 || sheetTranslateY.value > SHEET_MAX_HEIGHT / 3) {
        runOnJS(toggleSheet)(false);
      } else {
        sheetTranslateY.value = withSpring(0, SPRING_CONFIG);
      }
    });

  const sheetAnimatedStyle = useAnimatedStyle(() => {
    const keyboardPadding = Math.max(0, keyboardHeight.value);
    return {
      transform: [{ translateY: sheetTranslateY.value }],
      paddingBottom: Math.max(keyboardPadding, insets.bottom + spacing.xl),
    };
  });

  const backdropAnimatedStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      sheetTranslateY.value,
      [0, SHEET_MAX_HEIGHT],
      [1, 0],
      Extrapolation.CLAMP
    );
    return {
      opacity,
      pointerEvents: isRendered ? 'auto' : 'none',
      display: isRendered || opacity > 0 ? 'flex' : 'none',
    };
  });

  return (
    <>
      <GestureDetector gesture={bubblePanGesture}>
        <Animated.View style={[styles.bubbleContainer, bubbleAnimatedStyle]}>
          <TouchableOpacity
            style={styles.bubbleButton}
            activeOpacity={0.8}
            onPress={() => toggleSheet(true)}
          >
            <View style={styles.innerCircle}>
                <MaterialIcons name="rate-review" size={26} color={colors.primary.white} />
            </View>
            {value.trim().length > 0 && <View style={styles.badge} />}
          </TouchableOpacity>
        </Animated.View>
      </GestureDetector>

      <Animated.View style={[styles.backdrop, backdropAnimatedStyle]}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={() => toggleSheet(false)} />
      </Animated.View>

      <Animated.View 
        style={[
          styles.sheetContainer, 
          { maxHeight: SHEET_MAX_HEIGHT, bottom: 0 },
          sheetAnimatedStyle
        ]}
        pointerEvents={isRendered ? 'auto' : 'none'}
      >
        <GestureDetector gesture={sheetPanGesture}>
          <View style={styles.sheetHeaderWrapper}>
            <View style={styles.dragHandle} />
            <View style={styles.modalHeader}>
              <View style={styles.headerTitleRow}>
                <MaterialIcons name="rate-review" size={24} color={colors.primary.dark} />
                <Text style={styles.modalTitle}>Observaciones</Text>
              </View>
              <TouchableOpacity onPress={() => toggleSheet(false)} style={styles.closeButton}>
                <MaterialIcons name="close" size={24} color={colors.text.secondary} />
              </TouchableOpacity>
            </View>
          </View>
        </GestureDetector>

        <View style={styles.contentWrapper}>
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              value={value}
              onChangeText={onChange}
              placeholder="Escribe tus notas de campo aquí..."
              placeholderTextColor={colors.text.medium}
              multiline
              autoFocus={isRendered}
              textAlignVertical="top"
              cursorColor={colors.primary.dark}
              scrollEnabled={true}
            />
          </View>
        </View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  bubbleContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 9999,
  },
  bubbleButton: {
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    backgroundColor: colors.primary.white,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.lg,
    elevation: 15,
    borderWidth: 2,
    borderColor: colors.primary.green,
  },
  innerCircle: {
    width: '100%',
    height: '100%',
    borderRadius: BUBBLE_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.primary.dark,
    borderWidth: 2,
    borderColor: colors.primary.green,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.status.error,
    borderWidth: 2,
    borderColor: colors.primary.white,
    zIndex: 10,
  },
  backdrop: {
    position: 'absolute',
    top: -SCREEN_HEIGHT,
    bottom: -SCREEN_HEIGHT,
    left: -SCREEN_WIDTH,
    right: -SCREEN_WIDTH,
    backgroundColor: 'rgba(21, 33, 43, 0.6)',
    zIndex: 990,
  },
  sheetContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: '100%',
    backgroundColor: colors.primary.white,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    zIndex: 1000,
    ...shadows.lg,
    elevation: 20,
    display: 'flex',
    flexDirection: 'column',
  },
  sheetHeaderWrapper: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.primary.white,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
  },
  dragHandle: {
    width: 40,
    height: 5,
    backgroundColor: '#D1D5DB',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: spacing.xs,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  modalTitle: {
    ...globalTextStyles.heading3,
    color: colors.primary.dark,
    fontSize: 18,
    fontWeight: '800',
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  contentWrapper: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  inputContainer: {
    backgroundColor: '#F5F7F8',
    borderRadius: borderRadius.lg,
    padding: spacing.xs,
    borderWidth: 1,
    borderColor: '#E1E8ED',
    marginBottom: spacing.lg,
  },
  input: {
    color: colors.text.dark,
    minHeight: 120,
    maxHeight: 180,
    padding: spacing.md,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
    fontFamily: typography.fontFamily.primary,
  },
});

