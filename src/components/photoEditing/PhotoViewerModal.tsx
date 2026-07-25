import React, { useCallback, useEffect, useState } from 'react';
import {
  Dimensions,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, runOnJS } from 'react-native-reanimated';
import { spacing, borderRadius } from '@styles/theme';

interface PhotoViewerModalProps {
  visible: boolean;
  uris: string[];
  index: number;
  onClose: () => void;
  onIndexChange?: (index: number) => void;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const IMAGE_H = SCREEN_H * 0.82;
const MAX_ZOOM = 4;

export default function PhotoViewerModal({
  visible,
  uris,
  index,
  onClose,
  onIndexChange,
}: PhotoViewerModalProps) {
  const insets = useSafeAreaInsets();
  const [currentIndex, setCurrentIndex] = useState(index);
  const [isZoomed, setIsZoomed] = useState(false);

  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startScale = useSharedValue(1);
  const startTx = useSharedValue(0);
  const startTy = useSharedValue(0);

  const resetTransform = useCallback(() => {
    scale.value = 1;
    tx.value = 0;
    ty.value = 0;
    setIsZoomed(false);
  }, [scale, tx, ty]);

  // Sincroniza el índice externo y resetea el zoom al cambiar de foto o reabrir.
  useEffect(() => {
    if (visible) {
      setCurrentIndex(index);
      resetTransform();
    }
  }, [index, visible, resetTransform]);

  const total = uris.length;
  const currentUri = uris[currentIndex];

  const goToIndex = useCallback((next: number) => {
    resetTransform();
    setCurrentIndex(next);
    onIndexChange?.(next);
  }, [onIndexChange, resetTransform]);

  const prev = useCallback(() => {
    if (total <= 1) return;
    goToIndex((currentIndex - 1 + total) % total);
  }, [currentIndex, total, goToIndex]);

  const next = useCallback(() => {
    if (total <= 1) return;
    goToIndex((currentIndex + 1) % total);
  }, [currentIndex, total, goToIndex]);

  const syncZoomed = useCallback((zoomed: boolean) => {
    setIsZoomed(zoomed);
  }, []);

  const gesture = React.useMemo(() => {
    // Definida DENTRO del memo: como función suelta se recreaba en cada render y, al estar en las deps,
    // reconstruía el objeto Gesture y lo re-serializaba al UI thread en cada render.
    const clampTranslation = () => {
      'worklet';
      const maxTx = (SCREEN_W * (scale.value - 1)) / 2;
      const maxTy = (IMAGE_H * (scale.value - 1)) / 2;
      tx.value = Math.min(Math.max(tx.value, -maxTx), maxTx);
      ty.value = Math.min(Math.max(ty.value, -maxTy), maxTy);
    };

    const pan = Gesture.Pan()
      .onStart(() => {
        'worklet';
        startTx.value = tx.value;
        startTy.value = ty.value;
      })
      .onUpdate((event) => {
        'worklet';
        if (scale.value <= 1) return;
        tx.value = startTx.value + event.translationX;
        ty.value = startTy.value + event.translationY;
        clampTranslation();
      });

    const pinch = Gesture.Pinch()
      .onStart(() => {
        'worklet';
        startScale.value = scale.value;
      })
      .onUpdate((event) => {
        'worklet';
        const nextScale = Math.min(Math.max(startScale.value * event.scale, 1), MAX_ZOOM);
        scale.value = nextScale;
        clampTranslation();
        runOnJS(syncZoomed)(nextScale > 1.01);
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .onEnd(() => {
        'worklet';
        if (scale.value > 1) {
          scale.value = 1;
          tx.value = 0;
          ty.value = 0;
          runOnJS(syncZoomed)(false);
        } else {
          scale.value = 2;
          runOnJS(syncZoomed)(true);
        }
      });

    return Gesture.Simultaneous(Gesture.Exclusive(doubleTap), pan, pinch);
    // Los shared values (scale/tx/ty/start*) son refs estables: no van en deps.
  }, [syncZoomed]);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.value },
      { translateY: ty.value },
      { scale: scale.value },
    ],
  }));

  if (!currentUri) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.overlay}>
        <View style={[styles.header, { top: Math.max(insets.top, 16) }]}>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.8}>
            <MaterialIcons name="close" size={26} color="#fff" />
          </TouchableOpacity>
        </View>

        <GestureDetector gesture={gesture}>
          <Animated.Image
            source={{ uri: currentUri }}
            style={[styles.image, imageStyle]}
            resizeMode="contain"
          />
        </GestureDetector>

        {total > 1 && !isZoomed && (
          <>
            <TouchableOpacity style={[styles.nav, styles.navLeft]} onPress={prev} activeOpacity={0.7}>
              <MaterialIcons name="chevron-left" size={36} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity style={[styles.nav, styles.navRight]} onPress={next} activeOpacity={0.7}>
              <MaterialIcons name="chevron-right" size={36} color="#fff" />
            </TouchableOpacity>
            <Text style={[styles.counter, { bottom: Math.max(insets.bottom, 16) + spacing.md }]}>
              {currentIndex + 1} / {total}
            </Text>
          </>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    position: 'absolute',
    right: spacing.md,
    zIndex: 10,
  },
  closeBtn: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 20,
    padding: 6,
  },
  image: {
    width: SCREEN_W,
    height: IMAGE_H,
  },
  nav: {
    position: 'absolute',
    top: '50%',
    marginTop: -24,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 24,
    padding: spacing.xs,
  },
  navLeft: {
    left: spacing.md,
  },
  navRight: {
    right: spacing.md,
  },
  counter: {
    position: 'absolute',
    alignSelf: 'center',
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.sm,
  },
});
