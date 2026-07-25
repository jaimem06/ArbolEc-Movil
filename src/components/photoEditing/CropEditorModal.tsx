import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { captureRef } from 'react-native-view-shot';
import { borderRadius, colors, globalTextStyles, shadows, spacing } from '@styles/theme';
import {
  FALLBACK_IMAGE_SIZE,
  MAX_CAPTURE_SIDE,
  Size,
  downloadRemoteImage,
  getImageSize,
  isRemoteUri,
} from './imageUtils';

interface CropEditorModalProps {
  visible: boolean;
  sourceUri?: string | null;
  onSave: (uri: string) => void;
  onCancel: () => void;
  onError?: (message: string) => void;
}

// Ventana de recorte vertical 3:4 (igual al encuadre que se forzaba al capturar antes).
const FRAME_ASPECT = 3 / 4; // width / height
const MAX_ZOOM = 4;

export default function CropEditorModal({
  visible,
  sourceUri,
  onSave,
  onCancel,
  onError,
}: CropEditorModalProps) {
  const insets = useSafeAreaInsets();
  const frameRef = useRef<View>(null);
  const [workingUri, setWorkingUri] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<Size>(FALLBACK_IMAGE_SIZE);
  const [stageSize, setStageSize] = useState<Size>({ width: 0, height: 0 });
  const [isPreparing, setIsPreparing] = useState(false);
  const [isImageLoaded, setIsImageLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startScale = useSharedValue(1);
  const startTx = useSharedValue(0);
  const startTy = useSharedValue(0);
  const baseWShared = useSharedValue(0);
  const baseHShared = useSharedValue(0);
  const frameWShared = useSharedValue(0);
  const frameHShared = useSharedValue(0);

  // Marco 3:4 centrado, ajustado al escenario disponible.
  const frame = useMemo<Size>(() => {
    if (stageSize.width <= 0 || stageSize.height <= 0) return { width: 0, height: 0 };
    let width = stageSize.width;
    let height = width / FRAME_ASPECT;
    if (height > stageSize.height) {
      height = stageSize.height;
      width = height * FRAME_ASPECT;
    }
    return { width, height };
  }, [stageSize]);

  // Tamaño base de la imagen al escalar=1: cubre exactamente el marco (cover).
  const base = useMemo<Size>(() => {
    if (frame.width <= 0 || naturalSize.width <= 0 || naturalSize.height <= 0) {
      return { width: 0, height: 0 };
    }
    const coverRatio = Math.max(frame.width / naturalSize.width, frame.height / naturalSize.height);
    return {
      width: naturalSize.width * coverRatio,
      height: naturalSize.height * coverRatio,
    };
  }, [frame, naturalSize]);

  const resetTransform = useCallback(() => {
    scale.value = 1;
    tx.value = 0;
    ty.value = 0;
  }, [scale, tx, ty]);

  useEffect(() => {
    let cancelled = false;
    const cleanUri = String(sourceUri || '').trim();

    if (!visible || !cleanUri) {
      setWorkingUri(null);
      setIsPreparing(false);
      setIsImageLoaded(false);
      return;
    }

    const prepareImage = async () => {
      setIsPreparing(true);
      setIsImageLoaded(false);
      resetTransform();
      try {
        const nextUri = isRemoteUri(cleanUri) ? await downloadRemoteImage(cleanUri) : cleanUri;
        const nextSize = await getImageSize(nextUri);
        if (cancelled) return;
        setWorkingUri(nextUri);
        setNaturalSize(nextSize);
      } catch (error) {
        console.warn('[CropEditorModal] Error preparing image:', error);
        if (!cancelled) {
          setWorkingUri(null);
          setNaturalSize(FALLBACK_IMAGE_SIZE);
          onError?.(
            isRemoteUri(cleanUri)
              ? 'Necesitas conexión para editar esta foto.'
              : 'No se pudo preparar la foto para recortarla.',
          );
        }
      } finally {
        if (!cancelled) setIsPreparing(false);
      }
    };

    prepareImage();

    return () => {
      cancelled = true;
    };
  }, [onError, resetTransform, sourceUri, visible]);

  useEffect(() => {
    baseWShared.value = base.width;
    baseHShared.value = base.height;
    frameWShared.value = frame.width;
    frameHShared.value = frame.height;
  }, [base, frame]);

  const gesture = useMemo(() => {
    // Definida DENTRO del memo: como función suelta se recreaba en cada render y, al estar en las deps,
    // reconstruía el objeto Gesture y lo re-serializaba al UI thread en cada render.
    const clampTranslation = () => {
      'worklet';
      const displayedW = baseWShared.value * scale.value;
      const displayedH = baseHShared.value * scale.value;
      const maxTx = Math.max(0, (displayedW - frameWShared.value) / 2);
      const maxTy = Math.max(0, (displayedH - frameHShared.value) / 2);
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
        const next = Math.min(Math.max(startScale.value * event.scale, 1), MAX_ZOOM);
        scale.value = next;
        clampTranslation();
      });

    return Gesture.Simultaneous(pan, pinch);
    // Los shared values (scale/tx/ty/base*/frame*/start*) son refs estables: no van en deps.
  }, []);

  const imageStyle = useAnimatedStyle(() => {
    const displayedW = baseWShared.value * scale.value;
    const displayedH = baseHShared.value * scale.value;
    return {
      width: displayedW,
      height: displayedH,
      transform: [
        { translateX: (frameWShared.value - displayedW) / 2 + tx.value },
        { translateY: (frameHShared.value - displayedH) / 2 + ty.value },
      ],
    };
  });

  const handleStageLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setStageSize({ width, height });
  }, []);

  const isReadyToCapture = Boolean(
    workingUri && !isPreparing && isImageLoaded && frame.width > 0 && base.width > 0,
  );

  // Resolución de salida: el marco (3:4) mapeado a píxeles del original a escala base
  // (cover), con el lado mayor (alto) topado en MAX_CAPTURE_SIDE. La captureRef toma la
  // vista ya transformada (con el zoom/pan actuales); estas dimensiones solo fijan la
  // resolución del archivo manteniendo el aspecto 3:4 para no deformar.
  const outputSize = useMemo<Size>(() => {
    if (base.width <= 0) return { width: 1, height: 1 };
    const coverRatio = base.width / naturalSize.width;
    const sourceFrameH = frame.height / coverRatio;
    const cappedH = Math.min(Math.round(sourceFrameH), MAX_CAPTURE_SIDE);
    const cappedW = Math.round(cappedH * FRAME_ASPECT);
    return { width: Math.max(1, cappedW), height: Math.max(1, cappedH) };
  }, [base, frame, naturalSize]);

  const handleSave = useCallback(async () => {
    if (!frameRef.current || !isReadyToCapture) return;
    try {
      setIsSaving(true);
      const capturedUri = await captureRef(frameRef, {
        format: 'jpg',
        quality: 0.9,
        result: 'tmpfile',
        width: outputSize.width,
        height: outputSize.height,
      });
      onSave(capturedUri);
    } catch (error) {
      console.warn('[CropEditorModal] Error capturing cropped photo:', error);
      onError?.('No se pudo guardar el recorte. Intenta nuevamente.');
    } finally {
      setIsSaving(false);
    }
  }, [isReadyToCapture, onError, onSave, outputSize]);

  const saveDisabled = !isReadyToCapture || isPreparing || isSaving;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <GestureHandlerRootView style={styles.overlay}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, spacing.lg) }]}>
          <View style={styles.headerTexts}>
            <Text style={styles.title}>Recortar foto</Text>
            <Text style={styles.hint}>Arrastra y pellizca para encuadrar dentro del marco</Text>
          </View>
          <TouchableOpacity style={styles.iconButton} onPress={onCancel} activeOpacity={0.8}>
            <MaterialCommunityIcons name="close" size={24} color={colors.text.white} />
          </TouchableOpacity>
        </View>

        <View style={styles.stage} onLayout={handleStageLayout}>
          {isPreparing && (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={colors.primary.green} />
              <Text style={styles.loadingText}>Preparando foto...</Text>
            </View>
          )}

          {workingUri && frame.width > 0 && base.width > 0 && (
            <GestureDetector gesture={gesture}>
              <Animated.View
                ref={frameRef}
                collapsable={false}
                style={[styles.frame, { width: frame.width, height: frame.height }]}
              >
                <Animated.Image
                  source={{ uri: workingUri }}
                  style={[styles.image, imageStyle]}
                  resizeMode="stretch"
                  onLoad={(event) => {
                    const loadedSource = event.nativeEvent.source;
                    if (loadedSource?.width && loadedSource?.height) {
                      setNaturalSize({ width: loadedSource.width, height: loadedSource.height });
                    }
                    setIsImageLoaded(true);
                  }}
                />
              </Animated.View>
            </GestureDetector>
          )}
        </View>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <TouchableOpacity
            style={[styles.button, styles.cancelButton]}
            onPress={onCancel}
            activeOpacity={0.85}
            disabled={isSaving}
          >
            <Text style={styles.cancelButtonText}>Cancelar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.primaryButton, saveDisabled && styles.disabledButton]}
            onPress={handleSave}
            activeOpacity={0.85}
            disabled={saveDisabled}
          >
            <MaterialCommunityIcons name="crop" size={18} color={colors.primary.dark} />
            <Text style={styles.primaryButtonText}>{isSaving ? 'Guardando' : 'Guardar recorte'}</Text>
          </TouchableOpacity>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  headerTexts: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  title: {
    ...globalTextStyles.heading3,
    color: colors.text.white,
  },
  hint: {
    ...globalTextStyles.bodySmall,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  frame: {
    overflow: 'hidden',
    backgroundColor: colors.background.dark,
    borderRadius: borderRadius.sm,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  image: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  loadingBox: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: 'rgba(30,59,79,0.85)',
    zIndex: 2,
    ...shadows.md,
  },
  loadingText: {
    ...globalTextStyles.bodySmall,
    color: colors.text.white,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  button: {
    minHeight: 44,
    flex: 1,
    borderRadius: borderRadius.base,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  cancelButton: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  primaryButton: {
    backgroundColor: colors.primary.green,
  },
  disabledButton: {
    opacity: 0.55,
  },
  cancelButtonText: {
    color: colors.text.white,
    fontSize: 12,
    fontWeight: '700',
  },
  primaryButtonText: {
    color: colors.primary.dark,
    fontSize: 12,
    fontWeight: '800',
  },
});
