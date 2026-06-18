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

import * as ImagePicker from 'expo-image-picker';
import { cleanupSourcePhoto, prepareTreePhoto, type ProcessablePhoto } from './photoProcessingService';

/** Calidad de captura del picker. Comprime el JPEG; el resize real lo hace photoProcessingService. */
const PICKER_QUALITY = 0.7;
/** Máximo de fotos procesadas en paralelo: balance entre velocidad y pico de memoria. */
const PROCESS_CONCURRENCY = 3;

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

    if (result.canceled || !result.assets?.length) {
      return { status: 'canceled', uris: [] };
    }

    const uris = await processAssets(result.assets);
    return { status: 'ok', uris };
  } catch (error) {
    console.warn('[treePhotoPicker] Error al seleccionar fotos de galería:', error);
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

    const result = await ImagePicker.launchCameraAsync({
      quality: PICKER_QUALITY,
    });

    if (result.canceled || !result.assets?.length) {
      return { status: 'canceled', uris: [] };
    }

    const uris = await processAssets(result.assets);
    return { status: 'ok', uris };
  } catch (error) {
    console.warn('[treePhotoPicker] Error al tomar foto con la cámara:', error);
    return { status: 'error', uris: [], message: GENERIC_ERROR_MESSAGE };
  }
};
