import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// Gestos con react-native-gesture-handler (misma libreria que el source). `.runOnJS(true)` corre los
// callbacks en el hilo JS en vez de como worklets: evita reanimated (que crashea aqui) conservando la
// deteccion multi-touch nativa.
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { captureRef } from 'react-native-view-shot';
import { borderRadius, colors, globalTextStyles, shadows, spacing } from '@styles/theme';

type Size = {
  width: number;
  height: number;
};

type MarkerPosition = {
  x: number;
  y: number;
};

interface PhotoMarkerEditorModalProps {
  visible: boolean;
  sourceUri?: string | null;
  onSaveMarked: (uri: string) => void;
  /** Opcional: solo se muestra "Sin marca" si se provee (flujo legacy de apertura automática). */
  onSaveOriginal?: () => void;
  onCancel: () => void;
  onError?: (message: string) => void;
}

const MARKER_HALO_SIZE = 62;
const MARKER_SIZE = 52;
const MIN_MARKER_SCALE = 0.45;
const MAX_MARKER_SCALE = 1.6;
const MARKER_HIT_SLOP = 18;
const MAX_CAPTURE_SIDE = 1600;
const FALLBACK_IMAGE_SIZE: Size = { width: 3, height: 4 };

const isRemoteUri = (uri: string): boolean => /^https?:\/\//i.test(uri);

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const getUriExtension = (uri: string): string => {
  const cleanUri = uri.split('?')[0].toLowerCase();
  const match = cleanUri.match(/\.(jpg|jpeg|png|webp|heic)$/i);
  const extension = match?.[1] || 'jpg';
  return extension === 'jpeg' || extension === 'heic' ? 'jpg' : extension;
};

const getImageSize = (uri: string): Promise<Size> =>
  new Promise(resolve => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      () => resolve(FALLBACK_IMAGE_SIZE),
    );
  });

const downloadRemoteImage = async (uri: string): Promise<string> => {
  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!baseDir) return uri;

  const markerDir = `${baseDir}photo_marker`;
  const markerDirInfo = await FileSystem.getInfoAsync(markerDir);
  if (!markerDirInfo.exists) {
    await FileSystem.makeDirectoryAsync(markerDir, { intermediates: true });
  }

  const extension = getUriExtension(uri);
  const destination = `${markerDir}/${Date.now()}_${Math.random().toString(36).slice(2)}.${extension}`;
  const result = await FileSystem.downloadAsync(uri, destination);
  return result.uri;
};

export default function PhotoMarkerEditorModal({
  visible,
  sourceUri,
  onSaveMarked,
  onSaveOriginal,
  onCancel,
  onError,
}: PhotoMarkerEditorModalProps) {
  const insets = useSafeAreaInsets();
  const captureContainerRef = useRef<View>(null);
  const [workingUri, setWorkingUri] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<Size>(FALLBACK_IMAGE_SIZE);
  const [stageSize, setStageSize] = useState<Size>({ width: 0, height: 0 });
  const [marker, setMarker] = useState<MarkerPosition>({ x: 0.5, y: 0.5 });
  const [markerScale, setMarkerScale] = useState(1);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isImageLoaded, setIsImageLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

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
      setMarker({ x: 0.5, y: 0.5 });
      setMarkerScale(1);

      try {
        const nextUri = isRemoteUri(cleanUri) ? await downloadRemoteImage(cleanUri) : cleanUri;
        const nextSize = await getImageSize(nextUri);
        if (cancelled) return;
        setWorkingUri(nextUri);
        setNaturalSize(nextSize);
      } catch (error) {
        console.warn('[PhotoMarkerEditorModal] Error preparing image:', error);
        if (!cancelled) {
          setWorkingUri(cleanUri);
          setNaturalSize(FALLBACK_IMAGE_SIZE);
          onError?.('No se pudo preparar la foto para marcarla. Puedes guardarla sin marca.');
        }
      } finally {
        if (!cancelled) setIsPreparing(false);
      }
    };

    prepareImage();

    return () => {
      cancelled = true;
    };
  }, [onError, sourceUri, visible]);

  const imageFrame = useMemo<Size>(() => {
    if (stageSize.width <= 0 || stageSize.height <= 0) return { width: 0, height: 0 };

    const imageAspect = naturalSize.width / naturalSize.height;
    const stageAspect = stageSize.width / stageSize.height;

    if (imageAspect >= stageAspect) {
      return {
        width: stageSize.width,
        height: stageSize.width / imageAspect,
      };
    }

    return {
      width: stageSize.height * imageAspect,
      height: stageSize.height,
    };
  }, [naturalSize, stageSize]);

  const captureSize = useMemo<Size>(() => {
    const largestSide = Math.max(naturalSize.width, naturalSize.height);
    const scale = largestSide > MAX_CAPTURE_SIDE ? MAX_CAPTURE_SIDE / largestSide : 1;
    return {
      width: Math.max(1, Math.round(naturalSize.width * scale)),
      height: Math.max(1, Math.round(naturalSize.height * scale)),
    };
  }, [naturalSize]);

  const isReadyToCapture = Boolean(
    workingUri &&
    !isPreparing &&
    isImageLoaded &&
    imageFrame.width > 0 &&
    imageFrame.height > 0,
  );

  // Espejos sincronos de estado/medidas para leerlos dentro de los callbacks de gesto.
  const markerRef = useRef(marker);
  const markerScaleRef = useRef(markerScale);
  const frameWRef = useRef(0);
  const frameHRef = useRef(0);
  useEffect(() => { markerRef.current = marker; }, [marker]);
  useEffect(() => { markerScaleRef.current = markerScale; }, [markerScale]);
  useEffect(() => {
    frameWRef.current = imageFrame.width;
    frameHRef.current = imageFrame.height;
  }, [imageFrame]);

  // Snapshot al iniciar cada gesto (igual que el source).
  const isOnMarkerRef = useRef(false);
  const dragStartXRef = useRef(0.5);
  const dragStartYRef = useRef(0.5);
  const pinchStartScaleRef = useRef(1);

  // Gestos identicos al source: arrastrar el PIN (solo si el toque empieza sobre el) + pinch para
  // agrandarlo/achicarlo. `.runOnJS(true)` => callbacks en hilo JS, sin worklets.
  const markerGesture = useMemo(() => {
    const panGesture = Gesture.Pan()
      .maxPointers(1)
      .runOnJS(true)
      .onBegin((event) => {
        // Hit-test: el toque debe empezar sobre el pin (con holgura) para arrastrarlo.
        const haloSizeNow = MARKER_HALO_SIZE * markerScaleRef.current;
        const tipX = markerRef.current.x * frameWRef.current;
        const tipY = markerRef.current.y * frameHRef.current;
        const halfWidth = haloSizeNow / 2 + MARKER_HIT_SLOP;
        const withinX = event.x >= tipX - halfWidth && event.x <= tipX + halfWidth;
        const withinY =
          event.y >= tipY - haloSizeNow - MARKER_HIT_SLOP && event.y <= tipY + MARKER_HIT_SLOP;
        isOnMarkerRef.current = withinX && withinY;
        dragStartXRef.current = markerRef.current.x;
        dragStartYRef.current = markerRef.current.y;
      })
      .onUpdate((event) => {
        if (!isOnMarkerRef.current) return;
        if (frameWRef.current <= 0 || frameHRef.current <= 0) return;
        const nextX = clamp(dragStartXRef.current + event.translationX / frameWRef.current, 0, 1);
        const nextY = clamp(dragStartYRef.current + event.translationY / frameHRef.current, 0, 1);
        markerRef.current = { x: nextX, y: nextY };
        setMarker({ x: nextX, y: nextY });
      });

    const pinchGesture = Gesture.Pinch()
      .runOnJS(true)
      .onStart(() => {
        pinchStartScaleRef.current = markerScaleRef.current;
      })
      .onUpdate((event) => {
        const raw = pinchStartScaleRef.current * event.scale;
        const next = clamp(raw, MIN_MARKER_SCALE, MAX_MARKER_SCALE);
        const rounded = Math.round(next * 100) / 100;
        if (rounded !== markerScaleRef.current) {
          markerScaleRef.current = rounded;
          setMarkerScale(rounded);
        }
      });

    return Gesture.Simultaneous(panGesture, pinchGesture);
  }, []);

  const handleStageLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setStageSize({ width, height });
  }, []);

  const handleSaveMarked = useCallback(async () => {
    if (!captureContainerRef.current || !isReadyToCapture) return;

    try {
      setIsSaving(true);
      const capturedUri = await captureRef(captureContainerRef, {
        format: 'jpg',
        quality: 0.92,
        result: 'tmpfile',
        width: captureSize.width,
        height: captureSize.height,
      });
      onSaveMarked(capturedUri);
    } catch (error) {
      console.warn('[PhotoMarkerEditorModal] Error capturing marked photo:', error);
      onError?.('No se pudo guardar la foto con el pin. Intenta nuevamente o guárdala sin marca.');
    } finally {
      setIsSaving(false);
    }
  }, [captureSize, isReadyToCapture, onError, onSaveMarked]);

  const haloSize = MARKER_HALO_SIZE * markerScale;
  const iconSize = MARKER_SIZE * markerScale;
  const markerStyle = {
    width: haloSize,
    height: haloSize,
    left: marker.x * imageFrame.width - haloSize / 2,
    top: marker.y * imageFrame.height - haloSize + 3 * markerScale,
  };
  const markerIconStyle = { left: (haloSize - iconSize) / 2 };

  const originalSaveDisabled = isSaving || !sourceUri;
  const markedSaveDisabled = !isReadyToCapture || isPreparing || isSaving;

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
          <Text style={styles.title}>Señalar árbol</Text>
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

          {workingUri && imageFrame.width > 0 && imageFrame.height > 0 && (
            <GestureDetector gesture={markerGesture}>
            <View
              ref={captureContainerRef}
              collapsable={false}
              style={[styles.captureContainer, { width: imageFrame.width, height: imageFrame.height }]}
            >
              <Image
                source={{ uri: workingUri }}
                style={StyleSheet.absoluteFill}
                resizeMode="stretch"
                onLoad={(event) => {
                  const loadedSource = event.nativeEvent.source;
                  if (loadedSource?.width && loadedSource?.height) {
                    setNaturalSize({
                      width: loadedSource.width,
                      height: loadedSource.height,
                    });
                  }
                  setIsImageLoaded(true);
                }}
              />
              <View pointerEvents="none" style={[styles.markerContainer, markerStyle]}>
                <MaterialCommunityIcons
                  name="map-marker"
                  size={haloSize}
                  color={colors.text.white}
                  style={styles.markerHalo}
                />
                <MaterialCommunityIcons
                  name="map-marker"
                  size={iconSize}
                  color={colors.status.error}
                  style={[styles.markerIcon, markerIconStyle]}
                />
              </View>
            </View>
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
          {onSaveOriginal && (
            <TouchableOpacity
              style={[styles.button, styles.secondaryButton, originalSaveDisabled && styles.disabledButton]}
              onPress={onSaveOriginal}
              activeOpacity={0.85}
              disabled={originalSaveDisabled}
            >
              <Text style={styles.secondaryButtonText}>Sin marca</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.button, styles.primaryButton, markedSaveDisabled && styles.disabledButton]}
            onPress={handleSaveMarked}
            activeOpacity={0.85}
            disabled={markedSaveDisabled}
          >
            <MaterialCommunityIcons name="map-marker-check" size={18} color={colors.primary.dark} />
            <Text style={styles.primaryButtonText}>{isSaving ? 'Guardando' : 'Guardar pin'}</Text>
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
  title: {
    ...globalTextStyles.heading3,
    color: colors.text.white,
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
  captureContainer: {
    overflow: 'hidden',
    backgroundColor: colors.background.dark,
  },
  markerContainer: {
    position: 'absolute',
    width: MARKER_HALO_SIZE,
    height: MARKER_HALO_SIZE,
  },
  markerHalo: {
    position: 'absolute',
    left: 0,
    top: 0,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  markerIcon: {
    position: 'absolute',
    left: (MARKER_HALO_SIZE - MARKER_SIZE) / 2,
    top: 4,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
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
  secondaryButton: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'rgba(255,255,255,0.08)',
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
  secondaryButtonText: {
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
