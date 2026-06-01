import React, { useState, useEffect, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, TextInput, Text, Platform, Pressable, Keyboard, Dimensions, Animated, PanResponder } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, globalTextStyles, shadows, typography } from '@styles/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

interface Props {
  value: string;
  onChange: (text: string) => void;
}

const BUBBLE_SIZE = 52;
const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');

const handleDismissKeyboard = () => {
  Keyboard.dismiss();
};

export default function FloatingObservationButton({ value, onChange }: Props) {
  const [isRendered, setIsRendered] = useState(false);
  const insets = useSafeAreaInsets();
  const { isTablet } = useScreenDimensions();

  const bubblePosition = useRef(new Animated.ValueXY({
    x: SCREEN_WIDTH - BUBBLE_SIZE - spacing.md,
    y: SCREEN_HEIGHT - BUBBLE_SIZE - insets.bottom - 120
  })).current;
  
  const sheetTranslateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const keyboardHeight = useRef(new Animated.Value(0)).current;

  const FOOTER_APPROX_HEIGHT = (isTablet ? 65 : 60) + Math.max(24, insets.bottom);
  const SHEET_MAX_HEIGHT = isTablet ? 700 : SCREEN_HEIGHT * 0.75;

  const TOP_LIMIT = insets.top + spacing.md;
  const BOTTOM_LIMIT = SCREEN_HEIGHT - BUBBLE_SIZE - FOOTER_APPROX_HEIGHT - 20;
  const LEFT_LIMIT = spacing.md;
  const RIGHT_LIMIT = SCREEN_WIDTH - BUBBLE_SIZE - spacing.md;

  const bubblePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Only claim the gesture if the user moves a bit, allowing taps to pass through
        return Math.abs(gestureState.dx) > 5 || Math.abs(gestureState.dy) > 5;
      },
      onPanResponderGrant: () => {
        bubblePosition.setOffset({
          x: (bubblePosition.x as any)._value,
          y: (bubblePosition.y as any)._value
        });
        bubblePosition.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event(
        [null, { dx: bubblePosition.x, dy: bubblePosition.y }],
        { useNativeDriver: false }
      ),
      onPanResponderRelease: (e, gestureState) => {
        bubblePosition.flattenOffset();
        const currentX = (bubblePosition.x as any)._value;
        const currentY = (bubblePosition.y as any)._value;
        const finalY = Math.max(TOP_LIMIT, Math.min(BOTTOM_LIMIT, currentY));
        const isLeft = currentX < SCREEN_WIDTH / 2 - BUBBLE_SIZE / 2;
        Animated.spring(bubblePosition, {
          toValue: { x: isLeft ? LEFT_LIMIT : RIGHT_LIMIT, y: finalY },
          useNativeDriver: false,
          friction: 6,
          tension: 40
        }).start();
      }
    })
  ).current;

  const toggleSheet = (open: boolean) => {
    if (open) {
      setIsRendered(true);
      Animated.spring(sheetTranslateY, {
        toValue: 0,
        useNativeDriver: false,
        friction: 8,
        tension: 40
      }).start();
    } else {
      handleDismissKeyboard();
      Animated.spring(sheetTranslateY, {
        toValue: SCREEN_HEIGHT,
        useNativeDriver: false,
        friction: 8,
        tension: 40
      }).start(() => setIsRendered(false));
    }
  };

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      Animated.timing(keyboardHeight, {
        toValue: e.endCoordinates.height,
        duration: Platform.OS === 'ios' ? e.duration : 250,
        useNativeDriver: false,
      }).start();
    });
    const hideSub = Keyboard.addListener(hideEvent, (e) => {
      Animated.timing(keyboardHeight, {
        toValue: 0,
        duration: Platform.OS === 'ios' ? e.duration : 250,
        useNativeDriver: false,
      }).start();
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [keyboardHeight]);

  const sheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 5,
      onPanResponderGrant: () => {
        handleDismissKeyboard();
        sheetTranslateY.setOffset((sheetTranslateY as any)._value);
        sheetTranslateY.setValue(0);
      },
      onPanResponderMove: (e, gestureState) => {
        if (gestureState.dy > 0) {
          sheetTranslateY.setValue(gestureState.dy);
        }
      },
      onPanResponderRelease: (e, gestureState) => {
        sheetTranslateY.flattenOffset();
        if (gestureState.vy > 1 || gestureState.dy > SHEET_MAX_HEIGHT / 3) {
          toggleSheet(false);
        } else {
          Animated.spring(sheetTranslateY, {
            toValue: 0,
            useNativeDriver: false,
            friction: 8,
            tension: 40
          }).start();
        }
      }
    })
  ).current;

  return (
    <>
      <Animated.View 
        {...bubblePanResponder.panHandlers}
        style={[styles.bubbleContainer, { 
          transform: bubblePosition.getTranslateTransform(),
          opacity: isRendered ? 0 : 1,
          display: isRendered ? 'none' : 'flex'
        }]}>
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

      {isRendered && (
        <Animated.View style={[styles.backdrop, {
          opacity: sheetTranslateY.interpolate({
            inputRange: [0, SHEET_MAX_HEIGHT],
            outputRange: [1, 0],
            extrapolate: 'clamp'
          })
        }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => toggleSheet(false)} />
        </Animated.View>
      )}

      <Animated.View 
        style={[
          styles.sheetContainer, 
          { maxHeight: SHEET_MAX_HEIGHT, bottom: 0 },
          { transform: [{ translateY: sheetTranslateY }], paddingBottom: Animated.add(keyboardHeight, Math.max(20, insets.bottom + spacing.xl)) as any }
        ]}
        pointerEvents={isRendered ? 'auto' : 'none'}
      >
        <View {...sheetPanResponder.panHandlers} style={styles.sheetHeaderWrapper}>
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
