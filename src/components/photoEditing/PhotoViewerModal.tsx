import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
// Gestos con react-native-gesture-handler (misma libreria que el source). `.runOnJS(true)` corre los
// callbacks en el hilo JS en vez de como worklets: evita reanimated conservando el gesto nativo.
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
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
const DOUBLE_TAP_DELAY = 300;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);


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

  // Refs numéricos espejo (fuente de verdad síncrona para los gestos) + Animated.Value para render.
  const scaleRef = useRef(1);
  const txRef = useRef(0);
  const tyRef = useRef(0);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const txAnim = useRef(new Animated.Value(0)).current;
  const tyAnim = useRef(new Animated.Value(0)).current;

  // Snapshot al iniciar cada gesto (igual que el source).
  const startScaleRef = useRef(1);
  const startTxRef = useRef(0);
  const startTyRef = useRef(0);

  const applyTransform = useCallback(
    (nextScale: number, nextTx: number, nextTy: number) => {
      scaleRef.current = nextScale;
      txRef.current = nextTx;
      tyRef.current = nextTy;
      scaleAnim.setValue(nextScale);
      txAnim.setValue(nextTx);
      tyAnim.setValue(nextTy);
    },
    [scaleAnim, txAnim, tyAnim],
  );

  const resetTransform = useCallback(() => {
    applyTransform(1, 0, 0);
    setIsZoomed(false);
  }, [applyTransform]);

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

  // Gestos identicos al source (Pan + Pinch simultaneos + doble-tap exclusivo), con `.runOnJS(true)`
  // para que corran en el hilo JS (sin worklets/reanimated).
  const gesture = useMemo(() => {
    const clampTo = (nextScale: number, nextTx: number, nextTy: number) => {
      const maxTx = (SCREEN_W * (nextScale - 1)) / 2;
      const maxTy = (IMAGE_H * (nextScale - 1)) / 2;
      return [clamp(nextTx, -maxTx, maxTx), clamp(nextTy, -maxTy, maxTy)] as const;
    };

    const pan = Gesture.Pan()
      .runOnJS(true)
      .onStart(() => {
        startTxRef.current = txRef.current;
        startTyRef.current = tyRef.current;
      })
      .onUpdate((event) => {
        if (scaleRef.current <= 1) return;
        const [nx, ny] = clampTo(
          scaleRef.current,
          startTxRef.current + event.translationX,
          startTyRef.current + event.translationY,
        );
        applyTransform(scaleRef.current, nx, ny);
      });

    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onStart(() => {
        startScaleRef.current = scaleRef.current;
      })
      .onUpdate((event) => {
        const nextScale = clamp(startScaleRef.current * event.scale, 1, MAX_ZOOM);
        const [nx, ny] = clampTo(nextScale, txRef.current, tyRef.current);
        applyTransform(nextScale, nx, ny);
        setIsZoomed(nextScale > 1.01);
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .runOnJS(true)
      .onEnd(() => {
        if (scaleRef.current > 1) { applyTransform(1, 0, 0); setIsZoomed(false); }
        else { applyTransform(2, 0, 0); setIsZoomed(true); }
      });

    return Gesture.Simultaneous(Gesture.Exclusive(doubleTap), pan, pinch);
  }, [applyTransform]);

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
        <Animated.View>
          <Animated.Image
            source={{ uri: currentUri }}
            style={[
              styles.image,
              {
                transform: [
                  { translateX: txAnim },
                  { translateY: tyAnim },
                  { scale: scaleAnim },
                ],
              },
            ]}
            resizeMode="contain"
          />
        </Animated.View>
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
