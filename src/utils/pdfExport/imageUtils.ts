/**
 * Utilidades para manejo de imágenes en exportación PDF
 * Convierte URIs de imágenes locales a Base64 para uso en HTML
 */
import * as FileSystem from 'expo-file-system/legacy';
import { Asset } from 'expo-asset';

/**
 * Convierte una URI de imagen local a formato Base64 data URI
 * @param uri - URI de la imagen (file:// o content://)
 * @returns Data URI en formato base64 o null si falla
 */
export const imageToBase64 = async (uri: string): Promise<string | null> => {
  try {
    // Si ya es una data URI base64, retornarla directamente
    if (uri.startsWith('data:')) {
      return uri;
    }

    // Si es una URL http/https, retornarla directamente (funcionará en el HTML)
    if (uri.startsWith('http://') || uri.startsWith('https://')) {
      return uri;
    }

    // Leer el archivo y convertir a base64
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    // Detectar el tipo MIME basado en la extensión
    const mimeType = getMimeType(uri);
    
    return `data:${mimeType};base64,${base64}`;
  } catch (error) {
    console.warn('Error converting image to base64:', uri, error);
    return null;
  }
};

/**
 * Convierte múltiples URIs de imágenes a Base64
 * @param uris - Array de URIs de imágenes
 * @returns Array de data URIs en base64 (excluye las que fallaron)
 */
export const imagesToBase64 = async (uris: string[]): Promise<string[]> => {
  const results = await Promise.all(uris.map(imageToBase64));
  return results.filter((result): result is string => result !== null);
};

/**
 * Carga el logo horizontal de Árbol Ec y lo convierte a Base64
 * @returns Data URI del logo en base64 o null si falla
 */
export const getLogoBase64 = async (): Promise<string | null> => {
  try {
    const asset = Asset.fromModule(require('@assets/logo-horiz.png'));
    await asset.downloadAsync();
    
    if (asset.localUri) {
      return await imageToBase64(asset.localUri);
    }
    return null;
  } catch (error) {
    console.warn('Error loading logo:', error);
    return null;
  }
};

/**
 * Carga el logo de Árbol Ec para el header y lo convierte a Base64
 * @returns Data URI del logo en base64 o null si falla
 */
export const getHeaderLogoBase64 = async (): Promise<string | null> => {
  try {
    const asset = Asset.fromModule(require('@assets/logo-arbol-ec.png'));
    await asset.downloadAsync();
    
    if (asset.localUri) {
      return await imageToBase64(asset.localUri);
    }
    return null;
  } catch (error) {
    console.warn('Error loading header logo:', error);
    return null;
  }
};

/**
 * Determina el tipo MIME basado en la extensión del archivo
 */
const getMimeType = (uri: string): string => {
  const extension = uri.split('.').pop()?.toLowerCase();
  
  switch (extension) {
    case 'png':
      return 'image/png';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    case 'bmp':
      return 'image/bmp';
    case 'jpg':
    case 'jpeg':
    default:
      return 'image/jpeg';
  }
};
