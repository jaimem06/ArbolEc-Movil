/**
 * Selección y captura de fotos de árbol (galería y cámara).
 *
 * Centraliza el flujo que antes estaba duplicado en RegisterTreeScreen y MyRecordsScreen, y lo
 * blinda contra los fallos que provocaban cierres forzados:
 *  - Toda la operación va dentro de try-catch: un rechazo nativo (permiso revocado al volver de
 *    WhatsApp, error del bridge, OOM) se reporta como estado, nunca como excepción no atrapada.
 *  - Cada foto pasa por `prepareTreePhoto` (resize/recompresión) con concurrencia limitada para no
 *    decodificar varias imágenes completas a la vez.
 *  - Recuperación de resultado pendiente tras destrucción/recreación de la MainActivity en Android
 *    (memoria baja al volver de WhatsApp). Cubre CÁMARA **y** GALERÍA con un único marcador y un
 *    único consumidor: `getPendingResultAsync` devuelve el resultado del último picker (cámara o
 *    galería) y el primer consumidor lo drena, así que tener dos consumidores separados perdería la
 *    foto del otro flujo. Por eso se unifica aquí. El marcador guarda además el dueño (`owner`) para
 *    que una pantalla no recupere las fotos que lanzó otra (inventario vs. reporte ciudadano).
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
const PENDING_PICKER_WINDOW_MS = 10 * 60 * 1000;
/** Marcador único del último picker lanzado (tipo + timestamp), para recuperar su resultado. */
const LAST_PICKER_LAUNCH_KEY = '@arbolec:treePhotoPicker:lastPickerLaunch';

export type PickStatus = 'ok' | 'canceled' | 'permission-denied' | 'error';
export type PickerKind = 'camera' | 'gallery';
/** Pantalla que lanzó el picker; los marcadores anteriores a este campo se tratan como 'tree'. */
export type PickerOwner = 'tree' | 'citizenReport';

export type PickResult = {
  status: PickStatus;
  uris: string[];
  message?: string;
};

const GALLERY_PERMISSION_MESSAGE = 'Se necesita permiso para acceder a la galería.';
const CAMERA_PERMISSION_MESSAGE = 'Se necesita permiso para acceder a la cámara.';
/** Exportado para que la pantalla distinga "módulo nativo ausente" de un error genérico. */
export const NATIVE_UNAVAILABLE_MESSAGE = 'La función de fotos no está disponible en este dispositivo.';
const GENERIC_ERROR_MESSAGE = 'No se pudieron cargar las fotos. Intenta nuevamente.';

/** True mientras un picker está activo (await del launch): evita que el consumidor de foco corra en paralelo. */
let isPickerActive = false;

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

type PickerLaunchMark = { type: PickerKind; at: number; owner: PickerOwner };

const rememberPickerLaunch = async (type: PickerKind, owner: PickerOwner): Promise<void> => {
  try {
    await AsyncStorage.setItem(LAST_PICKER_LAUNCH_KEY, JSON.stringify({ type, at: Date.now(), owner }));
  } catch (error) {
    logNativePickerError('No se pudo registrar el inicio del picker:', error);
  }
};

const clearPickerLaunch = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(LAST_PICKER_LAUNCH_KEY);
  } catch (error) {
    logNativePickerError('No se pudo limpiar el marcador del picker:', error);
  }
};

/** Devuelve el marcador del último picker si es reciente (dentro de la ventana); si no, null. */
const readRecentPickerLaunch = async (): Promise<PickerLaunchMark | null> => {
  try {
    const raw = await AsyncStorage.getItem(LAST_PICKER_LAUNCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PickerLaunchMark>;
    const at = Number(parsed?.at);
    const type = parsed?.type;
    if (!Number.isFinite(at) || Date.now() - at > PENDING_PICKER_WINDOW_MS) return null;
    if (type !== 'camera' && type !== 'gallery') return null;
    const owner: PickerOwner = parsed?.owner === 'citizenReport' ? 'citizenReport' : 'tree';
    return { type, at, owner };
  } catch (error) {
    logNativePickerError('No se pudo leer el marcador del picker:', error);
    return null;
  }
};

/** Hay un resultado de picker (cámara o galería) potencialmente pendiente de recuperar en Android. */
export const hasRecentPendingPicker = async (owner: PickerOwner = 'tree'): Promise<boolean> =>
  Platform.OS === 'android' && !isPickerActive && (await readRecentPickerLaunch())?.owner === owner;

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
export const pickPhotosFromGallery = async (
  limit: number,
  owner: PickerOwner = 'tree',
): Promise<PickResult> => {
  if (!ImagePicker.launchImageLibraryAsync) {
    return { status: 'error', uris: [], message: NATIVE_UNAVAILABLE_MESSAGE };
  }

  try {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      return { status: 'permission-denied', uris: [], message: GALLERY_PERMISSION_MESSAGE };
    }

    await rememberPickerLaunch('gallery', owner);
    isPickerActive = true;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, limit),
      quality: PICKER_QUALITY,
    });

    const processed = await processPickerResult(result, 'Galería');
    await clearPickerLaunch();
    return processed;
  } catch (error) {
    logNativePickerError('Error al seleccionar fotos de galería:', error);
    // La Activity pudo destruirse durante la selección: intentar recuperar el resultado pendiente.
    const pendingResult = await consumePendingPickerPhotos({ ignoreActive: true, owner });
    if (pendingResult.status === 'ok') return pendingResult;
    await clearPickerLaunch();
    return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
  } finally {
    isPickerActive = false;
  }
};

/** Abre la cámara, redimensiona la foto tomada y devuelve su URI lista para el formulario. */
export const capturePhotoFromCamera = async (owner: PickerOwner = 'tree'): Promise<PickResult> => {
  if (!ImagePicker.launchCameraAsync) {
    return { status: 'error', uris: [], message: NATIVE_UNAVAILABLE_MESSAGE };
  }

  try {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      return { status: 'permission-denied', uris: [], message: CAMERA_PERMISSION_MESSAGE };
    }

    await rememberPickerLaunch('camera', owner);
    isPickerActive = true;

    const result = await ImagePicker.launchCameraAsync({
      quality: PICKER_QUALITY,
    });

    const processedResult = await processPickerResult(result, 'Cámara');
    await clearPickerLaunch();
    return processedResult;
  } catch (error) {
    logNativePickerError('Error al tomar foto con la cámara:', error);

    const pendingResult = await consumePendingPickerPhotos({ ignoreActive: true, owner });
    if (pendingResult.status === 'ok') {
      return pendingResult;
    }

    await clearPickerLaunch();
    return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
  } finally {
    isPickerActive = false;
  }
};

/**
 * Recupera el resultado de un picker (cámara o galería) pendiente tras recreación de la Activity en
 * Android. Lee `getPendingResultAsync` UNA sola vez (el resultado se drena al leerlo) y procesa los
 * assets — soporta la selección múltiple de galería porque `ImagePickerResult.assets` es un arreglo.
 * Si el picker lo lanzó otra pantalla (`owner` distinto) no lo toca: queda para su dueño.
 */
export const consumePendingPickerPhotos = async (
  options: { ignoreActive?: boolean; owner?: PickerOwner } = {},
): Promise<PickResult> => {
  if (Platform.OS !== 'android' || !ImagePicker.getPendingResultAsync) {
    return { status: 'canceled', uris: [] };
  }

  if (isPickerActive && !options.ignoreActive) {
    return { status: 'canceled', uris: [] };
  }

  const mark = await readRecentPickerLaunch();
  if (!mark || mark.owner !== (options.owner ?? 'tree')) {
    return { status: 'canceled', uris: [] };
  }

  try {
    const pendingResult = await ImagePicker.getPendingResultAsync();
    if (!pendingResult) {
      await clearPickerLaunch();
      return { status: 'canceled', uris: [] };
    }

    if (isPendingErrorResult(pendingResult)) {
      logNativePickerError('Resultado pendiente del picker con error:', pendingResult);
      await clearPickerLaunch();
      return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
    }

    const processedResult = await processPickerResult(pendingResult, `Pendiente ${mark.type}`);
    await clearPickerLaunch();
    return processedResult;
  } catch (error) {
    logNativePickerError('Error al recuperar resultado pendiente del picker:', error);
    await clearPickerLaunch();
    return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
  }
};
