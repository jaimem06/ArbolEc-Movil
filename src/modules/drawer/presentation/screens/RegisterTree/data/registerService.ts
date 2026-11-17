import { API_CONFIG } from '../../../../../../config/apiConfig';
import { StorageService } from '@utils/storage';
import SecureStorage from '@modules/auth/data/secureStorage';
import { getDb } from '@modules/database/config';
import { ApiError, getAuthHeaders, apiFetch, isApiError, type ApiHeaders } from '@utils/apiUtils';
import { getApiErrorCode, getApiUserMessage } from '@utils/apiErrorCodes';
import { handleAccountDisabledResponse } from '@services/sessionGuard';
import { type ResolvedTreeCode } from '@utils/treeCodeResolver';
import { tb_tipo_sitio, tb_tipo_zona } from '@db/schema/sitio';
import { and, eq } from 'drizzle-orm';
import { RegisterTreeForm } from '../types';
import { findPrincipalIndexInBatch } from './photoPrincipal';
import { labelToEnum, cleanRevisionObservations, REGISTRATION_STATUS } from '../utils/registrationStatus';
import { isUnconfirmedCatalogId } from './selectService';
import { postMultipart, type MultipartResponse } from '@utils/multipartUpload';

export { getAuthHeaders, type ApiHeaders };

export interface MetaFeature {
  id_mc: number;
  key: string;
  nombre: string;
  tipo_dato: string;
  u_medida: string | null;
}

// Metadata for inconvenience endpoints
export interface CategoryType {
  id_ctgT: number;
  idCategoria?: number;
  key: string;
  descripcion: string;
  enum: { id: number; value: string;[key: string]: any }[] | null;
}

// El key del backend para "Nivel de Riesgo General" ha cambiado entre deployments.
// Se resuelve dinámicamente para no depender de un nombre fijo.
const GENERAL_RISK_ALIASES = [
  'nivelRiesgoGeneral',
  'generalRiskLevel',
  'nivel_riesgo_general',
  'disabled_generalRiskLevel',
];

const resolveGeneralRiskKey = (categoryTypes: CategoryType[]): string | null => {
  const cat7 = categoryTypes.filter(ct => ct.idCategoria === 7 || ct.idCategoria == null);
  for (const alias of GENERAL_RISK_ALIASES) {
    if (cat7.some(ct => ct.key === alias)) return alias;
  }
  const byDesc = cat7.find(ct =>
    ct.descripcion?.toLowerCase().includes('riesgo') &&
    ct.descripcion?.toLowerCase().includes('general')
  );
  return byDesc?.key ?? null;
};

// --- API Response Interfaces ---

interface FamilyApiResponse {
  message?: string;
  action?: {
    typeAction: string;
    message: string;
    id: number;
  };
}

interface SpecieApiResponse {
  message?: string;
  action?: {
    typeAction: string;
    message: string;
    id: number;
  };
}

interface RegisterCompleteTreeObject {
  id?: string | number;
  id_a?: string | number;
  treeId?: string | number;
  codigo?: string | null;
  code?: string | null;
  googleCode?: string | null;
  googleCodeSuffix?: string | null;
  codeMode?: string | null;
}

interface RegisterCompleteApiResponse {
  action: string;
  tree: RegisterCompleteTreeObject | string;
  codeConflictWarning?: string | null;
  codigoFinal?: string | null;
  googleCode?: string | null;
  googleCodeSuffix?: string | null;
}

export interface UploadedPhoto {
  id_tp: number;
  idArbol: string;
  filename: string;
  url: string;
  originalName: string;
  size: number;
  order: number;
  /** Flag de foto principal del backend (se muestra primero). Puede llegar como tinyint. */
  es_principal?: boolean;
  createdAt: string;
}

/** Parser tolerante de es_principal: acepta true, 1 o '1' (Sequelize/MySQL puede devolver tinyint). */
export const isPrincipalFlag = (value: unknown): boolean =>
  value === true || value === 1 || value === '1';

export interface TreePhotosUploadResponse {
  saved: boolean;
  message: string;
  photos: UploadedPhoto[];
}

// Exportados: el vinculo sitio<->tenant creado offline (insertLocalSite) debe usar los mismos
// defaults que el registro, para que un sitio creado en campo case con lo que el servidor espera.
export const DEFAULT_ZONE_TYPE_ID = 1;       // idTipoZona (from web payload reference)
export const DEFAULT_SITE_TYPE_ID = 5;       // idTipoSitio (from web payload reference)
export const DEFAULT_SITE_ACRONYM = 'GPS';   // acronimoSitio usado por createSite
export const MAX_TREE_PHOTOS = 6;
export const MIN_TREE_PHOTOS = 5;

const getDefaultZoneTypeId = async (): Promise<number | null> => {
  try {
    const rows = await getDb()
      .select({ id: tb_tipo_zona.id_tz })
      .from(tb_tipo_zona)
      .where(and(
        eq(tb_tipo_zona.habilitado, true),
        eq(tb_tipo_zona.por_defecto, true),
      ))
      .limit(1);
    return rows[0]?.id ?? null;
  } catch {
    return null;
  }
};

const getDefaultSiteTypeId = async (): Promise<number | null> => {
  try {
    const rows = await getDb()
      .select({ id: tb_tipo_sitio.id_ts })
      .from(tb_tipo_sitio)
      .where(and(
        eq(tb_tipo_sitio.habilitado, true),
        eq(tb_tipo_sitio.por_defecto, true),
      ))
      .limit(1);
    return rows[0]?.id ?? null;
  } catch {
    return null;
  }
};

/** Confirma que un tipo de zona seleccionado sigue existiendo y habilitado en el catalogo local. */
const isEnabledZoneTypeId = async (id?: number | null): Promise<boolean> => {
  if (id == null) return false;
  try {
    const rows = await getDb().select({ id: tb_tipo_zona.id_tz }).from(tb_tipo_zona)
      .where(and(eq(tb_tipo_zona.id_tz, id), eq(tb_tipo_zona.habilitado, true))).limit(1);
    return rows.length > 0;
  } catch {
    return false;
  }
};

/** Confirma que un tipo de sitio seleccionado sigue existiendo y habilitado en el catalogo local. */
const isEnabledSiteTypeId = async (id?: number | null): Promise<boolean> => {
  if (id == null) return false;
  try {
    const rows = await getDb().select({ id: tb_tipo_sitio.id_ts }).from(tb_tipo_sitio)
      .where(and(eq(tb_tipo_sitio.id_ts, id), eq(tb_tipo_sitio.habilitado, true))).limit(1);
    return rows.length > 0;
  } catch {
    return false;
  }
};

const resolveSiteClassificationIds = async (formData: RegisterTreeForm): Promise<{
  idTipoZona: number;
  idTipoSitio: number;
}> => {
  // Defensa anti FK 400: si el id del form quedo desfasado (catalogo de tipos reorganizado en el
  // servidor), se descarta y se usa el default local en vez de enviar un id inexistente.
  const [zoneValid, siteValid] = await Promise.all([
    isEnabledZoneTypeId(formData.ejeVerdeId),
    isEnabledSiteTypeId(formData.emplazamientoId),
  ]);
  const zoneId = zoneValid ? formData.ejeVerdeId! : null;
  const siteId = siteValid ? formData.emplazamientoId! : null;

  const [defaultZoneTypeId, defaultSiteTypeId] = await Promise.all([
    zoneId != null ? Promise.resolve(null) : getDefaultZoneTypeId(),
    siteId != null ? Promise.resolve(null) : getDefaultSiteTypeId(),
  ]);

  return {
    idTipoZona: zoneId ?? defaultZoneTypeId ?? DEFAULT_ZONE_TYPE_ID,
    idTipoSitio: siteId ?? defaultSiteTypeId ?? DEFAULT_SITE_TYPE_ID,
  };
};

const toCodeText = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text ? text.toUpperCase() : null;
};

const buildCodigoFinal = (
  googleCode?: string | null,
  googleCodeSuffix?: string | null,
  codigo?: string | null,
  codigoTemporal?: string | null,
): string | null => {
  const normalizedGoogleCode = toCodeText(googleCode);
  const normalizedSuffix = toCodeText(googleCodeSuffix);

  if (normalizedGoogleCode) {
    return `${normalizedGoogleCode}${normalizedSuffix || ''}`;
  }

  return toCodeText(codigo) || toCodeText(codigoTemporal);
};

const parseRegisterCompleteTree = (
  tree: RegisterCompleteApiResponse['tree'],
  codigoTemporal?: string | null,
): Pick<
  SubmitFullRegistrationResult,
  'treeId' | 'codigoTemporal' | 'codigoFinal' | 'codigo' | 'googleCode' | 'googleCodeSuffix' | 'codeMode'
> & { codeConflictWarning: string | null } => {
  if (typeof tree === 'string') {
    const treeId = String(tree).trim();
    return {
      treeId,
      codigoTemporal: toCodeText(codigoTemporal),
      codigoFinal: toCodeText(codigoTemporal),
      codigo: null,
      googleCode: null,
      googleCodeSuffix: null,
      codeMode: 'PLUS_CODE',
      codeConflictWarning: null,
    };
  }

  const treeId = String(tree?.id ?? tree?.id_a ?? tree?.treeId ?? '').trim();
  const codigo = toCodeText(tree?.codigo ?? tree?.code);
  const googleCode = toCodeText(tree?.googleCode);
  const googleCodeSuffix = toCodeText(tree?.googleCodeSuffix);
  const normalizedTemporal = toCodeText(codigoTemporal);
  const codigoFinal = buildCodigoFinal(googleCode, googleCodeSuffix, codigo, normalizedTemporal);

  return {
    treeId,
    codigoTemporal: normalizedTemporal,
    codigoFinal,
    codigo,
    googleCode,
    googleCodeSuffix,
    codeMode: toCodeText(tree?.codeMode) || 'PLUS_CODE',
    codeConflictWarning: null,
  };
};

export interface SubmitFullRegistrationResult {
  treeId: string;
  codigoTemporal: string | null;
  codigoFinal: string | null;
  codigo: string | null;
  googleCode: string | null;
  googleCodeSuffix: string | null;
  codeMode: string | null;
  codeConflictWarning: string | null;
  message: string;
  expectedPhotoCount: number;
  confirmedPhotoCount: number;
  photoUpload: TreePhotosUploadResponse | null;
}

type PendingPhotoUploadErrorArgs = {
  treeId: string;
  codigoTemporal?: string | null;
  codigoFinal?: string | null;
  codigo?: string | null;
  googleCode?: string | null;
  googleCodeSuffix?: string | null;
  codeMode?: string | null;
  expectedPhotoCount: number;
  confirmedPhotoCount: number;
  pendingPhotoUris: string[];
  message?: string;
  /** HTTP status del fallo de subida, para distinguir reintentable (red/5xx) de definitivo (403 permiso). */
  status?: number;
  /** Código estable del backend (`body.error`, p. ej. 'updateNotAllowed'): decide si se reintenta. */
  code?: string | null;
  cause?: unknown;
};

export class PendingPhotoUploadError extends Error {
  treeId: string;
  codigoTemporal: string | null;
  codigoFinal: string | null;
  codigo: string | null;
  googleCode: string | null;
  googleCodeSuffix: string | null;
  codeMode: string | null;
  expectedPhotoCount: number;
  confirmedPhotoCount: number;
  pendingPhotoUris: string[];
  status?: number;
  code: string | null;
  cause?: unknown;

  constructor({
    treeId,
    codigoTemporal,
    codigoFinal,
    codigo,
    googleCode,
    googleCodeSuffix,
    codeMode,
    expectedPhotoCount,
    confirmedPhotoCount,
    pendingPhotoUris,
    message,
    status,
    code,
    cause,
  }: PendingPhotoUploadErrorArgs) {
    super(
      message ||
      `El árbol ${treeId} fue creado, pero solo se confirmaron ${confirmedPhotoCount} de ${expectedPhotoCount} foto(s).`
    );
    this.name = 'PendingPhotoUploadError';
    this.treeId = treeId;
    this.codigoTemporal = codigoTemporal || null;
    this.codigoFinal = codigoFinal || null;
    this.codigo = codigo || null;
    this.googleCode = googleCode || null;
    this.googleCodeSuffix = googleCodeSuffix || null;
    this.codeMode = codeMode || null;
    this.expectedPhotoCount = expectedPhotoCount;
    this.confirmedPhotoCount = confirmedPhotoCount;
    this.pendingPhotoUris = pendingPhotoUris;
    this.status = status;
    this.code = code ?? null;
    this.cause = cause;
  }
}

export const isPendingPhotoUploadError = (error: unknown): error is PendingPhotoUploadError =>
  error instanceof PendingPhotoUploadError ||
  Boolean(
    error &&
    typeof error === 'object' &&
    (error as any).name === 'PendingPhotoUploadError' &&
    typeof (error as any).treeId === 'string'
  );

export const getUploadablePhotoUris = (photoUris?: string[] | null): string[] =>
  Array.from(new Set((photoUris || []).map((uri) => String(uri || '').trim()).filter(Boolean)))
    .slice(0, MAX_TREE_PHOTOS);

const getMimeTypeFromUri = (uri: string): string => {
  const normalized = uri.toLowerCase();
  if (normalized.endsWith('.png')) return 'image/png';
  if (normalized.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
};

const getFileNameFromUri = (uri: string, index: number): string => {
  const bySlash = uri.split('/').pop() || '';
  const byQuery = bySlash.split('?')[0];
  if (byQuery) return byQuery;

  const mime = getMimeTypeFromUri(uri);
  const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  return `photo_${index + 1}.${extension}`;
};

const getPhotoMetadata = (uri: string): { uri: string; mimeType: string } => ({
  uri,
  mimeType: getMimeTypeFromUri(uri),
});

// --- Metadata Functions ---

export const fetchCategoryTypes = async (
  headers: ApiHeaders
): Promise<{ res: CategoryType[] }> => {
  try {
    return await apiFetch<{ res: CategoryType[] }>(
      API_CONFIG.METADATA.CATEGORY_TYPES,
      { method: 'GET' },
      headers
    );
  } catch {
    return { res: [] };
  }
};

// --- Taxonomy Registration ---

export const registerFamily = async (
  familyName: string,
  headers: ApiHeaders
): Promise<FamilyApiResponse> => {
  const body = { nombre: familyName };
  const response = await fetch(API_CONFIG.TAXONOMY.FAMILY_REGISTER, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const responseText = await response.text();

  if (response.ok) {
    const data = JSON.parse(responseText);
    let id = data?.action?.id || data?.res?.id_f || data?.id_f || data?.id;

    if (!id && (data?.action === 'created' || data?.message?.includes('creado'))) {
      const familiesResponse = await fetch(API_CONFIG.TAXONOMY.FAMILY, { headers });
      if (familiesResponse.ok) {
        const familiesData = await familiesResponse.json();
        const families = familiesData.res || familiesData;
        const createdFamily = families.find(
          (f: any) => f.nombre?.toLowerCase() === familyName.toLowerCase()
        );
        if (createdFamily) id = createdFamily.id_f;
      }
    }
    return {
      message: data?.message,
      action: id ? { typeAction: 'creation', message: 'Created', id } : undefined,
    };
  }

  if (response.status === 400) {
    try {
      const errorData = JSON.parse(responseText);
      // El backend devuelve el id de la fila existente en el cuerpo del 400 (familia unica global).
      const existingId = errorData?.action?.id;
      if (existingId) {
        return {
          message: errorData?.message || 'Familia encontrada',
          action: { typeAction: 'found', message: 'Found', id: existingId },
        };
      }
      if (errorData.message?.includes('ya registrada') || errorData.action === 'notCreated') {
        const familiesResponse = await fetch(API_CONFIG.TAXONOMY.FAMILY, { headers });
        if (familiesResponse.ok) {
          const familiesData = await familiesResponse.json();
          const families = familiesData.res || familiesData;
          const existingFamily = families.find(
            (f: any) => f.nombre?.toLowerCase() === familyName.toLowerCase()
          );

          if (existingFamily) {
            return {
              message: 'Familia encontrada',
              action: { typeAction: 'found', message: 'Found', id: existingFamily.id_f },
            };
          }
        }
      }
    } catch (e) {
      console.error('[Server Registration] Error parsing family response:', e);
    }
  }

  throw new Error(`Error de API (${response.status}): ${responseText}`);
};

export const registerSpecie = async (
  specieName: string,
  familyId: number,
  headers: ApiHeaders
): Promise<SpecieApiResponse> => {
  const body = {
    idFamilia: familyId,
    nombreCientifico: specieName,
    habilitado: true,
  };

  const response = await fetch(API_CONFIG.TAXONOMY.SPECIE_REGISTER, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const responseText = await response.text();

  if (response.ok) {
    const data = JSON.parse(responseText);
    let id = data?.action?.id || data?.res?.id_e || data?.id_e || data?.id;

    if (!id && (data?.action === 'created' || data?.message?.includes('creado'))) {
      const speciesResponse = await fetch(API_CONFIG.TAXONOMY.SPECIE_BY_FAMILY(familyId), { headers });
      if (speciesResponse.ok) {
        const speciesData = await speciesResponse.json();
        const species = speciesData.res || speciesData;
        const createdSpecie = species.find(
          (s: any) => s.nombre_cientifico?.toLowerCase() === specieName.toLowerCase()
        );
        if (createdSpecie) id = createdSpecie.id_e;
      }
    }
    return {
      message: data?.message,
      action: id ? { typeAction: 'creation', message: 'Created', id } : undefined,
    };
  }

  if (response.status === 400) {
    try {
      const errorData = JSON.parse(responseText);
      // El 400 trae el id de la especie existente (nombre_cientifico es unico GLOBAL, no por
      // familia): usarlo evita el re-fetch por familia que falla si existe en otra familia.
      const existingId = errorData?.action?.id;
      if (existingId) {
        return {
          message: errorData?.message || 'Especie encontrada',
          action: { typeAction: 'found', message: 'Found', id: existingId },
        };
      }
      if (errorData.message?.includes('ya registrada') || errorData.action === 'notCreated') {
        const speciesResponse = await fetch(API_CONFIG.TAXONOMY.SPECIE_BY_FAMILY(familyId), { headers });
        if (speciesResponse.ok) {
          const speciesData = await speciesResponse.json();
          const species = speciesData.res || speciesData;
          const existingSpecie = species.find(
            (s: any) => s.nombre_cientifico?.toLowerCase() === specieName.toLowerCase()
          );

          if (existingSpecie) {
            return {
              message: 'Especie encontrada',
              action: { typeAction: 'found', message: 'Found', id: existingSpecie.id_e },
            };
          }
        }
      }
    } catch (e) {
      console.error('[Server Registration] Error parsing species response:', e);
    }
  }

  throw new Error(`Error de API (${response.status}): ${responseText}`);
};

export const registerPseudonyms = (
  pseudonyms: { nombreComun: string; nombreCientifico: string }[],
  headers: ApiHeaders
): Promise<any> => {
  const body = { data: pseudonyms };

  return apiFetch(
    API_CONFIG.TAXONOMY.PSEUDONYM_REGISTER_BATCH,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    headers
  );
};

type TaxonomyFormFields = Pick<
  RegisterTreeForm,
  'familiaId' | 'familia' | 'especieId' | 'especie' | 'nombreComunId' | 'nombreComun'
>;

/**
 * Resuelve los ids de servidor de familia/especie para un arbol, creando-o-encontrando por nombre
 * cuando el id falta o es local/pendiente (id reservado negativo). Idempotente y compartido por el
 * registro nuevo y la edicion, para que ambos flujos nunca envien un id local.
 */
export const resolveServerTaxonomy = async (
  form: TaxonomyFormFields,
  headers: ApiHeaders,
): Promise<{ familyId?: number; specieId?: number }> => {
  let familyId = isUnconfirmedCatalogId(form.familiaId) ? undefined : form.familiaId;
  if (!familyId && form.familia) {
    const familyResponse = await registerFamily(form.familia, headers);
    familyId = familyResponse.action?.id;
    if (!familyId) throw new Error('No se pudo crear la familia.');
  }

  let specieId = isUnconfirmedCatalogId(form.especieId) ? undefined : form.especieId;
  if (!specieId && form.especie) {
    if (!familyId) throw new Error('No se puede crear la especie sin una familia valida.');
    const specieResponse = await registerSpecie(form.especie, familyId, headers);
    specieId = specieResponse.action?.id;
    if (!specieId) throw new Error('No se pudo crear la especie.');
  }

  return { familyId, specieId };
};

/**
 * Registra el nombre comun si es nuevo/pendiente, pasando el specieId resuelto (id numerico que el
 * backend acepta). NO traga el error: un fallo real (especie no encontrada) se reporta; "ya
 * registrado" es idempotente y se ignora. Compartido por registro nuevo y edicion.
 */
export const registerNewPseudonymIfNeeded = async (
  form: Pick<RegisterTreeForm, 'nombreComunId' | 'nombreComun'>,
  specieId: number | undefined,
  headers: ApiHeaders,
): Promise<void> => {
  if (!isUnconfirmedCatalogId(form.nombreComunId) || !form.nombreComun || !specieId) return;
  try {
    const pseudonymResult = await registerPseudonyms(
      [{ nombreComun: form.nombreComun, nombreCientifico: String(specieId) }],
      headers,
    );
    const failedAction = Array.isArray(pseudonymResult?.actions)
      ? pseudonymResult.actions.find((a: any) => a?.typeAction === 'notCreated' && a?.id == null)
      : undefined;
    if (failedAction) {
      console.warn('[Server Registration] Nombre comun no vinculado:', failedAction?.message);
    }
  } catch (e: any) {
    console.warn('[Server Registration] Error registrando nombre comun:', e?.message ?? e);
  }
};

/** Hasta 6 fotos de ~1,5 MB en redes de campo lentas: más margen que el timeout por defecto. */
const PHOTO_UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;

export const registerTreePhotos = async (
  treeId: string,
  photoUris: string[],
  opts?: { principalUri?: string },
): Promise<TreePhotosUploadResponse | null> => {
  if (!treeId || !photoUris?.length) return null;

  const token = await SecureStorage.getToken();
  if (!token) {
    throw new Error('Token de autenticación no encontrado.');
  }

  const photosToUpload = getUploadablePhotoUris(photoUris);

  if (photosToUpload.length === 0) return null;

  const preparedPhotos = photosToUpload.map(getPhotoMetadata);

  const multipartBody = new FormData();

  preparedPhotos.forEach((photo, index) => {
    multipartBody.append('photos', {
      uri: photo.uri,
      name: getFileNameFromUri(photo.uri, index),
      type: photo.mimeType,
    } as any);
  });

  // Si la principal está DENTRO de este batch, enviar su índice → el backend la marca atómicamente.
  // Si no está (null), no se envía y el backend conserva/define la principal por su cuenta.
  const principalIndex = findPrincipalIndexInBatch(photosToUpload, opts?.principalUri);
  if (principalIndex !== null) {
    multipartBody.append('principalIndex', String(principalIndex));
  }

  // XHR y no fetch: el fetch de Expo no admite archivos por URI en FormData (ver multipartUpload.ts).
  // Sin Content-Type manual: lo genera RN con el boundary. Sin `x-tenant-id`: la API ya no la lee;
  // el permiso se decide por el tenant del árbol guardado en la BD.
  let response: MultipartResponse;
  try {
    response = await postMultipart(API_CONFIG.TREE.PHOTO_UPLOAD(treeId), multipartBody, {
      headers: { Authorization: `Bearer ${token}` },
      timeoutMs: PHOTO_UPLOAD_TIMEOUT_MS,
    });
  } catch (error) {
    // Red o timeout: el árbol ya existe en el servidor; las fotos quedan pendientes (reintentable).
    throw new PendingPhotoUploadError({
      treeId,
      expectedPhotoCount: photosToUpload.length,
      confirmedPhotoCount: 0,
      pendingPhotoUris: photosToUpload,
      message: 'No se pudo conectar con el servidor para subir las fotos.',
      status: 0,
      cause: error,
    });
  }

  if (!response.ok) {
    handleAccountDisabledResponse(response.status, response.body);
    throw new PendingPhotoUploadError({
      treeId,
      expectedPhotoCount: photosToUpload.length,
      confirmedPhotoCount: 0,
      pendingPhotoUris: photosToUpload,
      message: getApiUserMessage(response.body)
        || `Error de API (${response.status}) al subir fotos: ${response.text || 'sin detalle'}`,
      status: response.status,
      code: getApiErrorCode(response.body),
    });
  }

  const payload = response.body as TreePhotosUploadResponse | null;
  if (!payload || typeof payload !== 'object') {
    throw new PendingPhotoUploadError({
      treeId,
      expectedPhotoCount: photosToUpload.length,
      confirmedPhotoCount: 0,
      pendingPhotoUris: photosToUpload,
      message: 'El servidor respondió, pero no confirmó el guardado de imágenes del árbol.',
    });
  }
  const savedPhotosCount = Array.isArray(payload?.photos) ? payload.photos.length : 0;
  
  // Si el servidor indica explícitamente que se guardaron, confiamos en eso.
  // Algunos backends pueden no retornar el arreglo 'photos' en la respuesta.
  const isSuccessfullySaved = payload?.saved === true || savedPhotosCount === photosToUpload.length;

  if (!isSuccessfullySaved) {
    const pendingStart = Math.min(Math.max(savedPhotosCount, 0), photosToUpload.length);
    throw new PendingPhotoUploadError({
      treeId,
      expectedPhotoCount: photosToUpload.length,
      confirmedPhotoCount: savedPhotosCount,
      pendingPhotoUris: photosToUpload.slice(pendingStart),
      message: payload?.message || 'El servidor no confirmó el guardado de todas las imágenes.',
    });
  }

  return payload;
};

/**
 * Convierte una respuesta no-2xx de /tree-photos en `ApiError` (status + body): así el sync puede
 * clasificar un 403 updateNotAllowed como rechazo definitivo y un 401 accountDisabled cierra la sesión.
 * Un fallo al listar NUNCA debe interpretarse como "sin fotos": con un token que no verifica la API
 * ya no responde `[]`, responde error.
 */
const throwTreePhotosApiError = async (response: Response, action: string): Promise<never> => {
  const text = await response.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  handleAccountDisabledResponse(response.status, body);
  throw new ApiError(
    response.status,
    body,
    `al ${action}: ${text || response.statusText}`,
  );
};

export const getTreePhotos = async (treeId: string): Promise<UploadedPhoto[]> => {
  if (!treeId) return [];

  const token = await SecureStorage.getToken();
  if (!token) {
    throw new Error('Token de autenticación no encontrado.');
  }

  const response = await fetch(API_CONFIG.TREE.PHOTO_LIST(treeId), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    await throwTreePhotosApiError(response, 'listar fotos del árbol');
  }

  const payload = await response.json();
  if (!Array.isArray(payload?.photos)
    || payload.photos.some((photo: UploadedPhoto) => !photo || typeof photo.url !== 'string' || !photo.url.trim())) {
    throw new Error('El servidor no devolvió una lista válida de fotos del árbol.');
  }
  return payload.photos as UploadedPhoto[];
};

export const deleteTreePhoto = async (photoId: number | string): Promise<void> => {
  const token = await SecureStorage.getToken();
  if (!token) {
    throw new Error('Token de autenticación no encontrado.');
  }

  const response = await fetch(API_CONFIG.TREE.PHOTO_DELETE(photoId), {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    await throwTreePhotosApiError(response, 'eliminar foto');
  }
};

export const setPrincipalTreePhoto = async (photoId: number | string): Promise<void> => {
  const token = await SecureStorage.getToken();
  if (!token) {
    throw new Error('Token de autenticación no encontrado.');
  }

  const response = await fetch(API_CONFIG.TREE.PHOTO_SET_PRINCIPAL(photoId), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    await throwTreePhotosApiError(response, 'marcar foto principal');
  }
};

const getPhotoFilename = (uri: string): string => uri.split('?')[0].split('/').pop() || '';

/**
 * Reconcilia el set de fotos de un árbol sincronizado con el servidor:
 * borra las que el usuario quitó y sube las nuevas (file://), en ese orden
 * para no exceder el límite del backend. Compara por url y por filename
 * (una foto del servidor puede venir como url absoluta o como nombre de archivo).
 * No-op si no hay remoteTreeId (p. ej. borradores no sincronizados).
 */
export const reconcileTreePhotos = async (
  remoteTreeId: string | null | undefined,
  desiredPhotoUris: string[],
  principalUri?: string,
): Promise<void> => {
  if (!remoteTreeId) return;

  const desired = getUploadablePhotoUris(desiredPhotoUris);
  const serverPhotos = await getTreePhotos(remoteTreeId);

  const desiredSet = new Set(desired);
  const desiredFilenames = new Set(desired.map(getPhotoFilename));
  const toDelete = serverPhotos.filter(
    (sp) => !desiredSet.has(sp.url) && !desiredFilenames.has(getPhotoFilename(sp.url)),
  );

  for (const photo of toDelete) {
    await deleteTreePhoto(photo.id_tp);
  }

  const toUpload = desired.filter((uri) => uri.startsWith('file://'));
  const principalIsNew = !!principalUri && toUpload.includes(principalUri);

  if (toUpload.length > 0) {
    // Si la principal es una foto NUEVA, se marca atómicamente en la subida (principalIndex).
    await registerTreePhotos(remoteTreeId, toUpload, principalIsNew ? { principalUri } : undefined);
  }

  // Si la principal es una foto REMOTA ya subida: resolver su id_tp por filename y PATCH
  // (idempotente) — solo si difiere de la principal actual del server para evitar escrituras de más.
  if (principalUri && !principalIsNew) {
    const principalFilename = getPhotoFilename(principalUri);
    const target = serverPhotos.find(
      (sp) => sp.url === principalUri || getPhotoFilename(sp.url) === principalFilename,
    );
    const alreadyPrincipal = target ? isPrincipalFlag(target.es_principal) : false;
    if (target && !alreadyPrincipal) {
      await setPrincipalTreePhoto(target.id_tp);
    }
  }
};

// --- Inconveniences Body Builder (pure function, reusable for offline sync) ---

export const buildInconveniencesBody = (
  formData: RegisterTreeForm,
  categoryTypes: CategoryType[]
): Record<string, { categorytype: number; value: string; beforeValue: null }> => {
  const body: Record<string, { categorytype: number; value: string; beforeValue: null }> = {};

  // 1. Enum Fields (Fitosanitario & Risks)
  const riskLevelKey = resolveGeneralRiskKey(categoryTypes);
  const enumFieldsMap: { [key: string]: string } = {
    calidadRaiz: formData.fitosanitario.raiz,
    calidadFuste: formData.fitosanitario.fuste,
    calidadCorteza: formData.fitosanitario.corteza,
    calidadRamas: formData.fitosanitario.ramas,
    calidadHojas: formData.fitosanitario.hojas,
    calidadCima: formData.fitosanitario.cima,
    calidadCopa: formData.fitosanitario.copa,
    rsgoCaida: formData.riesgos.caida,
    rsgoAfeccionConstr: formData.riesgos.construcciones,
    rsgoInterfCirculacion: formData.riesgos.circulacion,
    rsgoRedesElectricas: formData.riesgos.redesAereas,
    rsgoInfraestructura: formData.riesgos.danoRaices,
    ...(riskLevelKey ? { [riskLevelKey]: formData.nivelRiesgoGeneral || '' } : {}),
  };

  for (const [apiKey, formValue] of Object.entries(enumFieldsMap)) {
    if (!formValue || formValue.trim() === '') continue;

    const matchingTypes = categoryTypes.filter(ct => ct.key === apiKey);
    if (matchingTypes.length === 0) continue;

    for (const ct of matchingTypes) {
      let enumValue = '';
      if (typeof ct.enum === 'string') {
        try {
          const parsed = JSON.parse(ct.enum);
          enumValue = Array.isArray(parsed) ? parsed[0]?.value || parsed[0] : ct.enum;
        } catch {
          enumValue = ct.enum;
        }
      }

      if (enumValue.toLowerCase().trim() === formValue.toLowerCase().trim()) {
        body[`${apiKey}_${ct.id_ctgT}`] = {
          categorytype: ct.id_ctgT,
          value: '',
          beforeValue: null,
        };
        break;
      }
    }
  }

  // 2. Multi-select Fields (with keyPrefix)
  const multiSelectFields: { formField: string; formValue: string; keyPrefix: string }[] = [
    { formField: 'enfermedades', formValue: formData.enfermedades, keyPrefix: 'enf' },
    { formField: 'ubicEnfermedades', formValue: formData.ubicEnfermedades, keyPrefix: 'enfUbic' },
    { formField: 'plagas', formValue: formData.plagas, keyPrefix: 'plg' },
    { formField: 'ubicPlagas', formValue: formData.ubicPlagas, keyPrefix: 'plgUbic' },
    { formField: 'problemasFisicos', formValue: formData.problemasFisicos, keyPrefix: 'prob' },
    { formField: 'acciones', formValue: formData.acciones, keyPrefix: 'recom' },
  ];

  for (const { formValue, keyPrefix } of multiSelectFields) {
    if (!formValue || formValue.trim() === '') continue;

    const selectedValues = formValue.split(',').map(v => v.trim()).filter(v => v);

    for (const selectedValue of selectedValues) {
      const matchingCt = categoryTypes.find(
        ct => ct.descripcion.toLowerCase().trim() === selectedValue.toLowerCase().trim() &&
          ct.key.startsWith(keyPrefix)
      );

      if (matchingCt) {
        body[`${matchingCt.key}_${matchingCt.id_ctgT}`] = {
          categorytype: matchingCt.id_ctgT,
          value: '',
          beforeValue: null,
        };
      }
    }
  }

  // 3. Free Text Fields
  const freeTextFields: { key: string; value: string; id_ctgT: number }[] = [
    { key: 'enfermOtra', value: formData.enfermedades, id_ctgT: 86 },
    { key: 'plgOtras', value: formData.plagas, id_ctgT: 88 },
    { key: 'probFisicosOtros', value: formData.problemasFisicos, id_ctgT: 90 },
    { key: 'riesgoOtros', value: formData.riesgos.otros, id_ctgT: 91 },
    { key: 'recomOtros', value: formData.acciones, id_ctgT: 92 },
  ];

  for (const { key, value, id_ctgT } of freeTextFields) {
    if (!value || value.trim() === '') continue;

    const selectedValues = value.split(',').map(v => v.trim()).filter(v => v);
    const nonCatalogValues = selectedValues.filter(sv =>
      !categoryTypes.some(ct => ct.descripcion.toLowerCase().trim() === sv.toLowerCase().trim())
    );

    if (nonCatalogValues.length > 0) {
      body[key] = {
        categorytype: id_ctgT,
        value: nonCatalogValues.join(', '),
        beforeValue: null,
      };
    }
  }

  return body;
};

// --- Main Registration (single register-complete call) ---

export const submitFullRegistration = async (
  formData: RegisterTreeForm,
  freshCode: ResolvedTreeCode,
  options?: { requirePhotoUpload?: boolean; clientRequestId?: string }
): Promise<SubmitFullRegistrationResult> => {
  try {
    const headers = await getAuthHeaders();
    const uploadablePhotoUris = getUploadablePhotoUris(formData.photoUris).slice(0, MAX_TREE_PHOTOS);
    // URI de la principal (foto marcada o, por defecto, la primera) para marcarla al subir.
    const allPhotoUris = formData.photoUris || [];
    const principalUri = allPhotoUris.length > 0
      ? allPhotoUris[Math.min(Math.max(formData.principalPhotoIndex ?? 0, 0), allPhotoUris.length - 1)]
      : undefined;

    // 1. Get category types (needed to build inconveniences body)
    const categoryTypesRes = await fetchCategoryTypes(headers);
    const categoryTypes = categoryTypesRes.res;

    // 2-3. Resolver Familia/Especie (crear-o-encontrar por nombre si falta o es local/pendiente).
    const { specieId } = await resolveServerTaxonomy(formData, headers);

    // 4. Build inconveniences body
    const inconveniencesBody = buildInconveniencesBody(formData, categoryTypes);
    const siteClassificationIds = await resolveSiteClassificationIds(formData);

    // 5. Single call to register-complete
    const completeBody = {
      lat: formData.lat,
      lng: formData.lng,
      specieId,
      sitio: formData.sitio,
      acronimoSitio: 'GPS',
      seccion: 'S1',
      idTipoZona: siteClassificationIds.idTipoZona,
      idTipoSitio: siteClassificationIds.idTipoSitio,
      modoCodigoPlusCode: true,
      colector: formData.colector,
      comentario: formData.comentario,
      referencia_ubicacion: formData.referencia_ubicacion || null,
      arbolVerificado: formData.estadoRegistro === 'Verificado',
      // Estado (3 estados) + observaciones para admins; el backend lo aplica solo si el usuario es
      // admin y persiste observaciones únicamente en 'en_revision'.
      estadoRegistro: labelToEnum(formData.estadoRegistro),
      observacionesRevision:
        labelToEnum(formData.estadoRegistro) === REGISTRATION_STATUS.EN_REVISION
          ? cleanRevisionObservations(formData.observacionesRevision)
          : undefined,
      vivo: formData.estadoActual === 'Vivo',
      prioridadAtencion: formData.prioridadAtencion || null,
      inconveniences: Object.keys(inconveniencesBody).length > 0 ? inconveniencesBody : undefined,
      altitud: formData.altitud,
      dap: formData.diametro,
      ht: formData.alturaTotal,
      cap: formData.circunferencia,
      hc: formData.alturaComercial,
      bifurcaciones: formData.bifurcaciones,
      inclArbol: formData.inclArbol,
      compInclArbol: formData.compInclArbol,
      copaNS: formData.copaNS,
      copaEW: formData.copaEO,
      follaje: formData.follaje,
      madurez: formData.madurez,
      floracion: formData.floracion,
      fructificacion: formData.fructificacion,
      fusteRectitud: formData.rectitud,
      espaciamiento: formData.espacioCrec,
      duracionRegistroSeg: formData.duracionRegistroSeg ?? undefined,
      // Código propuesto por el móvil — el backend valida y confirma
      googleCode: freshCode.googleCode,
      googleCodeSuffix: freshCode.googleCodeSuffix ?? undefined,
      codigoFinal: freshCode.codigoFinal,
      codigoTemporal: freshCode.googleCode,  // Plus Code base sin sufijo (backward compat)
      pendingLocalOccupiedSuffixes: freshCode.pendingLocalOccupiedSuffixes,
      // Clave de idempotencia (id_a estable del borrador): el backend deduplica reenvíos del mismo árbol.
      ...(options?.clientRequestId ? { clientRequestId: options.clientRequestId } : {}),
    };

    const completeResponse = await apiFetch<RegisterCompleteApiResponse>(
      API_CONFIG.TREE.REGISTER_COMPLETE,
      { method: 'POST', body: JSON.stringify(completeBody) },
      headers
    );
    const registrationCodes = parseRegisterCompleteTree(
      completeResponse.tree,
      freshCode.googleCode,  // codigoTemporal = googleCode base (sin sufijo)
    );
    if (completeResponse.action !== 'created' && completeResponse.action !== 'success') {
      throw new Error(`El servidor rechazó el registro del árbol: ${completeResponse.action || 'Desconocido'}`);
    }

    // Los campos de código en el root de la respuesta son autoritativos — el backend los confirma.
    // Siempre sobrescribir lo que parseRegisterCompleteTree extrajo del tree sub-objeto,
    // porque el tree puede estar stale (árbol previo) o no tener googleCode en instancias viejas.
    if (completeResponse.googleCode) (registrationCodes as any).googleCode = completeResponse.googleCode;
    if (completeResponse.googleCodeSuffix !== undefined) (registrationCodes as any).googleCodeSuffix = completeResponse.googleCodeSuffix ?? null;
    if (completeResponse.codigoFinal) (registrationCodes as any).codigoFinal = completeResponse.codigoFinal;

    // Leer codeConflictWarning del root de la respuesta
    const codeConflictWarning = completeResponse.codeConflictWarning ?? null;
    const treeId = registrationCodes.treeId;
    if (!treeId) throw new Error('No se pudo obtener el ID del árbol.');
    const { treeId: _registrationTreeId, codeConflictWarning: _ccw, ...registrationCodePayload } = registrationCodes as typeof registrationCodes & { codeConflictWarning?: string | null };

    // 6. Registrar el nombre comun si es nuevo/pendiente (idempotente, no rompe si falla).
    await registerNewPseudonymIfNeeded(formData, specieId, headers);

    // 7. Upload photos
    const requirePhotoUpload = options?.requirePhotoUpload === true && uploadablePhotoUris.length > 0;
    let photoUpload: TreePhotosUploadResponse | null = null;
    if (uploadablePhotoUris.length > 0) {
      try {
        photoUpload = await registerTreePhotos(treeId, uploadablePhotoUris, { principalUri });
      } catch (photoError) {
        if (requirePhotoUpload) {
          if (isPendingPhotoUploadError(photoError)) {
            throw new PendingPhotoUploadError({
              treeId,
              ...registrationCodePayload,
              expectedPhotoCount: photoError.expectedPhotoCount,
              confirmedPhotoCount: photoError.confirmedPhotoCount,
              pendingPhotoUris: photoError.pendingPhotoUris,
              message: photoError.message,
              cause: photoError.cause || photoError,
            });
          }
          throw new PendingPhotoUploadError({
            treeId,
            ...registrationCodePayload,
            expectedPhotoCount: uploadablePhotoUris.length,
            confirmedPhotoCount: 0,
            pendingPhotoUris: uploadablePhotoUris,
            cause: photoError,
          });
        }
      }
    }

    const confirmedPhotoCount = Array.isArray(photoUpload?.photos) ? photoUpload.photos.length : 0;
    return {
      treeId,
      codigoTemporal: registrationCodes.codigoTemporal,
      codigoFinal: registrationCodes.codigoFinal,
      codigo: registrationCodes.codigo,
      googleCode: registrationCodes.googleCode,
      googleCodeSuffix: registrationCodes.googleCodeSuffix,
      codeMode: registrationCodes.codeMode,
      codeConflictWarning,
      message: `Árbol ${treeId} registrado exitosamente.`,
      expectedPhotoCount: uploadablePhotoUris.length,
      confirmedPhotoCount,
      photoUpload,
    };
  } catch (error: any) {
    console.error('Error en registro de árbol:', error.message);
    if (isPendingPhotoUploadError(error)) {
      throw error;
    }
    // Conservar ApiError (status/retryable/body) para que la pantalla decida reintentar o no.
    if (isApiError(error)) {
      throw error;
    }
    throw new Error(error.message || 'Ocurrió un error durante el registro.');
  }
};
