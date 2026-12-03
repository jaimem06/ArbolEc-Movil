/**
 * Procesamiento de fotos antes de entrar al formulario de árbol.
 *
 * Los pickers nativos devuelven la foto a resolución completa (12MP+, a veces HEIC de WhatsApp).
 * Mantener esas imágenes en memoria y decodificarlas completas para pintar thumbnails es la causa
 * principal de los cierres forzados por falta de memoria (OOM) en campo. Aquí se redimensiona y
 * recomprime cada foto a un tamaño manejable antes de persistirla.
 *
 * Diseño offline-first: si la manipulación falla, se devuelve la URI original para no bloquear el
 * registro (mejor una foto pesada que perder el dato del técnico en campo).
 */

import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Lado mayor máximo del resultado. Bajar a 1600 si la latencia de procesamiento molesta. */
export const MAX_PHOTO_SIDE = 2048;
/** Calidad JPEG de salida. 0.7 mitiga la doble compresión cuando la foto se edita luego (editor recaptura a ~0.9). */
const OUTPUT_COMPRESS = 0.7;
/** Si la foto ya viene por debajo de MAX_PHOTO_SIDE y de este peso, se omite el resize (caso común, instantáneo). */
const SKIP_RESIZE_BYTES = 1_500_000;

/** Asset mínimo que necesitamos del picker para decidir si redimensionar. */
export type ProcessablePhoto = {
  uri: string;
  width?: number;
  height?: number;
  fileSize?: number;
};

/** Formatos que el backend acepta tal cual; cualquier otro (HEIC, GIF…) se recodifica a JPEG. */
const PASSTHROUGH_EXTENSION_RE = /\.(jpe?g|png|webp)$/i;

const isAlreadySmall = (asset: ProcessablePhoto): boolean => {
  const { width, height, fileSize } = asset;
  const path = String(asset.uri || '').split(/[?#]/)[0];
  if (!PASSTHROUGH_EXTENSION_RE.test(path)) return false;
  const withinDimensions =
    typeof width === 'number' &&
    typeof height === 'number' &&
    width <= MAX_PHOTO_SIDE &&
    height <= MAX_PHOTO_SIDE;
  const withinSize = typeof fileSize === 'number' && fileSize <= SKIP_RESIZE_BYTES;
  return withinDimensions && withinSize;
};

const resolveResize = (
  width?: number,
  height?: number,
): { width: number } | { height: number } | undefined => {
  // Sin dimensiones conocidas dejamos que el manipulador no recorte (resize por el lado conocido).
  if (typeof width !== 'number' || typeof height !== 'number') {
    return undefined;
  }
  if (width <= MAX_PHOTO_SIDE && height <= MAX_PHOTO_SIDE) {
    return undefined;
  }
  return width >= height ? { width: MAX_PHOTO_SIDE } : { height: MAX_PHOTO_SIDE };
};

/**
 * Redimensiona y recomprime una foto. Procesa una a la vez (el llamador controla la concurrencia).
 * @returns URI de la foto lista (procesada o, en fallback, la original).
 */
export const prepareTreePhoto = async (asset: ProcessablePhoto): Promise<string> => {
  const sourceUri = String(asset.uri || '').trim();
  if (!sourceUri) return sourceUri;

  // Foto ya pequeña y en un formato aceptado: evitar decodificarla. Cero trabajo en el caso típico.
  if (isAlreadySmall(asset)) {
    return sourceUri;
  }

  try {
    const resize = resolveResize(asset.width, asset.height);
    const context = ImageManipulator.manipulate(sourceUri);
    if (resize) {
      context.resize(resize);
    }
    const image = await context.renderAsync();
    const result = await image.saveAsync({
      compress: OUTPUT_COMPRESS,
      format: SaveFormat.JPEG,
      base64: false,
    });
    return result.uri || sourceUri;
  } catch (error) {
    console.warn('[photoProcessingService] No se pudo procesar la foto, se usa la original:', error);
    return sourceUri;
  }
};

/**
 * Borra el archivo temporal de origen del picker tras procesarlo, para no acumular cache.
 * Solo borra cuando el resultado difiere del origen: si se omitió el resize, la URI procesada
 * ES la del picker y borrarla destruiría la foto en uso.
 */
export const cleanupSourcePhoto = async (sourceUri: string, resultUri: string): Promise<void> => {
  const source = String(sourceUri || '').trim();
  if (!source || source === resultUri) return;
  try {
    await FileSystem.deleteAsync(source, { idempotent: true });
  } catch (error) {
    console.warn('[photoProcessingService] No se pudo limpiar el temporal del picker:', error);
  }
};
