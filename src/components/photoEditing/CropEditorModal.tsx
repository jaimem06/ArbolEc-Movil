import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  LayoutChangeEvent,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
// Gestos con react-native-gesture-handler (misma libreria que el source, deteccion multi-touch
// nativa). `.runOnJS(true)` hace que los callbacks corran en el hilo JS en vez de como worklets:
// asi evitamos reanimated (que crashea en este binario) sin perder el gesto nativo.
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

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

  // Refs numericos espejo para el calculo sincrono de gestos (pan/pinch + clamp).
  const scaleRef = useRef(1);
  const panTxRef = useRef(0); // desplazamiento del usuario (sin el offset de centrado)
  const panTyRef = useRef(0);
  // Snapshot al iniciar cada gesto (igual que el source: startTx/startTy/startScale).
  const startPanTxRef = useRef(0);
  const startPanTyRef = useRef(0);
  const startScaleRef = useRef(1);

  // Dimensiones vigentes de marco/base para leerlas dentro de los callbacks de gesto (estable).
  const baseWRef = useRef(0);
  const baseHRef = useRef(0);
  const frameWRef = useRef(0);
  const frameHRef = useRef(0);

  // Animated.Value para el render. El zoom se aplica con transform:scale (solo compositor → fluido),
  // NO animando width/height (que dispararia recalculo de layout por frame = jank). El centrado del
  // marco es estatico (left/top de la imagen), asi que aca solo van pan (px de pantalla) + escala.
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const txAnim = useRef(new Animated.Value(0)).current; // pan del usuario (px de pantalla)
  const tyAnim = useRef(new Animated.Value(0)).current;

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

  // Empuja los refs numericos a los Animated.Value para el render (solo escala + pan; el centrado
  // del cover en el marco lo hace el left/top estatico de la imagen).
  const applyTransform = useCallback(() => {
    scaleAnim.setValue(scaleRef.current);
    txAnim.setValue(panTxRef.current);
    tyAnim.setValue(panTyRef.current);
  }, [scaleAnim, txAnim, tyAnim]);

  // Aplica el clamp de traslacion (mismos limites que antes: segun displayed vs frame).
  const clampPan = useCallback(() => {
    const displayedW = baseWRef.current * scaleRef.current;
    const displayedH = baseHRef.current * scaleRef.current;
    const maxTx = Math.max(0, (displayedW - frameWRef.current) / 2);
    const maxTy = Math.max(0, (displayedH - frameHRef.current) / 2);
    panTxRef.current = clamp(panTxRef.current, -maxTx, maxTx);
    panTyRef.current = clamp(panTyRef.current, -maxTy, maxTy);
  }, []);

  const resetTransform = useCallback(() => {
    scaleRef.current = 1;
    panTxRef.current = 0;
    panTyRef.current = 0;
    applyTransform();
  }, [applyTransform]);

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

  // Mantiene refs de marco/base sincronizados y reaplica el transform (recentra).
  useEffect(() => {
    baseWRef.current = base.width;
    baseHRef.current = base.height;
    frameWRef.current = frame.width;
    frameHRef.current = frame.height;
    clampPan();
    applyTransform();
  }, [base, frame, applyTransform, clampPan]);

  // Gestos identicos al source (Pan + Pinch simultaneos), pero con `.runOnJS(true)` para que los
  // callbacks corran en el hilo JS (sin worklets/reanimated). La deteccion multi-touch la hace
  // gesture-handler de forma nativa, que es fiable (a diferencia de un PanResponder hecho a mano).
  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .runOnJS(true)
      .onStart(() => {
        startPanTxRef.current = panTxRef.current;
        startPanTyRef.current = panTyRef.current;
      })
      .onUpdate((event) => {
        panTxRef.current = startPanTxRef.current + event.translationX;
        panTyRef.current = startPanTyRef.current + event.translationY;
        clampPan();
        applyTransform();
      });

    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onStart(() => {
        startScaleRef.current = scaleRef.current;
      })
      .onUpdate((event) => {
        scaleRef.current = clamp(startScaleRef.current * event.scale, 1, MAX_ZOOM);
        clampPan();
        applyTransform();
      });

    return Gesture.Simultaneous(pan, pinch);
  }, [applyTransform, clampPan]);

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
                style={[
                  styles.image,
                  {
                    // Cover: tamaño base fijo + centrado estatico en el marco (no se anima → sin jank).
                    width: base.width,
                    height: base.height,
                    left: (frame.width - base.width) / 2,
                    top: (frame.height - base.height) / 2,
                    // Zoom/pan solo por transform (compositor → fluido).
                    transform: [
                      { translateX: txAnim },
                      { translateY: tyAnim },
                      { scale: scaleAnim },
                    ],
                  },
                ]}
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
