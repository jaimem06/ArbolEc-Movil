import React, { useState, useEffect, useCallback } from 'react';
import { View, TouchableOpacity, StyleSheet, Modal, TextInput, Text, KeyboardAvoidingView, Platform, Pressable, Keyboard } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { colors, spacing, borderRadius, globalTextStyles, shadows, typography } from '@styles/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWindowDimensions } from 'react-native';

interface Props {
  value: string;
  onChange: (text: string) => void;
}

const BUBBLE_SIZE = 52;
const SPRING_CONFIG = { damping: 15, stiffness: 120 };

export default function FloatingObservationButton({ value, onChange }: Props) {
  const [modalVisible, setModalVisible] = useState(false);
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  // Reanimated shared values for drag
  const translateX = useSharedValue(screenWidth - BUBBLE_SIZE - spacing.md);
  const translateY = useSharedValue(screenHeight - BUBBLE_SIZE - insets.bottom - 120);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  // --- MANUAL KEYBOARD SYNC CORE ---
  const keyboardHeight = useSharedValue(0);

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
  }, []);

  const modalContainerStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboardHeight.value,
  }));

  // --- DRAG LOGIC ---
  const MARGIN = spacing.md;
  const TOP_LIMIT = insets.top + MARGIN;
  const BOTTOM_LIMIT = screenHeight - BUBBLE_SIZE - insets.bottom - 110;
  const LEFT_LIMIT = MARGIN;
  const RIGHT_LIMIT = screenWidth - BUBBLE_SIZE - MARGIN;

  const panGesture = Gesture.Pan()
    .minPointers(1)
    .minDistance(1)
    .onStart(() => {
      'worklet';
      startX.value = translateX.value;
      startY.value = translateY.value;
    })
    .onUpdate((e) => {
      'worklet';
      translateX.value = Math.max(0, Math.min(screenWidth - BUBBLE_SIZE, startX.value + e.translationX));
      translateY.value = Math.max(TOP_LIMIT, Math.min(BOTTOM_LIMIT, startY.value + e.translationY));
    })
    .onEnd(() => {
      'worklet';
      const isLeft = translateX.value < screenWidth / 2 - BUBBLE_SIZE / 2;
      translateX.value = withSpring(isLeft ? LEFT_LIMIT : RIGHT_LIMIT, SPRING_CONFIG);
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
    ],
  }));

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    setModalVisible(false);
  }, []);

  return (
    <>
      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.bubbleContainer, animatedStyle]}>
          <TouchableOpacity
            style={styles.bubbleButton}
            activeOpacity={0.8}
            onPress={() => setModalVisible(true)}
          >
            <View style={styles.innerCircle}>
                <MaterialIcons name="rate-review" size={26} color={colors.primary.white} />
            </View>
            {value.trim().length > 0 && <View style={styles.badge} />}
          </TouchableOpacity>
        </Animated.View>
      </GestureDetector>

      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={handleClose}
        statusBarTranslucent={true}
      >
        <Animated.View style={[styles.modalOverlay, modalContainerStyle]}>
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={handleClose}
          />
          <Pressable
            style={styles.modalContent}
            onPress={e => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <View style={styles.headerTitleRow}>
                <MaterialIcons name="rate-review" size={24} color={colors.primary.dark} />
                <Text style={styles.modalTitle}>Observaciones Generales</Text>
              </View>
              <TouchableOpacity
                onPress={handleClose}
                hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
              >
                <MaterialIcons name="close" size={24} color={colors.text.dark} />
              </TouchableOpacity>
            </View>

            <View style={styles.inputContainer}>
              <TextInput
                style={styles.input}
                value={value}
                onChangeText={onChange}
                placeholder="Escribe tus notas de campo aquí..."
                placeholderTextColor={colors.text.medium}
                multiline
                autoFocus={true}
                textAlignVertical="top"
                cursorColor={colors.primary.dark}
              />
            </View>
          </Pressable>
        </Animated.View>
      </Modal>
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
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'transparent',
  },
  modalContent: {
    backgroundColor: colors.primary.white,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    padding: spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? spacing.xl + 10 : spacing.xl,
    width: '100%',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#E1E8ED',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    paddingHorizontal: 2,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  modalTitle: {
    ...globalTextStyles.heading3,
    color: colors.text.dark,
    fontSize: 18,
    fontWeight: '700',
  },
  inputContainer: {
    backgroundColor: '#F5F7F8',
    borderRadius: borderRadius.lg,
    padding: spacing.xs,
    borderWidth: 1,
    borderColor: '#E1E8ED',
  },
  input: {
    color: colors.text.dark,
    minHeight: 150,
    maxHeight: 250,
    padding: spacing.md,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
    fontFamily: typography.fontFamily.primary,
  },
});
