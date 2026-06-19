/**
 * Selección y captura de fotos de árbol (galería y cámara).
 *
 * Centraliza el flujo que antes estaba duplicado en RegisterTreeScreen y MyRecordsScreen, y lo
 * blinda contra los fallos que provocaban cierres forzados:
 *  - Toda la operación va dentro de try-catch: un rechazo nativo (permiso revocado al volver de
 *    WhatsApp, error del bridge, OOM) se reporta como estado, nunca como excepción no atrapada.
 *  - Cada foto pasa por `prepareTreePhoto` (resize/recompresión) con concurrencia limitada para no
 *    decodificar varias imágenes completas a la vez.
 *
 * El llamador (pantalla) decide cómo mostrar el feedback según el `status`.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { cleanupSourcePhoto, prepareTreePhoto, type ProcessablePhoto } from './photoProcessingService';

/** Calidad de captura del picker. Comprime el JPEG; el resize real lo hace photoProcessingService. */
const PICKER_QUALITY = 0.7;
/** Máximo de fotos procesadas en paralelo: balance entre velocidad y pico de memoria. */
const PROCESS_CONCURRENCY = 3;
/** Ventana para aceptar un resultado pendiente tras destrucción/recreación de MainActivity. */
const PENDING_CAMERA_WINDOW_MS = 10 * 60 * 1000;
const LAST_CAMERA_LAUNCH_KEY = '@arbolec:treePhotoPicker:lastCameraLaunchAt';

export type PickStatus = 'ok' | 'canceled' | 'permission-denied' | 'error';

export type PickResult = {
  status: PickStatus;
  uris: string[];
  message?: string;
};

const GALLERY_PERMISSION_MESSAGE = 'Se necesita permiso para acceder a la galería.';
const CAMERA_PERMISSION_MESSAGE = 'Se necesita permiso para acceder a la cámara.';
const NATIVE_UNAVAILABLE_MESSAGE = 'La función de fotos no está disponible en este dispositivo.';
const GENERIC_ERROR_MESSAGE = 'No se pudieron cargar las fotos. Intenta nuevamente.';

let isCameraCaptureActive = false;

const getErrorField = (error: unknown, field: string): unknown => {
  if (!error || typeof error !== 'object') return undefined;
  return (error as Record<string, unknown>)[field];
};

const describeNativeError = (error: unknown) => ({
  code: getErrorField(error, 'code'),
  name: getErrorField(error, 'name'),
  message: getErrorField(error, 'message') ?? String(error),
  exception: getErrorField(error, 'exception'),
  stack: getErrorField(error, 'stack'),
});

const logNativePickerError = (scope: string, error: unknown) => {
  console.warn(`[treePhotoPicker] ${scope}`, describeNativeError(error));
};

const rememberCameraLaunch = async (): Promise<void> => {
  try {
    await AsyncStorage.setItem(LAST_CAMERA_LAUNCH_KEY, String(Date.now()));
  } catch (error) {
    logNativePickerError('No se pudo registrar el inicio de cámara:', error);
  }
};

const clearCameraLaunch = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(LAST_CAMERA_LAUNCH_KEY);
  } catch (error) {
    logNativePickerError('No se pudo limpiar el marcador de cámara:', error);
  }
};

const hasRecentCameraLaunch = async (): Promise<boolean> => {
  try {
    const raw = await AsyncStorage.getItem(LAST_CAMERA_LAUNCH_KEY);
    const timestamp = Number(raw);
    return Number.isFinite(timestamp) && Date.now() - timestamp <= PENDING_CAMERA_WINDOW_MS;
  } catch (error) {
    logNativePickerError('No se pudo leer el marcador de cámara:', error);
    return false;
  }
};

export const hasRecentPendingCameraCapture = async (): Promise<boolean> =>
  Platform.OS === 'android' && !isCameraCaptureActive && (await hasRecentCameraLaunch());

const isPendingErrorResult = (
  result: ImagePicker.ImagePickerResult | ImagePicker.ImagePickerErrorResult | null,
): result is ImagePicker.ImagePickerErrorResult =>
  Boolean(result && typeof (result as ImagePicker.ImagePickerErrorResult).code === 'string');

const normalizeAssets = (
  assets: ImagePicker.ImagePickerAsset[] | null | undefined,
): ImagePicker.ImagePickerAsset[] =>
  (assets ?? []).filter(asset => typeof asset?.uri === 'string' && asset.uri.trim().length > 0);

/** Procesa los assets con concurrencia acotada y limpia los temporales de origen. */
const processAssets = async (assets: ImagePicker.ImagePickerAsset[]): Promise<string[]> => {
  const results: string[] = new Array(assets.length);
  let cursor = 0;

  const worker = async () => {
    while (cursor < assets.length) {
      const index = cursor++;
      const asset = assets[index];
      const source: ProcessablePhoto = {
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
        fileSize: asset.fileSize ?? undefined,
      };
      const processedUri = await prepareTreePhoto(source);
      await cleanupSourcePhoto(asset.uri, processedUri);
      results[index] = processedUri;
    }
  };

  const workerCount = Math.min(PROCESS_CONCURRENCY, assets.length);
  await Promise.all(Array.from({ length: workerCount }, worker));
  return results.filter(uri => Boolean(uri && uri.trim()));
};

const processPickerResult = async (
  result: ImagePicker.ImagePickerResult,
  scope: string,
): Promise<PickResult> => {
  if (result.canceled) {
    return { status: 'canceled', uris: [] };
  }

  const assets = normalizeAssets(result.assets);
  if (!assets.length) {
    logNativePickerError(`${scope}: resultado sin assets válidos`, {
      code: 'EMPTY_ASSETS',
      message: 'ImagePicker devolvió éxito sin URIs procesables.',
    });
    return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
  }

  const uris = await processAssets(assets);
  if (!uris.length) {
    logNativePickerError(`${scope}: procesamiento sin URIs`, {
      code: 'EMPTY_PROCESSED_URIS',
      message: 'Las fotos seleccionadas no generaron URIs locales.',
    });
    return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
  }

  return { status: 'ok', uris };
};

/**
 * Abre la galería (selección múltiple hasta `limit`), redimensiona las fotos elegidas y devuelve
 * sus URIs listas para el formulario.
 */
export const pickPhotosFromGallery = async (limit: number): Promise<PickResult> => {
  if (!ImagePicker.launchImageLibraryAsync) {
    return { status: 'error', uris: [], message: NATIVE_UNAVAILABLE_MESSAGE };
  }

  try {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      return { status: 'permission-denied', uris: [], message: GALLERY_PERMISSION_MESSAGE };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, limit),
      quality: PICKER_QUALITY,
    });

    return await processPickerResult(result, 'Galería');
  } catch (error) {
    logNativePickerError('Error al seleccionar fotos de galería:', error);
    return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
  }
};

/** Abre la cámara, redimensiona la foto tomada y devuelve su URI lista para el formulario. */
export const capturePhotoFromCamera = async (): Promise<PickResult> => {
  if (!ImagePicker.launchCameraAsync) {
    return { status: 'error', uris: [], message: NATIVE_UNAVAILABLE_MESSAGE };
  }

  try {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      return { status: 'permission-denied', uris: [], message: CAMERA_PERMISSION_MESSAGE };
    }

    await rememberCameraLaunch();
    isCameraCaptureActive = true;

    const result = await ImagePicker.launchCameraAsync({
      quality: PICKER_QUALITY,
    });

    const processedResult = await processPickerResult(result, 'Cámara');
    await clearCameraLaunch();
    return processedResult;
  } catch (error) {
    logNativePickerError('Error al tomar foto con la cámara:', error);

    const pendingResult = await consumePendingCameraPhoto({ ignoreActiveCapture: true });
    if (pendingResult.status === 'ok') {
      return pendingResult;
    }

    await clearCameraLaunch();
    return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
  } finally {
    isCameraCaptureActive = false;
  }
};

/** Recupera una foto de cámara pendiente tras recreación de Activity en Android. */
export const consumePendingCameraPhoto = async (
  options: { ignoreActiveCapture?: boolean } = {},
): Promise<PickResult> => {
  if (Platform.OS !== 'android' || !ImagePicker.getPendingResultAsync) {
    return { status: 'canceled', uris: [] };
  }

  if (isCameraCaptureActive && !options.ignoreActiveCapture) {
    return { status: 'canceled', uris: [] };
  }

  const isRecent = await hasRecentCameraLaunch();
  if (!isRecent) {
    return { status: 'canceled', uris: [] };
  }

  try {
    const pendingResult = await ImagePicker.getPendingResultAsync();
    if (!pendingResult) {
      await clearCameraLaunch();
      return { status: 'canceled', uris: [] };
    }

    if (isPendingErrorResult(pendingResult)) {
      logNativePickerError('Resultado pendiente de cámara con error:', pendingResult);
      await clearCameraLaunch();
      return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
    }

    const processedResult = await processPickerResult(pendingResult, 'Cámara pendiente');
    await clearCameraLaunch();
    return processedResult;
  } catch (error) {
    logNativePickerError('Error al recuperar foto pendiente de cámara:', error);
    await clearCameraLaunch();
    return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
  }
};
