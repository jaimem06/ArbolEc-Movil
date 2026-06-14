import { Image } from 'react-native';
import * as FileSystem from 'expo-file-system';

export type Size = {
  width: number;
  height: number;
};

export const MAX_CAPTURE_SIDE = 1600;
export const FALLBACK_IMAGE_SIZE: Size = { width: 3, height: 4 };

export const isRemoteUri = (uri: string): boolean => /^https?:\/\//i.test(uri);

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

export const getUriExtension = (uri: string): string => {
  const cleanUri = uri.split('?')[0].toLowerCase();
  const match = cleanUri.match(/\.(jpg|jpeg|png|webp|heic)$/i);
  const extension = match?.[1] || 'jpg';
  return extension === 'jpeg' || extension === 'heic' ? 'jpg' : extension;
};

export const getImageSize = (uri: string): Promise<Size> =>
  new Promise(resolve => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      () => resolve(FALLBACK_IMAGE_SIZE),
    );
  });

/**
 * Descarga una imagen remota a un archivo local temporal para poder editarla
 * (recortar / poner pin). Siempre descarga: no hay cache por URL.
 */
export const downloadRemoteImage = async (
  uri: string,
  subdir: string = 'photo_editor',
): Promise<string> => {
  const baseDir = (FileSystem as any).cacheDirectory ?? (FileSystem as any).documentDirectory;
  if (!baseDir) return uri;

  const targetDir = `${baseDir}${subdir}`;
  const targetDirInfo = await FileSystem.getInfoAsync(targetDir);
  if (!targetDirInfo.exists) {
    await FileSystem.makeDirectoryAsync(targetDir, { intermediates: true });
  }

  const extension = getUriExtension(uri);
  const destination = `${targetDir}/${Date.now()}_${Math.random().toString(36).slice(2)}.${extension}`;
  const result = await FileSystem.downloadAsync(uri, destination);
  return result.uri;
};

/**
 * Resolución de captura acotada: limita el lado mayor a MAX_CAPTURE_SIDE
 * manteniendo el aspecto, para no exceder memoria al renderizar con captureRef.
 */
export const computeCaptureSize = (natural: Size): Size => {
  const largestSide = Math.max(natural.width, natural.height);
  const scale = largestSide > MAX_CAPTURE_SIDE ? MAX_CAPTURE_SIDE / largestSide : 1;
  return {
    width: Math.max(1, Math.round(natural.width * scale)),
    height: Math.max(1, Math.round(natural.height * scale)),
  };
};
