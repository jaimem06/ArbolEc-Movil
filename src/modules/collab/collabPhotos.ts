import * as FileSystem from 'expo-file-system/legacy';

/**
 * Fotos por la red P2P. Una foto local viaja una sola vez como data URI con su nombre de archivo
 * (`data:image/jpeg;name=<archivo>;base64,<datos>`); después se envía solo la ruta y cada
 * dispositivo la resuelve contra su copia local por nombre de archivo.
 */

const WIRE_PREFIX = 'data:image';
/** Una foto procesada pesa ~0,5-1 MB; por encima de esto se descarta (probable dato corrupto). */
const MAX_WIRE_PHOTO_CHARS = 20 * 1024 * 1024;

export const isWirePhoto = (uri: unknown): uri is string => typeof uri === 'string' && uri.startsWith(WIRE_PREFIX);

const isLocalFile = (uri: string): boolean => uri.startsWith('file://') || uri.startsWith('/');

/** Nombre de archivo seguro: sin rutas ni caracteres raros (el nombre llega de otro dispositivo). */
export const sanitizeFileName = (name: string): string => {
  const base = (name || '').split(/[\\/]/).pop() || '';
  const clean = base.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '');
  return clean.slice(-120) || `photo_${Date.now()}.jpeg`;
};

export const fileNameOf = (uri: string): string => (uri || '').split('?')[0].split('/').pop() || '';

export const parseWirePhoto = (uri: string): { fileName: string; base64: string } | null => {
  if (!isWirePhoto(uri)) return null;
  const commaIndex = uri.indexOf('base64,');
  if (commaIndex === -1) return null;
  const header = uri.slice(0, commaIndex);
  const base64 = uri.slice(commaIndex + 'base64,'.length);
  const nameMatch = header.match(/;name=([^;]+);/);
  const extension = header.match(/^data:image\/([A-Za-z0-9]+)/)?.[1] || 'jpeg';
  return {
    fileName: sanitizeFileName(nameMatch?.[1] || `collab_tmp_${Date.now()}.${extension}`),
    base64,
  };
};

export type WireEncodeOptions = {
  /** Todas como datos (p. ej. al que se acaba de unir) sin tocar `alreadyShared`. */
  force?: boolean;
  /** Nombres (saneados) que el receptor ya tiene: viajan como ruta aunque se fuerce. */
  knownNames?: Set<string>;
  /** Caracteres de datos que quedan para este mensaje; agotados, las fotos viajan como ruta. */
  budget?: { chars: number };
};

/**
 * Prepara las fotos para enviarlas. `alreadyShared` contiene las rutas que todos los pares ya tienen
 * (enviadas antes o recibidas de la red): esas viajan como ruta.
 */
export const encodePhotosForWire = async (
  uris: unknown,
  alreadyShared: Set<string>,
  options: WireEncodeOptions = {},
): Promise<string[]> => {
  if (!Array.isArray(uris)) return [];
  return Promise.all(uris.map(async (uri: unknown) => {
    if (typeof uri !== 'string') return '';
    if (!isLocalFile(uri) || (!options.force && alreadyShared.has(uri))) return uri;
    const fileName = sanitizeFileName(fileNameOf(uri));
    if (options.knownNames?.has(fileName)) return uri;
    if (options.budget && options.budget.chars <= 0) return uri;
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      if (options.budget) {
        // Un JOIN_ACK con toda la cola en base64 podía pasar de 50 MB y agotar la memoria.
        if (base64.length > options.budget.chars) return uri;
        options.budget.chars -= base64.length;
      }
      const extension = (fileName.split('.').pop() || 'jpeg').toLowerCase();
      if (!options.force) alreadyShared.add(uri);
      return `${WIRE_PREFIX}/${extension};name=${fileName};base64,${base64}`;
    } catch {
      return uri;
    }
  })).then((list) => list.filter(Boolean));
};

/**
 * Convierte las fotos recibidas en rutas locales: los datos se escriben en caché (y se registran en
 * `received` para no reenviarlos como datos) y las rutas se resuelven por nombre contra `currentLocal`.
 */
export const decodeIncomingPhotos = async (
  uris: unknown,
  currentLocal: string[] | undefined,
  received: Set<string>,
): Promise<string[]> => {
  if (!Array.isArray(uris)) return [];
  const locals = currentLocal || [];
  // 1) Escribir primero los datos: una ruta del mismo lote puede referirse a una foto que llega aquí.
  const written = await Promise.all(uris.map(async (uri: unknown) => {
    if (!isWirePhoto(uri)) return null;
    const parsed = parseWirePhoto(uri);
    if (!parsed || !parsed.base64 || uri.length > MAX_WIRE_PHOTO_CHARS) return '';
    const localPath = `${FileSystem.cacheDirectory}${parsed.fileName}`;
    try {
      await FileSystem.writeAsStringAsync(localPath, parsed.base64, { encoding: FileSystem.EncodingType.Base64 });
      received.add(localPath);
      return localPath;
    } catch {
      return '';
    }
  }));
  // 2) Resolver las rutas contra las copias locales.
  const decoded = uris.map((uri: unknown, index: number) => {
    if (written[index] !== null) return written[index] as string;
    if (typeof uri !== 'string' || !uri) return '';
    if (isLocalFile(uri)) {
      const rawName = fileNameOf(uri);
      if (rawName) {
        // Se compara el nombre saneado: es el que se usó al escribir la copia recibida.
        const name = sanitizeFileName(rawName);
        const match = locals.find((local) => sanitizeFileName(fileNameOf(local)) === name);
        if (match) return match;
        const cached = `${FileSystem.cacheDirectory}${name}`;
        if (received.has(cached)) return cached;
      }
    }
    return uri;
  });
  // Nunca dejar datos base64 en el formulario: se persistirían tal cual en SQLite.
  return decoded.filter((uri) => uri && !isWirePhoto(uri));
};
