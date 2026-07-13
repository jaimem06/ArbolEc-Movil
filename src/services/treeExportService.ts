import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  getLocalTreeForExport,
  markLocalTreeExported,
} from '@modules/drawer/presentation/screens/RegisterTree/data/localTreeService';
import { parseStoredSyncError } from './treeSyncRetryService';
import { enumToLabel, parseObservaciones } from '../modules/drawer/presentation/screens/RegisterTree/utils/registrationStatus';

/**
 * Exporta un árbol local a un JSON portable y autocontenido. Salida del flujo de resiliencia cuando
 * un árbol queda en "necesita atención" y el backend lo sigue rechazando: el usuario lo exporta para
 * reconstruirlo en web u otro dispositivo, y luego puede descartarlo manualmente. No borra nada.
 */

export const TREE_EXPORT_SCHEMA = 'ArbolEcTreeExport';
export const TREE_EXPORT_SCHEMA_VERSION = 1;

export interface TreeExportResult {
  ok: boolean;
  /** true si se abrió el diálogo de compartir; false si solo se guardó el archivo. */
  shared: boolean;
  fileUri?: string;
  message?: string;
}

const EXPORT_DIR = `${FileSystem.cacheDirectory}tree_exports/`;

const ensureExportDir = async (): Promise<void> => {
  const info = await FileSystem.getInfoAsync(EXPORT_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(EXPORT_DIR, { intermediates: true });
  }
};

const safeFileSegment = (value: string): string =>
  value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'arbol';

const inferMimeType = (uri: string): string | null => {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return null;
};

const safeParseJson = (raw?: string | null): unknown => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

interface ExportedPhoto {
  filename: string;
  mimeType: string | null;
  isPrincipal: boolean;
  /** Fotos locales: contenido en base64 (autocontenido). */
  base64?: string;
  /** Fotos ya en el servidor (adopciones): referencia por URL. */
  remoteUrl?: string;
  /** Si no se pudo leer el archivo local: se exporta la ruta como referencia. */
  localPath?: string;
}

const buildPhotoEntries = async (
  photoUris: string[],
  principalUri?: string | null,
): Promise<ExportedPhoto[]> => {
  const entries: ExportedPhoto[] = [];
  for (const uri of photoUris) {
    const filename = uri.split('/').pop() || 'foto';
    const isPrincipal = Boolean(principalUri) && uri === principalUri;
    const mimeType = inferMimeType(uri);

    if (uri.startsWith('http://') || uri.startsWith('https://')) {
      entries.push({ filename, mimeType, isPrincipal, remoteUrl: uri });
      continue;
    }
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      entries.push({ filename, mimeType, isPrincipal, base64 });
    } catch (err) {
      console.warn('[treeExportService] no se pudo leer la foto; se exporta su ruta', { uri, err });
      entries.push({ filename, mimeType, isPrincipal, localPath: uri });
    }
  }
  return entries;
};

export const exportLocalTreeToJson = async (idInterno: number): Promise<TreeExportResult> => {
  try {
    const row = await getLocalTreeForExport(idInterno);
    if (!row) {
      return { ok: false, shared: false, message: 'No se encontró el registro local para exportar.' };
    }

    const photos = await buildPhotoEntries(row.photoUris, row.principalPhotoUri);

    const payload = {
      schema: TREE_EXPORT_SCHEMA,
      schemaVersion: TREE_EXPORT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      app: 'ArbolEc-Movil',
      tenantId: row.tenantId,
      // Clave de idempotencia: reconstruir con este mismo id_a deja la dedup del backend intacta.
      clientRequestId: row.id_a,
      remoteTreeId: row.remoteTreeId,
      syncStatus: row.syncStatus,
      lastSyncError: parseStoredSyncError(row.lastSyncError),
      tree: {
        codigo: row.codigo,
        codigoTemporal: row.codigoTemporal,
        codigoFinal: row.codigoFinal,
        googleCode: row.googleCode,
        googleCodeSuffix: row.googleCodeSuffix,
        codeMode: row.codeMode,
        colector: row.colector,
        comentario: row.comentario,
        // 3 estados (fallback a arbolVerificado para filas legacy) + observaciones, para no degradar
        // el estado de revisión al exportar/reconstruir un árbol 'en_revision'.
        estadoRegistro: row.estadoRegistro
          ? enumToLabel(row.estadoRegistro)
          : (row.arbolVerificado ? 'Verificado' : 'No verificado'),
        observacionesRevision: parseObservaciones(row.observacionesRevision),
        vivo: row.vivo,
        arbolVerificado: row.arbolVerificado,
        prioridadAtencion: row.prioridadAtencion,
        referencia_ubicacion: row.referencia_ubicacion,
        fechaRegistro: row.fechaRegistro,
        especie: {
          idEspecie: row.idEspecie,
          cientifico: row.especieCientifico || row.especieNombreLocal,
          familia: row.familiaNombre || row.familiaNombreLocal,
        },
        nombreComun: row.nombreComun,
        sitio: {
          nombre: row.sitioNombre,
          idTipoZona: row.idTipoZona,
          idTipoSitio: row.idTipoSitio,
        },
        features: safeParseJson(row.featuresJson),
        inconveniences: safeParseJson(row.inconveniencesJson),
      },
      photos,
    };

    await ensureExportDir();
    const codeSegment = safeFileSegment(row.codigoFinal || row.codigo || row.id_a);
    const fileUri = `${EXPORT_DIR}arbolec-arbol-${codeSegment}.json`;
    await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2));

    // Marcar exportado ANTES de compartir: aunque el usuario cancele el diálogo, el archivo ya existe
    // y el descarte manual queda habilitado.
    await markLocalTreeExported(idInterno);

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(fileUri, {
        mimeType: 'application/json',
        dialogTitle: 'Exportar árbol (JSON)',
        UTI: 'public.json',
      });
      return { ok: true, shared: true, fileUri };
    }
    return { ok: true, shared: false, fileUri, message: `Archivo guardado en: ${fileUri}` };
  } catch (error: any) {
    console.error('[treeExportService] export failed', error);
    return { ok: false, shared: false, message: error?.message || 'No se pudo exportar el registro.' };
  }
};
