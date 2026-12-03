import { getDb } from '../../../../../database/config';
import {
  tb_arbol_local,
  tb_sitio_local,
  tb_caracteristica_local,
  tb_inconveniente_local
} from '../../../../../../db/schema/local_drafts';
import {
  tb_especie,
  tb_familia,
} from '../../../../../../db/schema';
import { RegisterTreeForm } from '../types';
import {
  labelToEnum,
  enumToLabel,
  parseObservaciones,
  serializeObservaciones,
  REGISTRATION_STATUS,
} from '../utils/registrationStatus';
import { markServerTreeDisabledLocally } from './treeStatusService';
import { resolvePrincipalIndex } from './photoPrincipal';
import {
  isPendingPhotoUploadError,
  PendingPhotoUploadError,
  getTreePhotos,
  MIN_TREE_PHOTOS,
  reconcileTreePhotos,
  registerTreePhotos,
  setPrincipalTreePhoto,
  isPrincipalFlag,
  submitFullRegistration,
  type SubmitFullRegistrationResult,
} from './registerService';
import { ApiError, isApiError } from '@utils/apiUtils';
import { getApiErrorCode } from '@utils/apiErrorCodes';
import { updateTree } from '../../TreeList/data/TreeApiService';
import { getLocalZoneTypes, getLocalSiteTypes, findLocalSpecieByName, markLocalSiteVerifiedByName } from './localSelectService';
import { isUnconfirmedCatalogId } from './selectService';
import { deriveSyncHealth } from '@services/treeSyncRetryService';
import { desc, eq, sql, lt, and, ne, or, isNull, isNotNull } from 'drizzle-orm';
import * as FileSystem from 'expo-file-system/legacy';
import { StorageService } from '@utils/storage';
import { generatePlusCodeFromStrings } from '@utils/plusCode';
import { resolveLocalTreeCode, SUFFIX_ORDER, type ResolvedTreeCode } from '@utils/treeCodeResolver';
import { tb_arbol } from '../../../../../../db/schema/arbol';

export type LocalTreeSyncStatus = 'pending_full' | 'pending_draft' | 'pending_photos' | 'pending_update' | 'synced';

const SYNC_STATUS_PENDING_FULL: LocalTreeSyncStatus = 'pending_full';
const SYNC_STATUS_PENDING_DRAFT: LocalTreeSyncStatus = 'pending_draft';
const SYNC_STATUS_PENDING_PHOTOS: LocalTreeSyncStatus = 'pending_photos';
const SYNC_STATUS_PENDING_UPDATE: LocalTreeSyncStatus = 'pending_update';
const SYNC_STATUS_SYNCED: LocalTreeSyncStatus = 'synced';

/**
 * True si el estado local implica que el árbol ya existe en el servidor (tiene remoteTreeId): synced,
 * edición pendiente o solo-fotos pendiente. Se usa para decidir si un marcador `local:` del mapa se
 * edita como árbol del servidor (adopción) o como borrador local puro.
 */
export const isServerBackedSyncStatus = (status?: string | null): boolean =>
  status === SYNC_STATUS_SYNCED ||
  status === SYNC_STATUS_PENDING_UPDATE ||
  status === SYNC_STATUS_PENDING_PHOTOS;

/**
 * Se lanza cuando se intenta persistir un árbol local sin un tenant activo.
 * Evita crear filas huérfanas con tenantId=null que luego quedan invisibles en
 * "Mis Registros" (getLocalTrees filtra por tenant). La UI debe mapearlo a un
 * mensaje que guíe al usuario a seleccionar/activar un tenant.
 */
export class MissingActiveTenantError extends Error {
  constructor() {
    super('No hay un tenant activo. Selecciona o activa un tenant antes de registrar.');
    this.name = 'MissingActiveTenantError';
  }
}

export const isMissingActiveTenantError = (error: unknown): error is MissingActiveTenantError =>
  error instanceof MissingActiveTenantError;

/**
 * Se lanza al intentar adoptar/editar o sincronizar un árbol cuyo dueño es OTRO tenant. Evita crear
 * filas locales cruzadas (tenantId=activo pero remoteTreeId de otro tenant) que el backend rechaza
 * con 403 al sincronizar y que ensucian "Mis Registros".
 */
export class CrossTenantTreeError extends Error {
  constructor() {
    super('Este árbol pertenece a otro tenant. Activa el tenant correcto para editarlo o sincronizarlo.');
    this.name = 'CrossTenantTreeError';
  }
}

export const isCrossTenantTreeError = (error: unknown): error is CrossTenantTreeError =>
  error instanceof CrossTenantTreeError;

type TreeCodePayload = Pick<
  SubmitFullRegistrationResult,
  'codigoTemporal' | 'codigoFinal' | 'codigo' | 'googleCode' | 'googleCodeSuffix' | 'codeMode'
>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const cleanCode = (value?: string | null): string | null => {
  if (!value) return null;
  const code = String(value).trim();
  return code ? code.toUpperCase() : null;
};

const isTechnicalUuidCode = (value?: string | null): boolean =>
  Boolean(value && UUID_PATTERN.test(String(value).trim()));

const resolveTreeCodes = (
  form: RegisterTreeForm,
  codePayload?: Partial<TreeCodePayload> | null,
): Required<TreeCodePayload> => {
  const codigoTemporal = cleanCode(
    codePayload?.codigoTemporal ||
    form.codigoTemporal ||
    generatePlusCodeFromStrings(form.lat, form.lng)
  );
  const googleCode = cleanCode(codePayload?.googleCode || form.googleCode);
  const googleCodeSuffix = cleanCode(codePayload?.googleCodeSuffix || form.googleCodeSuffix);
  const codigo = cleanCode(codePayload?.codigo);
  const codigoFinal = cleanCode(
    codePayload?.codigoFinal ||
    form.codigoFinal ||
    (googleCode ? `${googleCode}${googleCodeSuffix || ''}` : null) ||
    codigo
  );

  return {
    codigoTemporal,
    codigoFinal,
    codigo: codigoFinal || codigoTemporal,
    googleCode,
    googleCodeSuffix,
    codeMode: cleanCode(codePayload?.codeMode || form.codeMode) || 'PLUS_CODE',
  };
};

const suffixFromFinalCode = (
  googleCode?: string | null,
  codigoFinal?: string | null,
): string | null => {
  const base = cleanCode(googleCode);
  const finalCode = cleanCode(codigoFinal);
  if (!base || !finalCode || !finalCode.startsWith(base)) return null;

  const suffix = finalCode.slice(base.length);
  return cleanCode(suffix);
};

const buildFallbackTreeCode = (form: RegisterTreeForm): ResolvedTreeCode => ({
  googleCode: form.googleCode || generatePlusCodeFromStrings(form.lat, form.lng) || '',
  googleCodeSuffix: (form.googleCodeSuffix || null) as string | null,
  codigoFinal: form.codigoFinal || form.codigoTemporal || form.googleCode || '',
  allLocalOccupiedSuffixes: [],
  pendingLocalOccupiedSuffixes: [],
});

interface LocalFeatures {
  altitud?: string;
  lng?: string;
  lat?: string;
  cap?: string;
  dap?: string;
  ht?: string;
  hc?: string;
  bifurcaciones?: string;
  inclArbol?: string;
  compInclArbol?: string;
  copaNS?: string;
  copaEW?: string;
  follaje?: string;
  madurez?: string;
  floracion?: string;
  fructificacion?: string;
  fusteRectitud?: string;
  espaciamiento?: string;
  familia_nombre?: string;
  especie_nombre?: string;
  idTipoZona?: number;
  idTipoSitio?: number;
  ejeVerde?: string;
  emplazamiento?: string;
}

interface LocalInconveniences {
  calidadRaiz?: string;
  calidadFuste?: string;
  calidadCorteza?: string;
  calidadRamas?: string;
  calidadHojas?: string;
  calidadCima?: string;
  calidadCopa?: string;
  rsgoCaida?: string;
  rsgoAfeccionConstr?: string;
  rsgoInterfCirculacion?: string;
  rsgoRedesElectricas?: string;
  rsgoInfraestructura?: string;
  enfermedades?: string;
  ubicEnfermedades?: string;
  tipoEnfermedad?: string;
  plagas?: string;
  ubicPlagas?: string;
  problemasFisicos?: string;
  nivelRiesgoGeneral?: string;
  acciones?: string;
  riesgoOtros?: string;
}

const generateUUID = () => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : ((r & 0x3) | 0x8);
    return v.toString(16);
  });
};

const MAX_LOCAL_PHOTOS = 6;

const persistLocalPhotoUri = async (photoUri?: string | null): Promise<string | null> => {
  if (!photoUri) return null;

  try {
    const photosDir = `${FileSystem.documentDirectory}tree_photos`;
    const photosDirInfo = await FileSystem.getInfoAsync(photosDir);
    if (!photosDirInfo.exists) {
      await FileSystem.makeDirectoryAsync(photosDir, { intermediates: true });
    }

    const extensionMatch = photoUri.match(/\.(jpg|jpeg|png|webp|heic)(\?|$)/i);
    const extension = extensionMatch?.[1]?.toLowerCase() || 'jpg';
    const destinationUri = `${photosDir}/${generateUUID()}.${extension}`;

    await FileSystem.copyAsync({
      from: photoUri,
      to: destinationUri,
    });

    return destinationUri;
  } catch {
    return photoUri;
  }
};

const persistLocalPhotoUris = async (photoUris?: string[] | null): Promise<string[]> => {
  if (!photoUris?.length) return [];

  const normalized = Array.from(new Set(photoUris.map((uri) => String(uri || '').trim()).filter(Boolean)))
    .slice(0, MAX_LOCAL_PHOTOS);

  const persisted = await Promise.all(normalized.map((uri) => persistLocalPhotoUri(uri)));
  return persisted.filter((uri): uri is string => Boolean(uri));
};

const parseStoredPhotoUris = (storedPhoto: string | null | undefined): string[] => {
  if (!storedPhoto) return [];

  const raw = String(storedPhoto).trim();
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((uri): uri is string => typeof uri === 'string' && uri.trim() !== '');
    }
    if (typeof parsed === 'string' && parsed.trim() !== '') {
      return [parsed];
    }
    if (parsed && typeof parsed === 'object' && typeof (parsed as any).uri === 'string') {
      return [(parsed as any).uri];
    }
  } catch {
  }

  if (raw.includes(',')) {
    return raw.split(',').map((part) => part.trim()).filter(Boolean);
  }

  return [raw];
};

const normalizePhotoUri = (uri: string): string => {
  const normalized = uri.trim();
  if (!normalized) return normalized;
  if (normalized.startsWith('file://') || normalized.startsWith('content://') || normalized.startsWith('http://') || normalized.startsWith('https://')) {
    return normalized;
  }
  if (normalized.startsWith('/')) {
    return `file://${normalized}`;
  }
  return normalized;
};

const resolveSyncPhotoUris = async (storedPhoto: string | null | undefined): Promise<string[]> => {
  const candidates = Array.from(new Set(parseStoredPhotoUris(storedPhoto).map(normalizePhotoUri).filter(Boolean)));
  if (candidates.length === 0) return [];

  const resolved = await Promise.all(candidates.map(async (uri) => {
    if (uri === 'null' || uri === 'undefined' || uri === '[object Object]') {
      return null;
    }

    if (uri.startsWith('content://')) {
      const persistedUri = await persistLocalPhotoUri(uri);
      return persistedUri || uri;
    }

    if (uri.startsWith('http://') || uri.startsWith('https://')) {
      return uri;
    }

    try {
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists) return uri;

      if (uri.startsWith('file://')) {
        const withoutFileScheme = uri.replace(/^file:\/\//, '');
        const fallbackInfo = await FileSystem.getInfoAsync(withoutFileScheme);
        if (fallbackInfo.exists) return withoutFileScheme;
      }
    } catch {
    }

    return uri;
  }));

  return resolved.filter((uri): uri is string => Boolean(uri));
};

const mapFormToFeatures = (form: RegisterTreeForm): LocalFeatures => ({
  altitud: form.altitud,
  lng: form.lng,
  lat: form.lat,
  cap: form.circunferencia,
  dap: form.diametro,
  ht: form.alturaTotal,
  hc: form.alturaComercial,
  bifurcaciones: form.bifurcaciones,
  inclArbol: form.inclArbol,
  compInclArbol: form.compInclArbol,
  copaNS: form.copaNS,
  copaEW: form.copaEO,
  follaje: form.follaje,
  madurez: form.madurez,
  floracion: form.floracion,
  fructificacion: form.fructificacion,
  fusteRectitud: form.rectitud,
  espaciamiento: form.espacioCrec,
  familia_nombre: !form.familiaId ? form.familia : undefined,
  especie_nombre: !form.especieId ? form.especie : undefined,
  idTipoZona: form.ejeVerdeId,
  idTipoSitio: form.emplazamientoId,
  ejeVerde: form.ejeVerde,
  emplazamiento: form.emplazamiento,
});

const mapFormToInconveniences = (form: RegisterTreeForm): LocalInconveniences => ({
  calidadRaiz: form.fitosanitario?.raiz,
  calidadFuste: form.fitosanitario?.fuste,
  calidadCorteza: form.fitosanitario?.corteza,
  calidadRamas: form.fitosanitario?.ramas,
  calidadHojas: form.fitosanitario?.hojas,
  calidadCima: form.fitosanitario?.cima,
  calidadCopa: form.fitosanitario?.copa,
  rsgoCaida: form.riesgos?.caida,
  rsgoAfeccionConstr: form.riesgos?.construcciones,
  rsgoInterfCirculacion: form.riesgos?.circulacion,
  rsgoRedesElectricas: form.riesgos?.redesAereas,
  rsgoInfraestructura: form.riesgos?.danoRaices,
  enfermedades: form.enfermedades,
  ubicEnfermedades: form.ubicEnfermedades,
  plagas: form.plagas,
  ubicPlagas: form.ubicPlagas,
  problemasFisicos: form.problemasFisicos,
  nivelRiesgoGeneral: form.nivelRiesgoGeneral,
  acciones: form.acciones,
  riesgoOtros: form.riesgos?.otros,
});

const safeJsonParse = <T>(jsonString: string | null): T | null => {
  if (!jsonString) return null;
  try {
    return JSON.parse(jsonString) as T;
  } catch {
    return null;
  }
};

const normalizeSyncStatus = (
  syncStatus?: string | null,
  synced?: boolean | number | null
): LocalTreeSyncStatus => {
  if (syncStatus === SYNC_STATUS_PENDING_PHOTOS || syncStatus === SYNC_STATUS_SYNCED) return syncStatus;
  if (syncStatus === SYNC_STATUS_PENDING_DRAFT) return SYNC_STATUS_PENDING_DRAFT;
  if (syncStatus === SYNC_STATUS_PENDING_UPDATE) return SYNC_STATUS_PENDING_UPDATE;
  if (synced === true || synced === 1) return SYNC_STATUS_SYNCED;
  return SYNC_STATUS_PENDING_FULL;
};

const stringifyPhotoUris = (photoUris: string[]): string | null =>
  photoUris.length > 0 ? JSON.stringify(photoUris) : null;

/**
 * URI durable de la foto principal (fuente de verdad para reabrir/editar y exportar). Se calcula
 * DESPUÉS de persistir las fotos, mapeando el índice de principal del form al array persistido
 * (mismo orden). Devuelve null si no hay fotos.
 */
const derivePrincipalPhotoUri = (
  persistedPhotoUris: string[],
  principalPhotoIndex?: number,
): string | null => {
  if (persistedPhotoUris.length === 0) return null;
  const idx = resolvePrincipalIndex(
    persistedPhotoUris,
    persistedPhotoUris[principalPhotoIndex ?? 0],
    principalPhotoIndex ?? 0,
  );
  return persistedPhotoUris[idx] ?? null;
};

const saveLocalTreeWithSyncStatus = async (
  form: RegisterTreeForm,
  syncStatus: LocalTreeSyncStatus,
  remoteTreeId?: string | null,
  codePayload?: Partial<TreeCodePayload> | null,
  options?: { fromCorrection?: boolean; adoptedForEdit?: boolean; forcedTreeId?: string },
): Promise<number> => {
  const synced = syncStatus === SYNC_STATUS_SYNCED;
  const resolvedCodes = resolveTreeCodes(form, codePayload);
  const [persistedPhotoUris, tenantId, publicMode] = await Promise.all([
    persistLocalPhotoUris(form.photoUris),
    StorageService.getSelectedTenantId(),
    StorageService.getPublicMode(),
  ]);
  // Sin tenant activo NO se persiste: una fila con tenantId=null queda invisible en
  // "Mis Registros" (filtra por tenant) — borrador huérfano que parece pérdida de datos.
  if (typeof tenantId !== 'number' || !Number.isFinite(tenantId) || tenantId <= 0) {
    throw new MissingActiveTenantError();
  }
  // Modo prueba: estampar el eventId de la sesión para que el mapa distinga los árboles de prueba
  // (editables/eliminables) de los reales. En modo normal queda null.
  const sessionEventId = publicMode ? await StorageService.getEventId() : null;
  const storedPhotoValue = stringifyPhotoUris(persistedPhotoUris);
  const principalPhotoUri = derivePrincipalPhotoUri(persistedPhotoUris, form.principalPhotoIndex);

  const newTreeId = await getDb().transaction(async (tx) => {
      // forcedTreeId reutiliza el id_a (clave de idempotencia) cuando el alta online falló con
      // outcome ambiguo: el reintento envía la MISMA clave y el backend deduplica.
      const treeUUID = options?.forcedTreeId ?? generateUUID();
      const mappedFeatures = mapFormToFeatures(form);
      const mappedInconveniences = mapFormToInconveniences(form);

      const [site] = await tx.insert(tb_sitio_local).values({
        idArbol: treeUUID,
        nombre: form.sitio,
        tipo: null,
        acronimoSitio: 'GPS',
        seccion: null,
        idParroquia: null,
        idTipoZona: form.ejeVerdeId ?? null,
        idTipoSitio: form.emplazamientoId ?? null,
        habilitado: true,
      }).returning({ id: tb_sitio_local.id_s });

      if (!site?.id) {
        throw new Error('No se pudo obtener el ID del sitio local creado.');
      }

      const [newTree] = await tx.insert(tb_arbol_local).values({
        id_a: treeUUID,
        codigo: resolvedCodes.codigoFinal || resolvedCodes.codigoTemporal || treeUUID,
        colectorRegistro: form.colector,
        // Una especie pendiente (id reservado negativo) o sin id se persiste como nueva (idEspecie=0
        // + nombres), para que el push la recree por nombre y nunca empuje un id local (FK 400).
        idEspecie: isUnconfirmedCatalogId(form.especieId) ? 0 : form.especieId!,
        idSitio: site.id,
        comentario: form.comentario,
        foto: storedPhotoValue,
        principalPhotoUri,
        idUsuarioHabilito: "local-user",
        habilitado: true,
        vivo: form.estadoActual === 'Vivo',
        arbolVerificado: form.estadoRegistro === 'Verificado',
        estadoRegistro: labelToEnum(form.estadoRegistro),
        observacionesRevision: serializeObservaciones(form.observacionesRevision),
        nombre_comun: form.nombreComun || null,
        sincronizado: synced,
        fechaSincronizacion: synced ? sql`(datetime('now', 'localtime'))` : null,
        // El nombre de familia se persiste tambien cuando la especie es nueva/pendiente: al
        // sincronizar (idEspecie=0) la familia se resuelve por nombre (crear-o-encontrar), asi una
        // especie nueva bajo una familia EXISTENTE no se queda sin familia.
        familia_nombre: (isUnconfirmedCatalogId(form.especieId) || isUnconfirmedCatalogId(form.familiaId)) ? form.familia : null,
        especie_nombre: isUnconfirmedCatalogId(form.especieId) ? form.especie : null,
        referencia_ubicacion: form.referencia_ubicacion || null,
        prioridadAtencion: form.prioridadAtencion || null,
        modoCodigoPlusCode: true,
        codigoTemporal: resolvedCodes.codigoTemporal,
        codigoFinal: resolvedCodes.codigoFinal,
        googleCode: resolvedCodes.googleCode,
        googleCodeSuffix: resolvedCodes.googleCodeSuffix,
        codeMode: resolvedCodes.codeMode,
        tenantId: tenantId ?? null,
        eventId: sessionEventId,
        remoteTreeId: remoteTreeId || null,
        syncStatus,
        duracionRegistroSeg: form.duracionRegistroSeg ?? null,
        fromCorrection: options?.fromCorrection ?? false,
        adoptedForEdit: options?.adoptedForEdit ?? false,
      }).returning({ idInterno: tb_arbol_local.idInterno });

      if (!newTree?.idInterno) {
        throw new Error('No se pudo obtener el ID del árbol local creado.');
      }

      await tx.insert(tb_caracteristica_local).values({
        idArbol: treeUUID,
        contenido: JSON.stringify(mappedFeatures),
        habilitado: true,
      });

      await tx.insert(tb_inconveniente_local).values({
        idArbol: treeUUID,
        contenido: JSON.stringify(mappedInconveniences),
        habilitado: true,
      });

      return newTree.idInterno;
    });

  return newTreeId;
};

/**
 * Adopta un árbol remoto (vive solo en tb_arbol) en una fila tb_arbol_local pendiente de update,
 * para poder corregirlo desde "Por Corregir" sin depender de tb_arbol.idInterno.
 *
 * - Dedupe por remoteTreeId: si ya existe fila local, la marca fromCorrection=1 y reusa su idInterno.
 * - Si no existe, crea una nueva fila pending_update con fromCorrection=1.
 *
 * Devuelve el idInterno real de tb_arbol_local para navegar al editor.
 */
export const adoptRemoteTreeForEdit = async (
  remoteTreeId: string,
  form: RegisterTreeForm,
  codePayload?: Partial<TreeCodePayload> | null,
  // 'correction' = adopción desde "Por Corregir" (fromCorrection=1, preserva estado de revisión).
  // 'edit' = edición normal de un synced (adoptedForEdit=1). Sin discriminar, TODA edición entraba
  // como corrección: dejaba de enviarse el estado de verificación y la fila desaparecía de la lista.
  options?: { mode?: 'correction' | 'edit' },
): Promise<number> => {
  const adoptionFlags = options?.mode === 'edit'
    ? { fromCorrection: false, adoptedForEdit: true }
    : { fromCorrection: true, adoptedForEdit: false };
  const activeTenantId = await StorageService.getSelectedTenantId();
  if (typeof activeTenantId !== 'number' || !Number.isFinite(activeTenantId) || activeTenantId <= 0) {
    throw new MissingActiveTenantError();
  }
  // Ownership: si el árbol existe en el espejo (tb_arbol) bajo OTRO tenant, no adoptar (evita fila
  // cruzada + 403 al sincronizar). Si no está en el espejo (recién registrado, pull pendiente) no se
  // puede determinar dueño localmente → se permite. CAST por afinidad TEXT/INTEGER del tenantId.
  const [owner] = await getDb()
    .select({ tenantId: sql<number | null>`CAST(${tb_arbol.tenantId} AS INTEGER)` })
    .from(tb_arbol)
    .where(eq(tb_arbol.id_a, remoteTreeId));
  if (owner && owner.tenantId != null && owner.tenantId !== activeTenantId) {
    throw new CrossTenantTreeError();
  }

  const [existing] = await getDb()
    .select({ idInterno: tb_arbol_local.idInterno })
    .from(tb_arbol_local)
    .where(and(
      eq(tb_arbol_local.remoteTreeId, remoteTreeId),
      eq(tb_arbol_local.tenantId, activeTenantId),
    ));

  if (existing?.idInterno) {
    await getDb()
      .update(tb_arbol_local)
      .set(adoptionFlags)
      .where(eq(tb_arbol_local.idInterno, existing.idInterno));
    return existing.idInterno;
  }

  return saveLocalTreeWithSyncStatus(
    form,
    SYNC_STATUS_PENDING_UPDATE,
    remoteTreeId,
    codePayload,
    adoptionFlags,
  );
};

export interface LocalEditTarget {
  idInterno: number;
  id_a: string;
  syncStatus: LocalTreeSyncStatus;
  remoteTreeId: string | null;
}

/**
 * Resuelve, para un marcador `local:<id_a>` del mapa, la fila local que hay que editar. Devuelve el
 * idInterno, el estado normalizado y el remoteTreeId (si ya existe en el servidor). Filtra por tenant
 * activo y excluye árboles cuyo dueño es OTRO tenant (mismo guard NOT EXISTS que getLocalTrees). Null si
 * no hay tenant activo, no existe la fila, o ante error.
 */
export const getLocalEditTargetByIdA = async (idA: string): Promise<LocalEditTarget | null> => {
  if (!idA) return null;
  try {
    const resolvedTenantId = await resolveTenantId();
    if (!resolvedTenantId) return null;

    const [row] = await getDb()
      .select({
        idInterno: tb_arbol_local.idInterno,
        id_a: tb_arbol_local.id_a,
        syncStatus: tb_arbol_local.syncStatus,
        sincronizado: tb_arbol_local.sincronizado,
        remoteTreeId: tb_arbol_local.remoteTreeId,
      })
      .from(tb_arbol_local)
      .where(and(
        eq(tb_arbol_local.id_a, idA),
        eq(tb_arbol_local.tenantId, resolvedTenantId),
        // Exclusión cross-tenant (mismo criterio que getLocalTrees).
        sql`NOT EXISTS (SELECT 1 FROM tb_arbol a WHERE a.id_a = ${tb_arbol_local.remoteTreeId} AND CAST(a.tenantId AS INTEGER) <> ${resolvedTenantId})`,
      ));

    if (!row) return null;
    return {
      idInterno: row.idInterno,
      id_a: row.id_a,
      syncStatus: normalizeSyncStatus(row.syncStatus, row.sincronizado),
      remoteTreeId: row.remoteTreeId || null,
    };
  } catch (error) {
    console.warn('[localTreeService] getLocalEditTargetByIdA error:', error);
    return null;
  }
};

/**
 * Marca una adopción desde "Por Corregir" como enviada al presionar Registrar (online u offline).
 *
 * - Setea `correccionGuardadaAt` para que el árbol salga de "Por Corregir" y aparezca en "Mis
 *   Registros" (lado escritura del mecanismo que ya leen `correccionPendienteFilter` y myRecordsCount).
 * - Guarda un snapshot del CONTENIDO de las observaciones de revisión actuales del espejo tb_arbol; si
 *   el revisor del servidor cambia las observaciones después (incluido borrar+agregar), el snapshot
 *   difiere y el árbol reaparece en "Por Corregir".
 *
 * No-op si la fila no es una adopción (`fromCorrection`) o no tiene `remoteTreeId`.
 */
export const markCorrectionSubmitted = async (idInterno: number): Promise<void> => {
  const [row] = await getDb()
    .select({
      remoteTreeId: tb_arbol_local.remoteTreeId,
      fromCorrection: tb_arbol_local.fromCorrection,
    })
    .from(tb_arbol_local)
    .where(eq(tb_arbol_local.idInterno, idInterno));

  if (!row?.remoteTreeId || row.fromCorrection !== true) return;

  await getDb()
    .update(tb_arbol_local)
    .set({
      correccionGuardadaAt: sql`(datetime('now', 'localtime'))`,
      // Snapshot del contenido (no del conteo): permite detectar borrar+agregar del revisor.
      correccionObsSnapshot: sql<string | null>`(
        SELECT ${tb_arbol.observacionesRevision}
        FROM ${tb_arbol}
        WHERE ${tb_arbol.id_a} = ${row.remoteTreeId}
      )`,
    })
    .where(eq(tb_arbol_local.idInterno, idInterno));
};

/** Clave de idempotencia para el registro online sin borrador previo (mismo formato que id_a). */
export const generateClientRequestId = (): string => generateUUID();

/** id_a (uuid estable) de un borrador local, para reusarlo como clientRequestId en reintentos. */
export const getLocalTreeUuid = async (idInterno: number): Promise<string | null> => {
  try {
    const [row] = await getDb()
      .select({ id_a: tb_arbol_local.id_a })
      .from(tb_arbol_local)
      .where(eq(tb_arbol_local.idInterno, idInterno))
      .limit(1);
    return row?.id_a ?? null;
  } catch (e) {
    console.warn('[localTreeService] getLocalTreeUuid error:', e);
    return null;
  }
};

export const saveLocalTree = async (
  form: RegisterTreeForm,
  freshCode?: ResolvedTreeCode,
  options?: { isDraft?: boolean; forcedTreeId?: string },
): Promise<number> => {
  const tenantId = await StorageService.getSelectedTenantId();
  const resolved = freshCode ?? await resolveLocalTreeCode(form.lat, form.lng, { tenantId });
  const codePayload = resolved ? {
    codigoTemporal: resolved.googleCode,
    codigoFinal: resolved.codigoFinal,
    codigo: resolved.codigoFinal,
    googleCode: resolved.googleCode,
    googleCodeSuffix: resolved.googleCodeSuffix,
    codeMode: 'PLUS_CODE',
  } : undefined;
  const status = options?.isDraft ? SYNC_STATUS_PENDING_DRAFT : SYNC_STATUS_PENDING_FULL;
  const newId = await saveLocalTreeWithSyncStatus(form, status, null, codePayload, {
    forcedTreeId: options?.forcedTreeId,
  });
  const googleCode = resolved?.googleCode ?? form.googleCode;
  if (googleCode && typeof tenantId === 'number') {
    try { await reorganizeLocalDrafts(googleCode, tenantId); }
    catch (err) { console.error('[localTreeService] reorganizeLocalDrafts failed after saveLocalTree:', err); }
  }
  return newId;
};

export const savePhotoUploadPendingTree = async (
  form: RegisterTreeForm,
  remoteTreeId: string,
  pendingPhotoUris?: string[] | null,
  codePayload?: Partial<TreeCodePayload> | null,
): Promise<void> => {
  const formWithPendingPhotos = {
    ...form,
    photoUris: pendingPhotoUris?.length ? pendingPhotoUris : form.photoUris,
  };
  await saveLocalTreeWithSyncStatus(formWithPendingPhotos, SYNC_STATUS_PENDING_PHOTOS, remoteTreeId, codePayload);
  const googleCode = (codePayload as any)?.googleCode ?? form.googleCode;
  const tenantId = await StorageService.getSelectedTenantId();
  if (googleCode && typeof tenantId === 'number') {
    try { await reorganizeLocalDrafts(googleCode, tenantId); }
    catch (err) { console.error('[localTreeService] reorganizeLocalDrafts failed after savePhotoUploadPendingTree:', err); }
  }
};

export const saveSyncedLocalTree = async (
  form: RegisterTreeForm,
  remoteResult?: string | SubmitFullRegistrationResult | null,
): Promise<void> => {
  const remoteTreeId = typeof remoteResult === 'string'
    ? remoteResult
    : remoteResult?.treeId ?? null;

  await saveLocalTreeWithSyncStatus(
    form,
    SYNC_STATUS_SYNCED,
    remoteTreeId,
    typeof remoteResult === 'object' ? remoteResult : null,
  );

  const result = typeof remoteResult === 'object' ? remoteResult : null;
  const googleCode = result?.googleCode ?? form.googleCode;
  const tenantId = await StorageService.getSelectedTenantId();
  if (googleCode && typeof tenantId === 'number') {
    try { await reorganizeLocalDrafts(googleCode, tenantId); }
    catch (err) { console.error('[localTreeService] reorganizeLocalDrafts failed after saveSyncedLocalTree:', err); }
  }
};

const resolveTenantId = async (tenantId?: number | null): Promise<number | null> => {
  if (typeof tenantId === 'number' && Number.isFinite(tenantId) && tenantId > 0) {
    return tenantId;
  }
  return StorageService.getSelectedTenantId();
};

export const getLocalTrees = async (tenantId?: number | null) => {
  try {
    const resolvedTenantId = await resolveTenantId(tenantId);
    if (!resolvedTenantId) return [];

    const trees = await getDb().select({
      id: tb_arbol_local.idInterno,
      id_a: tb_arbol_local.id_a,
      acronimo: tb_arbol_local.codigo,
      fechaRegistro: tb_arbol_local.fechaRegistro,
      sitio: tb_sitio_local.nombre,
      idTipoZona: tb_sitio_local.idTipoZona,
      idTipoSitio: tb_sitio_local.idTipoSitio,
      idEspecie: tb_arbol_local.idEspecie,
      colector: tb_arbol_local.colectorRegistro,
      comentario: tb_arbol_local.comentario,
      estadoActual: sql<string>`CASE WHEN ${tb_arbol_local.vivo} THEN 'Vivo' ELSE 'Muerto' END`,
      // 3 estados: prioriza estadoRegistro (enum), con fallback a arbolVerificado para filas legacy.
      estadoRegistro: sql<string>`CASE
        WHEN ${tb_arbol_local.estadoRegistro} = 'verificado' THEN 'Verificado'
        WHEN ${tb_arbol_local.estadoRegistro} = 'en_revision' THEN 'En revisión'
        WHEN ${tb_arbol_local.estadoRegistro} = 'no_verificado' THEN 'No verificado'
        WHEN ${tb_arbol_local.arbolVerificado} THEN 'Verificado'
        ELSE 'No verificado' END`,
      observacionesRevision: tb_arbol_local.observacionesRevision,
      foto: tb_arbol_local.foto,
      principalPhotoUri: tb_arbol_local.principalPhotoUri,
      nombreComunLocal: tb_arbol_local.nombre_comun,
      familiaNombreLocal: tb_arbol_local.familia_nombre,
      especieNombreLocal: tb_arbol_local.especie_nombre,
      sincronizado: tb_arbol_local.sincronizado,
      fechaSincronizacion: tb_arbol_local.fechaSincronizacion,
      fechaActualizacion: tb_arbol_local.fechaActualizacion,
      totalSincronizaciones: tb_arbol_local.totalSincronizaciones,
      referencia_ubicacion: tb_arbol_local.referencia_ubicacion,
      prioridadAtencion: tb_arbol_local.prioridadAtencion,
      codigoTemporal: tb_arbol_local.codigoTemporal,
      codigoFinal: tb_arbol_local.codigoFinal,
      googleCode: tb_arbol_local.googleCode,
      googleCodeSuffix: tb_arbol_local.googleCodeSuffix,
      codeMode: tb_arbol_local.codeMode,
      remoteTreeId: tb_arbol_local.remoteTreeId,
      syncStatus: tb_arbol_local.syncStatus,
      codigoAnterior: tb_arbol_local.codigoAnterior,
      // Metadata de resiliencia para derivar la salud de envío (chip + acciones de la card).
      retryCount: tb_arbol_local.retryCount,
      lastSyncError: tb_arbol_local.lastSyncError,
      exportedAt: tb_arbol_local.exportedAt,
      especie: tb_especie.nombre_cientifico,
      familia: tb_familia.nombre,
      featuresJson: tb_caracteristica_local.contenido,
      inconveniencesJson: tb_inconveniente_local.contenido,
    })
      .from(tb_arbol_local)
      .leftJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
      .leftJoin(tb_especie, eq(tb_arbol_local.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_caracteristica_local, eq(tb_arbol_local.id_a, tb_caracteristica_local.idArbol))
      .leftJoin(tb_inconveniente_local, eq(tb_arbol_local.id_a, tb_inconveniente_local.idArbol))
      .where(and(
        eq(tb_arbol_local.tenantId, resolvedTenantId),
        // Visibilidad (mismo criterio que myRecordsCount, si divergen la lista y el badge discrepan):
        // ocultar SOLO adopciones de corrección sin guardar (viven en "Por Corregir"). Los escapes:
        // - correccionGuardadaAt != NULL → la corrección ya se guardó, vuelve a Mis Registros;
        // - syncStatus='synced' → una fila synced adoptada para edición NO debe desaparecer de la
        //   lista con solo abrir el editor (bug de visibilidad regresado del source).
        // COALESCE + CAST por afinidad TEXT/INTEGER de columnas creadas en runtime.
        sql`((CAST(COALESCE(${tb_arbol_local.fromCorrection}, 0) AS INTEGER) = 0 AND CAST(COALESCE(${tb_arbol_local.adoptedForEdit}, 0) AS INTEGER) = 0) OR ${tb_arbol_local.correccionGuardadaAt} IS NOT NULL OR ${tb_arbol_local.syncStatus} = 'synced')`,
        // Ocultar adopciones cruzadas: árbol cuyo remoto pertenece a otro tenant en el espejo. Así no
        // aparecen en Mis Registros ni se intentan sincronizar (el backend las rechaza con 403).
        sql`NOT EXISTS (SELECT 1 FROM tb_arbol a WHERE a.id_a = ${tb_arbol_local.remoteTreeId} AND CAST(a.tenantId AS INTEGER) <> ${resolvedTenantId})`,
      ))
      .orderBy(desc(tb_arbol_local.fechaRegistro));

    // Catálogos id->nombre para resolver eje verde/emplazamiento offline (catálogos pequeños).
    const [zoneTypes, siteTypes] = await Promise.all([getLocalZoneTypes(), getLocalSiteTypes()]);
    const zoneNameById = new Map(zoneTypes.map(z => [z.id, z.nombre]));
    const siteNameById = new Map(siteTypes.map(s => [s.id, s.nombre]));

    return trees.map((t) => {
      const features = safeJsonParse<LocalFeatures>(t.featuresJson) || {};
      const inconveniences = safeJsonParse<LocalInconveniences>(t.inconveniencesJson) || {};
      const photoUris = parseStoredPhotoUris(t.foto);
      const syncStatus = normalizeSyncStatus(t.syncStatus, t.sincronizado);

      const uiFeatures = {
        altitud: features.altitud,
        lng: features.lng,
        lat: features.lat,
        circunferencia: features.cap,
        diametro: features.dap,
        alturaTotal: features.ht,
        alturaComercial: features.hc,
        bifurcaciones: features.bifurcaciones,
        inclArbol: features.inclArbol,
        compInclArbol: features.compInclArbol,
        copaNS: features.copaNS,
        copaEO: features.copaEW,
        follaje: features.follaje,
        madurez: features.madurez,
        floracion: features.floracion,
        fructificacion: features.fructificacion,
        rectitud: features.fusteRectitud,
        espacioCrec: features.espaciamiento,
        enfermedades: inconveniences.enfermedades,
        ubicEnfermedades: inconveniences.ubicEnfermedades,
        plagas: inconveniences.plagas,
        ubicPlagas: inconveniences.ubicPlagas,
        problemasFisicos: inconveniences.problemasFisicos,
        acciones: inconveniences.acciones,
        fitoRaiz: inconveniences.calidadRaiz,
        fitoFuste: inconveniences.calidadFuste,
        fitoCorteza: inconveniences.calidadCorteza,
        fitoRamas: inconveniences.calidadRamas,
        fitoHojas: inconveniences.calidadHojas,
        fitoCima: inconveniences.calidadCima,
        fitoCopa: inconveniences.calidadCopa,
        riesgoCaida: inconveniences.rsgoCaida,
        riesgoConstrucciones: inconveniences.rsgoAfeccionConstr,
        riesgoCirculacion: inconveniences.rsgoInterfCirculacion,
        riesgoRedesAereas: inconveniences.rsgoRedesElectricas,
        riesgoDanoRaices: inconveniences.rsgoInfraestructura,
        riesgoOtros: inconveniences.riesgoOtros,
      };

      // Salud de envío derivada (no es un syncStatus nuevo): alimenta el chip y las acciones de la card.
      const syncHealthInfo = deriveSyncHealth({ retryCount: t.retryCount, lastSyncError: t.lastSyncError });

      const storedCode = cleanCode(t.acronimo);
      const storedDisplayCode = storedCode && !isTechnicalUuidCode(storedCode) ? storedCode : null;
      const canTreatStoredAsFinal = syncStatus === SYNC_STATUS_SYNCED || syncStatus === SYNC_STATUS_PENDING_PHOTOS || syncStatus === SYNC_STATUS_PENDING_UPDATE;
      const codigoTemporal = cleanCode(t.codigoTemporal) ||
        generatePlusCodeFromStrings(features.lat, features.lng) ||
        (!canTreatStoredAsFinal ? storedDisplayCode : null);
      const codigoFinal = cleanCode(t.codigoFinal) ||
        (canTreatStoredAsFinal ? storedDisplayCode : null);
      const displayCode = codigoFinal || codigoTemporal || storedDisplayCode || undefined;

      const mappedTree = {
        ...t,
        ...uiFeatures,
        codigo: storedDisplayCode || t.acronimo,
        acronimo: displayCode,
        codigoTemporal: codigoTemporal || undefined,
        codigoFinal: codigoFinal || undefined,
        googleCode: cleanCode(t.googleCode) || undefined,
        googleCodeSuffix: cleanCode(t.googleCodeSuffix) || undefined,
        codeMode: cleanCode(t.codeMode) || 'PLUS_CODE',
        foto: photoUris[0] || undefined,
        photoUris,
        remoteTreeId: t.remoteTreeId || undefined,
        syncStatus,
        sincronizado: syncStatus === SYNC_STATUS_SYNCED,
        especie: t.especie || t.especieNombreLocal || undefined,
        familia: t.familia || t.familiaNombreLocal || undefined,
        nombreComun: t.nombreComunLocal || 'Sin nombre común',
        referencia_ubicacion: t.referencia_ubicacion || undefined,
        prioridadAtencion: t.prioridadAtencion || undefined,
        ejeVerde: t.idTipoZona != null ? (zoneNameById.get(t.idTipoZona) || '') : '',
        ejeVerdeId: t.idTipoZona ?? undefined,
        emplazamiento: t.idTipoSitio != null ? (siteNameById.get(t.idTipoSitio) || '') : '',
        emplazamientoId: t.idTipoSitio ?? undefined,
        codigoAnterior: t.codigoAnterior ?? null,
        // Salud de envío derivada para el chip y las acciones de la card (el JSON crudo de
        // lastSyncError no se expone a la UI).
        syncHealth: syncHealthInfo.health,
        syncRetryCount: syncHealthInfo.retryCount,
        syncMaxRetries: syncHealthInfo.maxRetries,
        syncErrorMessage: syncHealthInfo.message,
        exported: Boolean(t.exportedAt),
        lastSyncError: undefined,
        featuresJson: undefined,
        inconveniencesJson: undefined,
        nombreComunLocal: undefined,
      };

      return mappedTree;
    });
  } catch (error) {
    return [];
  }
};

export const getLocalTreeCount = async (tenantId?: number | null): Promise<number> => {
  try {
    const resolvedTenantId = await resolveTenantId(tenantId);
    if (!resolvedTenantId) return 0;

    const result = await getDb().select({ count: sql<number>`count(*)` })
      .from(tb_arbol_local)
      .where(and(
        eq(tb_arbol_local.tenantId, resolvedTenantId),
        // Mismo criterio de visibilidad que getLocalTrees (con los escapes de corrección guardada
        // y synced adoptado); CAST por afinidad TEXT/INTEGER de columnas creadas en runtime.
        sql`((CAST(COALESCE(${tb_arbol_local.fromCorrection}, 0) AS INTEGER) = 0 AND CAST(COALESCE(${tb_arbol_local.adoptedForEdit}, 0) AS INTEGER) = 0) OR ${tb_arbol_local.correccionGuardadaAt} IS NOT NULL OR ${tb_arbol_local.syncStatus} = 'synced')`,
      ));
    return result[0]?.count || 0;
  } catch {
    return 0;
  }
};

export const deleteLocalTree = async (id: number): Promise<void> => {
  const [tree] = await getDb().select({
    id_a: tb_arbol_local.id_a,
  }).from(tb_arbol_local).where(eq(tb_arbol_local.idInterno, id));

  if (tree) {
    await getDb().transaction(async tx => {
      await tx.delete(tb_caracteristica_local).where(eq(tb_caracteristica_local.idArbol, tree.id_a));
      await tx.delete(tb_inconveniente_local).where(eq(tb_inconveniente_local.idArbol, tree.id_a));
      await tx.delete(tb_arbol_local).where(eq(tb_arbol_local.idInterno, id));
      await tx.delete(tb_sitio_local).where(eq(tb_sitio_local.idArbol, tree.id_a));
    });
  }
};

/**
 * Datos crudos completos de un árbol local para exportarlo a JSON portable (reconstruible en web u
 * otro dispositivo). A diferencia de getLocalTrees NO aplica el filtro de visibilidad ni el mapeo de
 * UI: devuelve los campos tal como están en SQLite + las URIs de fotos parseadas. Consumido por
 * treeExportService cuando un árbol queda en "necesita atención" y el usuario decide exportarlo.
 */
export const getLocalTreeForExport = async (idInterno: number) => {
  try {
    const [row] = await getDb().select({
      idInterno: tb_arbol_local.idInterno,
      id_a: tb_arbol_local.id_a,
      codigo: tb_arbol_local.codigo,
      colector: tb_arbol_local.colectorRegistro,
      comentario: tb_arbol_local.comentario,
      vivo: tb_arbol_local.vivo,
      arbolVerificado: tb_arbol_local.arbolVerificado,
      estadoRegistro: tb_arbol_local.estadoRegistro,
      observacionesRevision: tb_arbol_local.observacionesRevision,
      prioridadAtencion: tb_arbol_local.prioridadAtencion,
      referencia_ubicacion: tb_arbol_local.referencia_ubicacion,
      codigoTemporal: tb_arbol_local.codigoTemporal,
      codigoFinal: tb_arbol_local.codigoFinal,
      googleCode: tb_arbol_local.googleCode,
      googleCodeSuffix: tb_arbol_local.googleCodeSuffix,
      codeMode: tb_arbol_local.codeMode,
      tenantId: tb_arbol_local.tenantId,
      remoteTreeId: tb_arbol_local.remoteTreeId,
      syncStatus: tb_arbol_local.syncStatus,
      fechaRegistro: tb_arbol_local.fechaRegistro,
      idEspecie: tb_arbol_local.idEspecie,
      nombreComun: tb_arbol_local.nombre_comun,
      familiaNombreLocal: tb_arbol_local.familia_nombre,
      especieNombreLocal: tb_arbol_local.especie_nombre,
      especieCientifico: tb_especie.nombre_cientifico,
      familiaNombre: tb_familia.nombre,
      sitioNombre: tb_sitio_local.nombre,
      idTipoZona: tb_sitio_local.idTipoZona,
      idTipoSitio: tb_sitio_local.idTipoSitio,
      featuresJson: tb_caracteristica_local.contenido,
      inconveniencesJson: tb_inconveniente_local.contenido,
      retryCount: tb_arbol_local.retryCount,
      lastSyncError: tb_arbol_local.lastSyncError,
      principalPhotoUri: tb_arbol_local.principalPhotoUri,
      foto: tb_arbol_local.foto,
    })
      .from(tb_arbol_local)
      .leftJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
      .leftJoin(tb_especie, eq(tb_arbol_local.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_caracteristica_local, eq(tb_arbol_local.id_a, tb_caracteristica_local.idArbol))
      .leftJoin(tb_inconveniente_local, eq(tb_arbol_local.id_a, tb_inconveniente_local.idArbol))
      .where(eq(tb_arbol_local.idInterno, idInterno));

    if (!row) return null;
    const { foto, ...rest } = row;
    return { ...rest, photoUris: parseStoredPhotoUris(foto) };
  } catch (error) {
    console.error('[getLocalTreeForExport] query failed', error);
    return null;
  }
};

/** Marca la fila como exportada (ISO now): habilita el descarte manual. */
export const markLocalTreeExported = async (idInterno: number): Promise<void> => {
  await getDb().update(tb_arbol_local)
    .set({ exportedAt: new Date().toISOString() })
    .where(eq(tb_arbol_local.idInterno, idInterno));
};

/**
 * Resuelve la taxonomía (especie/familia + ids) de una fila local para el push, de forma robusta:
 * toma el nombre de la mejor fuente (columnas _local o el JOIN) y lo ancla al catálogo local por
 * NOMBRE. Un id de catálogo VERIFICADO es válido en el servidor; uno pendiente/ausente fuerza
 * creación por nombre (idempotente) → nunca se envía un id local (repara filas viejas con FK 500 o
 * familia perdida). Compartido por el push de registro nuevo y de edición offline.
 */
const resolveTreeTaxonomyForSync = async (tree: {
  idEspecie: number | null;
  especieNombreLocal: string | null;
  especieNombre: string | null;
  familiaNombreLocal: string | null;
  familiaNombre: string | null;
  familiaId: number | null;
}): Promise<{ especie: string; familia: string; especieId?: number; familiaId?: number }> => {
  const isNewTaxonomy = tree.idEspecie === 0;
  const especie = (isNewTaxonomy ? tree.especieNombreLocal : tree.especieNombre)
    || tree.especieNombreLocal || tree.especieNombre || '';
  let familia: string | null = (isNewTaxonomy ? tree.familiaNombreLocal : tree.familiaNombre)
    || tree.familiaNombreLocal || tree.familiaNombre || null;
  let especieId: number | undefined = isNewTaxonomy ? undefined : (tree.idEspecie || undefined);
  let familiaId: number | undefined = isNewTaxonomy ? undefined : (tree.familiaId || undefined);

  if (especie) {
    const catalogSpecie = await findLocalSpecieByName(especie);
    if (catalogSpecie) {
      if (!familia) familia = catalogSpecie.familyName;
      if (catalogSpecie.estadoValidacion === 'verificado' && catalogSpecie.habilitado) {
        especieId = catalogSpecie.id;
        familiaId = catalogSpecie.familyId;
      } else {
        especieId = undefined;
        familiaId = undefined;
      }
    } else if (isNewTaxonomy) {
      especieId = undefined;
      familiaId = undefined;
    }
  }

  return { especie, familia: familia || '', especieId, familiaId };
};

export const syncLocalTree = async (id: number): Promise<void> => {
  const trees = await getDb().select({
      idInterno: tb_arbol_local.idInterno,
      id_a: tb_arbol_local.id_a,
      codigo: tb_arbol_local.codigo,
      colector: tb_arbol_local.colectorRegistro,
      idEspecie: tb_arbol_local.idEspecie,
      comentario: tb_arbol_local.comentario,
      vivo: tb_arbol_local.vivo,
      arbolVerificado: tb_arbol_local.arbolVerificado,
      estadoRegistro: tb_arbol_local.estadoRegistro,
      observacionesRevision: tb_arbol_local.observacionesRevision,
      foto: tb_arbol_local.foto,
      nombreComunLocal: tb_arbol_local.nombre_comun,
      familiaNombreLocal: tb_arbol_local.familia_nombre,
      especieNombreLocal: tb_arbol_local.especie_nombre,
      referencia_ubicacion: tb_arbol_local.referencia_ubicacion,
      prioridadAtencion: tb_arbol_local.prioridadAtencion,
      codigoTemporal: tb_arbol_local.codigoTemporal,
      codigoFinal: tb_arbol_local.codigoFinal,
      googleCode: tb_arbol_local.googleCode,
      googleCodeSuffix: tb_arbol_local.googleCodeSuffix,
      codeMode: tb_arbol_local.codeMode,
      remoteTreeId: tb_arbol_local.remoteTreeId,
      syncStatus: tb_arbol_local.syncStatus,
      sincronizado: tb_arbol_local.sincronizado,
      tenantId: tb_arbol_local.tenantId,
      syncedPhotoUris: tb_arbol_local.syncedPhotoUris,
      photoOnlyUpdate: tb_arbol_local.photoOnlyUpdate,
      photoUploadState: tb_arbol_local.photoUploadState,
      principalPhotoUri: tb_arbol_local.principalPhotoUri,
      fromCorrection: tb_arbol_local.fromCorrection,
      correccionRealizada: tb_arbol_local.correccionRealizada,
      correccionObsSnapshot: tb_arbol_local.correccionObsSnapshot,
      sitioNombre: tb_sitio_local.nombre,
      especieNombre: tb_especie.nombre_cientifico,
      familiaNombre: tb_familia.nombre,
      familiaId: tb_especie.idFamilia,
      featuresJson: tb_caracteristica_local.contenido,
      inconveniencesJson: tb_inconveniente_local.contenido,
      duracionRegistroSeg: tb_arbol_local.duracionRegistroSeg,
    })
      .from(tb_arbol_local)
      .leftJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
      .leftJoin(tb_especie, eq(tb_arbol_local.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_caracteristica_local, eq(tb_arbol_local.id_a, tb_caracteristica_local.idArbol))
      .leftJoin(tb_inconveniente_local, eq(tb_arbol_local.id_a, tb_inconveniente_local.idArbol))
      .where(eq(tb_arbol_local.idInterno, id));

    const tree = trees[0];
    if (!tree) throw new Error("Tree not found");

    // Ownership pre-check: si el árbol ya existe en el espejo bajo OTRO tenant, no sincronizar (el
    // backend lo rechaza con 403). Cubre el caso común tras cambiar de tenant; si el espejo no lo
    // tiene, el 403 de subida se reconvierte abajo. No aplica a registros nuevos (sin remoteTreeId).
    if (tree.remoteTreeId) {
      const activeTenantId = await StorageService.getSelectedTenantId();
      const [owner] = await getDb()
        .select({ tenantId: sql<number | null>`CAST(${tb_arbol.tenantId} AS INTEGER)` })
        .from(tb_arbol)
        .where(eq(tb_arbol.id_a, tree.remoteTreeId));
      if (
        typeof activeTenantId === 'number' &&
        owner && owner.tenantId != null && owner.tenantId !== activeTenantId
      ) {
        throw new CrossTenantTreeError();
      }
    }

    const photoUris = (await resolveSyncPhotoUris(tree.foto)).slice(0, MAX_LOCAL_PHOTOS);
    const syncStatus = normalizeSyncStatus(tree.syncStatus, tree.sincronizado);
    // URI durable de la principal marcada localmente (offline-first): si es foto nueva del batch va
    // como principalIndex al subir; si ya está en el server, el reconcile la fija vía PATCH. `undefined`
    // cuando no hay principal explícita → el backend conserva/define la suya.
    const principalUriForSync = tree.principalPhotoUri || undefined;

    if (syncStatus === SYNC_STATUS_PENDING_UPDATE) {
      if (!tree.remoteTreeId) {
        throw new Error('El árbol remoto no está identificado para actualizar. Sincroniza el árbol original primero.');
      }

      // Caso photo-only: el árbol estaba sincronizado y solo se gestionaron fotos
      // desde PhotoManagerModal — no llamar a updateTree (que dispara los 4 endpoints
      // de edición completa). Reconciliar el set de fotos del servidor con el local.
      if (tree.photoOnlyUpdate) {
        await reconcileTreePhotos(tree.remoteTreeId, photoUris, principalUriForSync);

        await getDb().update(tb_arbol_local)
          .set({
            sincronizado: true,
            syncStatus: SYNC_STATUS_SYNCED,
            syncedPhotoUris: stringifyPhotoUris(photoUris),
            photoOnlyUpdate: false,
            fechaSincronizacion: sql`(datetime('now', 'localtime'))`,
            fechaActualizacion: sql`(datetime('now', 'localtime'))`,
            totalSincronizaciones: sql`COALESCE(${tb_arbol_local.totalSincronizaciones}, 0) + 1`,
          })
          .where(eq(tb_arbol_local.idInterno, id));
        return;
      }

      const features = safeJsonParse<LocalFeatures>(tree.featuresJson) || {};
      const inconveniences = safeJsonParse<LocalInconveniences>(tree.inconveniencesJson) || {};
      const updateTaxonomy = await resolveTreeTaxonomyForSync(tree);

      const updateFormData: RegisterTreeForm = {
        familia: updateTaxonomy.familia,
        familiaId: updateTaxonomy.familiaId,
        especie: updateTaxonomy.especie,
        nombreComun: tree.nombreComunLocal || '',
        sitio: tree.sitioNombre || '',
        estadoActual: tree.vivo ? 'Vivo' : 'Muerto',
        estadoRegistro: tree.estadoRegistro ? enumToLabel(tree.estadoRegistro) : (tree.arbolVerificado ? 'Verificado' : 'No verificado'),
        observacionesRevision: parseObservaciones(tree.observacionesRevision),
        colector: tree.colector,
        comentario: tree.comentario || '',
        photoUris,
        especieId: updateTaxonomy.especieId,
        referencia_ubicacion: tree.referencia_ubicacion || '',
        prioridadAtencion: tree.prioridadAtencion || '',
        codigoTemporal: cleanCode(tree.codigoTemporal) || '',
        codigoFinal: cleanCode(tree.codigoFinal) || '',
        googleCode: cleanCode(tree.googleCode) || '',
        googleCodeSuffix: cleanCode(tree.googleCodeSuffix) || '',
        codeMode: cleanCode(tree.codeMode) || 'PLUS_CODE',
        altitud: features.altitud || '',
        lat: features.lat || '',
        lng: features.lng || '',
        circunferencia: features.cap || '',
        diametro: features.dap || '',
        alturaTotal: features.ht || '',
        alturaComercial: features.hc || '',
        bifurcaciones: features.bifurcaciones || '1',
        inclArbol: features.inclArbol || '',
        compInclArbol: features.compInclArbol || '',
        copaNS: features.copaNS || '',
        copaEO: features.copaEW || '',
        follaje: features.follaje || '',
        madurez: features.madurez || '',
        floracion: features.floracion || '',
        fructificacion: features.fructificacion || '',
        rectitud: features.fusteRectitud || '',
        espacioCrec: features.espaciamiento || '',
        ejeVerde: features.ejeVerde || '',
        ejeVerdeId: features.idTipoZona,
        emplazamiento: features.emplazamiento || '',
        emplazamientoId: features.idTipoSitio,
        fitosanitario: {
          raiz: inconveniences.calidadRaiz || '',
          fuste: inconveniences.calidadFuste || '',
          corteza: inconveniences.calidadCorteza || '',
          ramas: inconveniences.calidadRamas || '',
          hojas: inconveniences.calidadHojas || '',
          cima: inconveniences.calidadCima || '',
          copa: inconveniences.calidadCopa || '',
        },
        tipoEnfermedad: inconveniences.tipoEnfermedad || '',
        enfermedades: inconveniences.enfermedades || '',
        ubicEnfermedades: inconveniences.ubicEnfermedades || '',
        plagas: inconveniences.plagas || '',
        ubicPlagas: inconveniences.ubicPlagas || '',
        problemasFisicos: inconveniences.problemasFisicos || '',
        nivelRiesgoGeneral: inconveniences.nivelRiesgoGeneral || '',
        riesgos: {
          caida: inconveniences.rsgoCaida || '',
          construcciones: inconveniences.rsgoAfeccionConstr || '',
          circulacion: inconveniences.rsgoInterfCirculacion || '',
          redesAereas: inconveniences.rsgoRedesElectricas || '',
          danoRaices: inconveniences.rsgoInfraestructura || '',
          otros: inconveniences.riesgoOtros || '',
        },
        acciones: inconveniences.acciones || '',
        duracionRegistroSeg: tree.duracionRegistroSeg ?? undefined,
      };

      // Corrección técnica confirmada: el técnico marcó el checkbox de aceptación (correccionRealizada)
      // sobre una adopción de "Por Corregir" (fromCorrection). Solo entonces se confirma al backend que
      // la corrección fue aplicada, adjuntando el snapshot de observaciones con que se corrigió para que
      // el backend valide anti-stale. Si el revisor cambió las observaciones después, el snapshot no
      // coincide y el backend no la aplica (y el árbol reaparece en "Por Corregir" localmente vía
      // correccionPendienteFilter).
      const isConfirmedFieldCorrection =
        tree.fromCorrection === true && tree.correccionRealizada === true;

      const updateResult = await updateTree(tree.remoteTreeId, updateFormData, undefined, false, {
        // Correcciones: no enviar campos de verificación para preservar 'en_revision' en backend.
        preserveRegistrationStatus: tree.fromCorrection === true,
        markCorrectionApplied: isConfirmedFieldCorrection,
        correctionObservationSnapshot: tree.correccionObsSnapshot ?? null,
      });
      if (!updateResult.success) {
        // "No encontrado o sin cambios" = el árbol fue deshabilitado (eliminado lógico) en el
        // backend. Reflejarlo en el espejo (pasa a "Deshabilitados") y borrar la fila adoptada:
        // dejarla como pending la atascaría en "Pendientes" para siempre, quemando reintentos.
        if (/no encontrad|sin cambios/i.test(updateResult.message || '')) {
          await markServerTreeDisabledLocally(tree.remoteTreeId, 'Deshabilitado en el servidor');
          await deleteLocalTree(id);
          throw new Error('Este árbol fue deshabilitado en el servidor; no se puede actualizar la edición.');
        }
        // Rechazo del servidor con status/body: propagarlo como ApiError para que classifySyncError
        // decida por `body.error` (403 updateNotAllowed = rechazo definitivo por permiso, 401
        // accountDisabled = sesión cerrada) en vez de tratarlo como error transitorio y quemar reintentos.
        if (typeof updateResult.status === 'number') {
          throw new ApiError(updateResult.status, updateResult.body, updateResult.message || 'Error al actualizar el árbol en el servidor.');
        }
        throw new Error(updateResult.message || 'Error al actualizar el árbol en el servidor.');
      }
      // El servidor aceptó la edición: si llevaba un sitio nuevo, ya existe allá → promover local.
      await markLocalSiteVerifiedByName(updateFormData.sitio);
      // La clasificación del sitio la decide el servidor (configuración resuelta por acrónimo): puede
      // diferir de la elegida en el formulario. Guardar la suya en local para no reenviar la otra.
      if (updateResult.warnings?.length) {
        console.warn('[localTreeService] Avisos del servidor al actualizar el sitio:', updateResult.warnings.join(' | '));
      }
      const siteConfig = updateResult.siteConfig;
      if (siteConfig && (siteConfig.idTipoZona != null || siteConfig.idTipoSitio != null)) {
        await getDb().update(tb_sitio_local)
          .set({
            ...(siteConfig.idTipoZona != null ? { idTipoZona: siteConfig.idTipoZona } : {}),
            ...(siteConfig.idTipoSitio != null ? { idTipoSitio: siteConfig.idTipoSitio } : {}),
          })
          .where(eq(tb_sitio_local.idArbol, tree.id_a));
      }

      // Reconciliar fotos con el servidor.
      // Correcciones: el set incluye URLs del servidor (cargadas al adoptar). reconcileTreePhotos
      // borra las que el usuario quitó y sube solo las nuevas (file://), sin re-subir las del
      // servidor — registerTreePhotos no filtra https y las duplicaría/rompería la subida.
      // Resto: subir solo las fotos nuevas respecto a la última sincronización.
      try {
        if (tree.fromCorrection) {
          await reconcileTreePhotos(tree.remoteTreeId, photoUris, principalUriForSync);
        } else {
          const prevSyncedUris = parseStoredPhotoUris(tree.syncedPhotoUris);
          const newPhotoUris = photoUris.filter(uri => !prevSyncedUris.includes(uri));
          if (newPhotoUris.length > 0) {
            await registerTreePhotos(tree.remoteTreeId, newPhotoUris, { principalUri: principalUriForSync });
          } else if (principalUriForSync) {
            // Sin fotos nuevas: solo cambió la principal (entre las ya subidas) → reconciliar el flag.
            await reconcileTreePhotos(tree.remoteTreeId, photoUris, principalUriForSync);
          }
        }
      } catch (photoError) {
        // La metadata ya se actualizó en el servidor, pero las fotos no subieron. NO marcar synced:
        // dejar el árbol como pending_update photo-only para reintentar solo el paso de fotos desde
        // "Mis Registros" (sin repetir updateTree), y propagar el error para avisar al usuario. Antes
        // esto se tragaba el error y marcaba synced: el móvil mostraba las fotos locales pero el
        // backend quedaba sin ellas.
        console.warn('[localTreeService] Falló la sincronización de fotos en edición (pending_update):', photoError);

        await getDb().update(tb_arbol_local)
          .set({
            sincronizado: false,
            syncStatus: SYNC_STATUS_PENDING_UPDATE,
            photoOnlyUpdate: true,
            fechaActualizacion: sql`(datetime('now', 'localtime'))`,
          })
          .where(eq(tb_arbol_local.idInterno, id));

        if (isPendingPhotoUploadError(photoError)) {
          throw photoError;
        }
        // Conservar status y código del rechazo (p. ej. 403 updateNotAllowed al borrar o marcar
        // principal): sin ellos el sync lo reintentaría como si fuera un corte de red.
        throw new PendingPhotoUploadError({
          treeId: tree.remoteTreeId,
          expectedPhotoCount: photoUris.length,
          confirmedPhotoCount: 0,
          pendingPhotoUris: photoUris.filter(uri => uri.startsWith('file://')),
          message: isApiError(photoError) && photoError.status >= 400 && photoError.status < 500
            ? photoError.message
            : 'El árbol se actualizó, pero falta subir las fotos. Reintenta desde Mis Registros.',
          status: isApiError(photoError) ? photoError.status : undefined,
          code: isApiError(photoError) ? getApiErrorCode(photoError.body) : undefined,
          cause: photoError,
        });
      }

      await getDb().update(tb_arbol_local)
        .set({
          sincronizado: true,
          syncStatus: SYNC_STATUS_SYNCED,
          syncedPhotoUris: stringifyPhotoUris(photoUris),
          photoOnlyUpdate: false,
          fechaSincronizacion: sql`(datetime('now', 'localtime'))`,
          fechaActualizacion: sql`(datetime('now', 'localtime'))`,
          totalSincronizaciones: sql`COALESCE(${tb_arbol_local.totalSincronizaciones}, 0) + 1`,
        })
        .where(eq(tb_arbol_local.idInterno, id));

      // Recolor inmediato del espejo tb_arbol: el mapa y las cards leen de ahí, y sin esto el
      // color/estado queda desactualizado hasta el próximo full pull. El anti-stale de correcciones
      // lo resuelve el backend (snapshot CORRECTION_STALE: un 409 habría salido arriba).
      if (tree.remoteTreeId) {
        if (!isConfirmedFieldCorrection && tree.fromCorrection !== true) {
          // Edición normal (posible cambio de estado por admin): reflejar estado/verificado.
          const persistedEstado = labelToEnum(updateFormData.estadoRegistro);
          await getDb().update(tb_arbol)
            .set({
              estadoRegistro: persistedEstado,
              arbolVerificado: persistedEstado === REGISTRATION_STATUS.VERIFICADO,
              observacionesRevision:
                persistedEstado === REGISTRATION_STATUS.EN_REVISION
                  ? serializeObservaciones(updateFormData.observacionesRevision)
                  : null,
              // Verificar/no_verificar o reabrir con observaciones nuevas limpia "corrección aplicada".
              correccionAplicadaAt: null,
            })
            .where(eq(tb_arbol.id_a, tree.remoteTreeId));
        } else if (isConfirmedFieldCorrection) {
          // Corrección técnica aceptada por el backend (200): marcar "corregido" en el espejo local
          // sin esperar el próximo full sync.
          await getDb().update(tb_arbol)
            .set({ correccionAplicadaAt: sql`(datetime('now', 'localtime'))` })
            .where(eq(tb_arbol.id_a, tree.remoteTreeId));
        }
      }

      return;
    }

    if (syncStatus === SYNC_STATUS_PENDING_PHOTOS) {
      if (!tree.remoteTreeId) {
        throw new Error('El árbol remoto no está identificado para reintentar fotos.');
      }
      if (photoUris.length === 0) {
        throw new Error('No hay fotos locales disponibles para completar la sincronización.');
      }

      // Total esperado del intento original (sobrevive aunque `foto` se haya reducido a pendientes).
      const prevUploadState = safeJsonParse<{ expectedPhotoCount?: number }>(tree.photoUploadState);
      const expectedPhotoCount = prevUploadState?.expectedPhotoCount ?? photoUris.length;

      // Idempotencia ante respuesta perdida: si el server YA tiene la cantidad esperada, NO re-subir
      // (el backend hace append sin dedup → duplicaría fotos / chocaría con "máximo 6 fotos").
      try {
        const serverPhotos = await getTreePhotos(tree.remoteTreeId);
        if (serverPhotos.length >= expectedPhotoCount) {
          // La subida original ya fijó la principal vía principalIndex. Si la principal se cambió
          // localmente después (sobre una foto YA en el server), asegurarla con un PATCH idempotente.
          // NO se reconcilia el set completo aquí: `photoUris` puede ser solo el subconjunto pendiente
          // y reconciliar borraría del server las demás. Solo se toca el flag de principal.
          if (principalUriForSync) {
            const fileNameOf = (uri: string) => uri.split('?')[0].split('/').pop() || '';
            const targetName = fileNameOf(principalUriForSync);
            const target = serverPhotos.find(
              (p) => p.url === principalUriForSync || fileNameOf(p.url) === targetName,
            );
            if (target && !isPrincipalFlag(target.es_principal)) {
              await setPrincipalTreePhoto(target.id_tp);
            }
          }
          await getDb().update(tb_arbol_local)
            .set({
              sincronizado: true,
              syncStatus: SYNC_STATUS_SYNCED,
              photoUploadState: null,
              fechaSincronizacion: sql`(datetime('now', 'localtime'))`,
              fechaActualizacion: sql`(datetime('now', 'localtime'))`,
              totalSincronizaciones: sql`COALESCE(${tb_arbol_local.totalSincronizaciones}, 0) + 1`,
            })
            .where(eq(tb_arbol_local.idInterno, id));
          // El árbol ya existe en el servidor (con su sitio): promover el sitio local pendiente.
          await markLocalSiteVerifiedByName(tree.sitioNombre || '');
          return;
        }
      } catch (precheckError) {
        // No subir a ciegas: sin confirmar el conteo del servidor, re-subir duplicaría o chocaría con
        // "máximo 6 fotos". Re-lanzar para que el reintento con backoff lo maneje; el árbol permanece
        // en pending_photos hasta poder confirmar.
        console.warn('[localTreeService] pre-check de idempotencia falló; no se sube a ciegas:', precheckError);
        throw precheckError;
      }

      try {
        await registerTreePhotos(tree.remoteTreeId, photoUris, { principalUri: principalUriForSync });
      } catch (error) {
        if (isPendingPhotoUploadError(error)) {
          const pending = error.pendingPhotoUris.length > 0 ? error.pendingPhotoUris : photoUris;
          await getDb().update(tb_arbol_local)
            .set({
              foto: stringifyPhotoUris(pending),
              photoUploadState: JSON.stringify({ expectedPhotoCount, pendingPhotoUris: pending }),
              fechaActualizacion: sql`(datetime('now', 'localtime'))`,
            })
            .where(eq(tb_arbol_local.idInterno, id));
        }
        throw error;
      }

      await getDb().update(tb_arbol_local)
        .set({
          sincronizado: true,
          syncStatus: SYNC_STATUS_SYNCED,
          photoUploadState: null,
          fechaSincronizacion: sql`(datetime('now', 'localtime'))`,
          fechaActualizacion: sql`(datetime('now', 'localtime'))`,
          totalSincronizaciones: sql`COALESCE(${tb_arbol_local.totalSincronizaciones}, 0) + 1`
        })
        .where(eq(tb_arbol_local.idInterno, id));
      // El árbol ya existe en el servidor (con su sitio): promover el sitio local pendiente.
      await markLocalSiteVerifiedByName(tree.sitioNombre || '');

      return;
    }

    if (photoUris.length < MIN_TREE_PHOTOS) {
      throw new Error(`Se requieren al menos ${MIN_TREE_PHOTOS} fotos para sincronizar el árbol.`);
    }

    const features = safeJsonParse<LocalFeatures>(tree.featuresJson) || {};
    const inconveniences = safeJsonParse<LocalInconveniences>(tree.inconveniencesJson) || {};

    const { especie: specieName, familia: familyName, especieId: resolvedSpecieId, familiaId: resolvedFamilyId } =
      await resolveTreeTaxonomyForSync(tree);

    const formData: RegisterTreeForm = {
      familia: familyName,
      familiaId: resolvedFamilyId,
      especie: specieName,
      nombreComun: tree.nombreComunLocal || '',
      sitio: tree.sitioNombre || '',
      estadoActual: tree.vivo ? 'Vivo' : 'Muerto',
      estadoRegistro: tree.estadoRegistro ? enumToLabel(tree.estadoRegistro) : (tree.arbolVerificado ? 'Verificado' : 'No verificado'),
      observacionesRevision: parseObservaciones(tree.observacionesRevision),
      colector: tree.colector,
      comentario: tree.comentario || '',
      photoUris,
      especieId: resolvedSpecieId,
      referencia_ubicacion: tree.referencia_ubicacion || '',
      prioridadAtencion: tree.prioridadAtencion || '',
      codigoTemporal: cleanCode(tree.codigoTemporal) || generatePlusCodeFromStrings(features.lat, features.lng),
      codigoFinal: cleanCode(tree.codigoFinal) || '',
      googleCode: cleanCode(tree.googleCode) || '',
      googleCodeSuffix: cleanCode(tree.googleCodeSuffix) || '',
      codeMode: cleanCode(tree.codeMode) || 'PLUS_CODE',

      altitud: features.altitud || '',
      lat: features.lat || '',
      lng: features.lng || '',
      circunferencia: features.cap || '',
      diametro: features.dap || '',
      alturaTotal: features.ht || '',
      alturaComercial: features.hc || '',
      bifurcaciones: features.bifurcaciones || '1',
      inclArbol: features.inclArbol || '',
      compInclArbol: features.compInclArbol || '',
      copaNS: features.copaNS || '',
      copaEO: features.copaEW || '',
      follaje: features.follaje || '',
      madurez: features.madurez || '',
      floracion: features.floracion || '',
      fructificacion: features.fructificacion || '',
      rectitud: features.fusteRectitud || '',
      espacioCrec: features.espaciamiento || '',
      ejeVerde: features.ejeVerde || '',
      ejeVerdeId: features.idTipoZona,
      emplazamiento: features.emplazamiento || '',
      emplazamientoId: features.idTipoSitio,

      fitosanitario: {
        raiz: inconveniences.calidadRaiz || '',
        fuste: inconveniences.calidadFuste || '',
        corteza: inconveniences.calidadCorteza || '',
        ramas: inconveniences.calidadRamas || '',
        hojas: inconveniences.calidadHojas || '',
        cima: inconveniences.calidadCima || '',
        copa: inconveniences.calidadCopa || '',
      },
      tipoEnfermedad: inconveniences.tipoEnfermedad || '',
      enfermedades: inconveniences.enfermedades || '',
      ubicEnfermedades: inconveniences.ubicEnfermedades || '',
      plagas: inconveniences.plagas || '',
      ubicPlagas: inconveniences.ubicPlagas || '',
      problemasFisicos: inconveniences.problemasFisicos || '',
      nivelRiesgoGeneral: inconveniences.nivelRiesgoGeneral || '',
      riesgos: {
        caida: inconveniences.rsgoCaida || '',
        construcciones: inconveniences.rsgoAfeccionConstr || '',
        circulacion: inconveniences.rsgoInterfCirculacion || '',
        redesAereas: inconveniences.rsgoRedesElectricas || '',
        danoRaices: inconveniences.rsgoInfraestructura || '',
        otros: inconveniences.riesgoOtros || '',
      },
      acciones: inconveniences.acciones || '',
      duracionRegistroSeg: tree.duracionRegistroSeg ?? undefined,
    };

    const tenantId = await resolveTenantId(tree.tenantId);
    const storedGoogleCode = cleanCode(tree.googleCode) || cleanCode(tree.codigoTemporal);
    const storedSuffix = cleanCode(tree.googleCodeSuffix) || suffixFromFinalCode(storedGoogleCode, tree.codigoFinal);
    const locallyResolvedCode = await resolveLocalTreeCode(formData.lat, formData.lng, {
      tenantId,
      excludeDraftId: id,
    });
    const storedResolvedCode = storedGoogleCode
      ? await resolveLocalTreeCode(formData.lat, formData.lng, {
        tenantId,
        excludeDraftId: id,
        preferredGoogleCode: storedGoogleCode,
        preferredSuffix: storedSuffix,
      })
      : null;
    const freshCode = storedResolvedCode ?? locallyResolvedCode ?? buildFallbackTreeCode(formData);

    if (__DEV__ && locallyResolvedCode && freshCode.googleCode !== locallyResolvedCode.googleCode) {
      console.warn('[TreeCodeSync] Código base guardado difiere del cálculo local', {
        localTreeId: id,
        lat: formData.lat,
        lng: formData.lng,
        storedGoogleCode: freshCode.googleCode,
        storedCodigoFinal: freshCode.codigoFinal,
        localGoogleCode: locallyResolvedCode.googleCode,
        localCodigoFinal: locallyResolvedCode.codigoFinal,
      });
    }

    let remoteTreeId: string | null = null;
    let registrationResult: SubmitFullRegistrationResult | null = null;
    try {
      // clientRequestId = id_a estable del borrador: cada reintento envía la MISMA clave y el
      // backend (UNIQUE clientRequestId) hace find-or-create — un timeout tras el commit ya no
      // duplica el árbol en el siguiente intento.
      const result = await submitFullRegistration(formData, freshCode, {
        requirePhotoUpload: photoUris.length > 0,
        clientRequestId: tree.id_a,
      });
      registrationResult = result;
      remoteTreeId = result.treeId;
      // register-complete creó el árbol Y su sitio: promover el sitio local pendiente.
      await markLocalSiteVerifiedByName(formData.sitio);
    } catch (error) {
      if (isPendingPhotoUploadError(error)) {
        // El árbol (y su sitio) SÍ se crearon; solo faltan fotos.
        await markLocalSiteVerifiedByName(formData.sitio);
        const codigoFinalPending = error.codigoFinal || null;
        const codeCambiadoPending = freshCode.codigoFinal && codigoFinalPending && codigoFinalPending !== freshCode.codigoFinal;
        await getDb().update(tb_arbol_local)
          .set({
            foto: stringifyPhotoUris(error.pendingPhotoUris.length > 0 ? error.pendingPhotoUris : photoUris),
            photoUploadState: JSON.stringify({
              expectedPhotoCount: photoUris.length,
              pendingPhotoUris: error.pendingPhotoUris.length > 0 ? error.pendingPhotoUris : photoUris,
            }),
            remoteTreeId: error.treeId,
            codigo: error.codigoFinal || error.codigoTemporal || tree.codigo,
            codigoTemporal: error.codigoTemporal || formData.codigoTemporal || null,
            codigoFinal: error.codigoFinal || null,
            googleCode: error.googleCode || null,
            googleCodeSuffix: error.googleCodeSuffix || null,
            codeMode: error.codeMode || 'PLUS_CODE',
            codigoAnterior: codeCambiadoPending ? freshCode.codigoFinal : null,
            syncStatus: SYNC_STATUS_PENDING_PHOTOS,
            sincronizado: false,
            fechaActualizacion: sql`(datetime('now', 'localtime'))`,
          })
          .where(eq(tb_arbol_local.idInterno, id));
      }
      throw error;
    }

    const codigoFinalBackend = registrationResult?.codigoFinal || null;
    const codigoPropuesto = freshCode.codigoFinal || null;
    const codeCambiado = codigoPropuesto && codigoFinalBackend && codigoFinalBackend !== codigoPropuesto;

    await getDb().update(tb_arbol_local)
      .set({
        sincronizado: true,
        remoteTreeId,
        codigo: registrationResult?.codigoFinal || registrationResult?.codigoTemporal || tree.codigo,
        codigoTemporal: registrationResult?.codigoTemporal || formData.codigoTemporal || null,
        codigoFinal: registrationResult?.codigoFinal || null,
        googleCode: registrationResult?.googleCode || null,
        googleCodeSuffix: registrationResult?.googleCodeSuffix || null,
        codeMode: registrationResult?.codeMode || 'PLUS_CODE',
        codigoAnterior: codeCambiado ? codigoPropuesto : null,
        syncStatus: SYNC_STATUS_SYNCED,
        syncedPhotoUris: stringifyPhotoUris(photoUris),
        fechaSincronizacion: sql`(datetime('now', 'localtime'))`,
        fechaActualizacion: sql`(datetime('now', 'localtime'))`,
        totalSincronizaciones: sql`COALESCE(${tb_arbol_local.totalSincronizaciones}, 0) + 1`
      })
      .where(eq(tb_arbol_local.idInterno, id));

    const confirmedGoogleCode = registrationResult?.googleCode || tree.googleCode;
    if (confirmedGoogleCode && typeof tenantId === 'number') {
      try { await reorganizeLocalDrafts(confirmedGoogleCode, tenantId); }
      catch (err) { console.error('[localTreeService] reorganizeLocalDrafts failed after syncLocalTree:', err); }
    }
};

const persistNewLocalPhotoUris = async (photoUris?: string[] | null): Promise<string[]> => {
  if (!photoUris?.length) return [];
  const results = await Promise.all(
    photoUris.map(async (uri) => {
      if (uri.includes('tree_photos/')) return uri;
      return persistLocalPhotoUri(uri);
    })
  );
  return results.filter((uri): uri is string => Boolean(uri));
};

export const updateLocalTree = async (
  id: number,
  form: RegisterTreeForm,
  codePayload: ResolvedTreeCode,
  options?: { isDraft?: boolean; preserveCode?: boolean; writeCode?: boolean },
): Promise<void> => {
  const [tree] = await getDb().select({
    id_a: tb_arbol_local.id_a,
    idSitio: tb_arbol_local.idSitio,
    syncStatus: tb_arbol_local.syncStatus,
    sincronizado: tb_arbol_local.sincronizado,
    remoteTreeId: tb_arbol_local.remoteTreeId,
  }).from(tb_arbol_local).where(eq(tb_arbol_local.idInterno, id));

  if (!tree) throw new Error('Local tree not found');
  if (normalizeSyncStatus(tree.syncStatus, tree.sincronizado) === SYNC_STATUS_PENDING_PHOTOS) {
    throw new Error('Este registro ya existe en el servidor y solo tiene fotos pendientes. Sincroniza las fotos antes de editarlo.');
  }

  const currentStatus = normalizeSyncStatus(tree.syncStatus, tree.sincronizado);
  const wasSynced = currentStatus === SYNC_STATUS_SYNCED || currentStatus === SYNC_STATUS_PENDING_UPDATE;
  const preserveCode = options?.preserveCode ?? false;
  // Por defecto: escribir código salvo en edición synced (preserveCode). El caller puede forzar la
  // escritura (writeCode=true) cuando la ubicación cruzó a otra celda Plus Code y el código cambió.
  const writeCode = options?.writeCode ?? !preserveCode;

  const mappedFeatures = mapFormToFeatures(form);
  const mappedInconveniences = mapFormToInconveniences(form);
  const resolvedCodes = resolveTreeCodes(form);
  const persistedPhotoUris = await persistNewLocalPhotoUris(form.photoUris);
  const storedPhotoValue = persistedPhotoUris.length > 0
    ? JSON.stringify(persistedPhotoUris)
    : null;
  const principalPhotoUri = derivePrincipalPhotoUri(persistedPhotoUris, form.principalPhotoIndex);

  // Determinar nuevo syncStatus
  let newSyncStatus: LocalTreeSyncStatus;
  if (wasSynced) {
    newSyncStatus = SYNC_STATUS_PENDING_UPDATE;
  } else if (options?.isDraft && currentStatus === SYNC_STATUS_PENDING_DRAFT) {
    newSyncStatus = SYNC_STATUS_PENDING_DRAFT;
  } else {
    newSyncStatus = SYNC_STATUS_PENDING_FULL;
  }

  await getDb().transaction(async (tx) => {
    await tx.update(tb_sitio_local)
      .set({
        nombre: form.sitio,
        // Clasificación de sitio (eje verde / emplazamiento): persistirla aquí mantiene
        // tb_sitio_local —fuente de la lista de "Mis Registros" y del re-llenado del editor—
        // consistente con featuresJson. Sin esto la card y la reedición mostraban el valor previo.
        idTipoZona: form.ejeVerdeId ?? null,
        idTipoSitio: form.emplazamientoId ?? null,
      })
      .where(eq(tb_sitio_local.id_s, tree.idSitio));

    await tx.update(tb_arbol_local)
      .set({
        colectorRegistro: form.colector,
        // Una especie pendiente (id reservado negativo) o sin id se persiste como nueva (idEspecie=0
        // + nombres), para que el push la recree por nombre y nunca empuje un id local (FK 400).
        idEspecie: isUnconfirmedCatalogId(form.especieId) ? 0 : form.especieId!,
        comentario: form.comentario,
        foto: storedPhotoValue,
        principalPhotoUri,
        vivo: form.estadoActual === 'Vivo',
        arbolVerificado: form.estadoRegistro === 'Verificado',
        estadoRegistro: labelToEnum(form.estadoRegistro),
        observacionesRevision: serializeObservaciones(form.observacionesRevision),
        // Confirmación explícita del técnico no-admin (checkbox de aceptación). Gobierna, junto con
        // markCorrectionSubmitted, si la corrección de campo sale de "Por Corregir" al enviar.
        correccionRealizada: form.correccionRealizada === true,
        nombre_comun: form.nombreComun || null,
        sincronizado: false,
        // Preservar remoteTreeId si era synced para poder hacer update en el backend
        remoteTreeId: wasSynced ? tree.remoteTreeId : null,
        syncStatus: newSyncStatus,
        photoOnlyUpdate: false,
        fechaSincronizacion: wasSynced ? undefined : null,
        fechaActualizacion: sql`(datetime('now', 'localtime'))`,
        // El nombre de familia se persiste tambien cuando la especie es nueva/pendiente: al
        // sincronizar (idEspecie=0) la familia se resuelve por nombre (crear-o-encontrar), asi una
        // especie nueva bajo una familia EXISTENTE no se queda sin familia.
        familia_nombre: (isUnconfirmedCatalogId(form.especieId) || isUnconfirmedCatalogId(form.familiaId)) ? form.familia : null,
        especie_nombre: isUnconfirmedCatalogId(form.especieId) ? form.especie : null,
        referencia_ubicacion: form.referencia_ubicacion || null,
        prioridadAtencion: form.prioridadAtencion || null,
        // Escribir columnas de código solo cuando corresponde: registro/borrador (writeCode por
        // defecto) o edición synced cuya ubicación cruzó a otra celda Plus Code (writeCode=true). En
        // edición synced sin cambio de celda se preservan (las asignó el backend).
        ...(writeCode ? {
          codigoTemporal: codePayload.googleCode ?? null,
          codigoFinal: codePayload.codigoFinal ?? null,
          googleCode: codePayload.googleCode ?? null,
          googleCodeSuffix: codePayload.googleCodeSuffix ?? null,
          codeMode: 'PLUS_CODE',
          codigo: codePayload.codigoFinal ?? resolvedCodes.codigoTemporal ?? null,
        } : {}),
        duracionRegistroSeg: form.duracionRegistroSeg ?? null,
      })
      .where(eq(tb_arbol_local.idInterno, id));

    await tx.update(tb_caracteristica_local)
      .set({ contenido: JSON.stringify(mappedFeatures) })
      .where(eq(tb_caracteristica_local.idArbol, tree.id_a));

    await tx.update(tb_inconveniente_local)
      .set({ contenido: JSON.stringify(mappedInconveniences) })
      .where(eq(tb_inconveniente_local.idArbol, tree.id_a));
  });

  // Solo reorganizar sufijos para registros no-synced (los synced ya tienen código fijo)
  if (!wasSynced) {
    const googleCode = codePayload?.googleCode ?? form.googleCode;
    const tenantId = await StorageService.getSelectedTenantId();
    if (googleCode && typeof tenantId === 'number') {
      try { await reorganizeLocalDrafts(googleCode, tenantId); }
      catch (err) { console.error('[localTreeService] reorganizeLocalDrafts failed after updateLocalTree:', err); }
    }
  }
};

const normalizeSuf = (s: string | null | undefined): string | null =>
  (s === null || s === undefined || s === '') ? null : String(s).trim().toUpperCase();

/**
 * Reasigna sufijos locales a todos los borradores pendientes del mismo googleCode+tenantId,
 * ordenados por fechaRegistro ASC. Los sufijos se calculan como los primeros disponibles
 * después de los ya confirmados en backend (tb_arbol + tb_arbol_local synced/pending_photos).
 * Se ejecuta en una transacción — si falla, el caller debe manejar el error.
 */
export const reorganizeLocalDrafts = async (
  googleCode: string,
  tenantId: number,
): Promise<void> => {
  await getDb().transaction(async (tx) => {
    const [syncedRemote, syncedLocal] = await Promise.all([
      tx.select({ suf: tb_arbol.googleCodeSuffix })
        .from(tb_arbol)
        .where(and(
          eq(tb_arbol.googleCode, googleCode),
          eq(tb_arbol.tenantId, tenantId),
          eq(tb_arbol.habilitado, true),
          isNull(tb_arbol.deleted_at),
        )),
      tx.select({ suf: tb_arbol_local.googleCodeSuffix })
        .from(tb_arbol_local)
        .where(and(
          eq(tb_arbol_local.googleCode, googleCode),
          eq(tb_arbol_local.tenantId, tenantId),
          eq(tb_arbol_local.habilitado, true),
          or(
            eq(tb_arbol_local.syncStatus, 'synced'),
            and(
              eq(tb_arbol_local.syncStatus, 'pending_photos'),
              isNotNull(tb_arbol_local.remoteTreeId),
            ),
            and(
              eq(tb_arbol_local.syncStatus, 'pending_update'),
              isNotNull(tb_arbol_local.remoteTreeId),
            ),
          ),
        )),
    ]);

    const confirmedSuffixes = new Set<string | null>(
      [...syncedRemote, ...syncedLocal].map(r => normalizeSuf(r.suf))
    );

    const pending = await tx.select({
        idInterno: tb_arbol_local.idInterno,
        googleCodeSuffix: tb_arbol_local.googleCodeSuffix,
        codigoAnterior: tb_arbol_local.codigoAnterior,
        codigoFinal: tb_arbol_local.codigoFinal,
      })
      .from(tb_arbol_local)
      .where(and(
        eq(tb_arbol_local.googleCode, googleCode),
        eq(tb_arbol_local.tenantId, tenantId),
        eq(tb_arbol_local.habilitado, true),
        or(
          eq(tb_arbol_local.syncStatus, 'pending_full'),
          eq(tb_arbol_local.syncStatus, 'pending_draft'),
        ),
      ))
      .orderBy(tb_arbol_local.fechaRegistro, tb_arbol_local.idInterno);

    const available = SUFFIX_ORDER.filter(s => !confirmedSuffixes.has(s));

    if (pending.length > available.length) {
      throw new Error(`Cuadrante lleno: ${googleCode} — más borradores (${pending.length}) que sufijos disponibles (${available.length})`);
    }

    for (let i = 0; i < pending.length; i++) {
      const newSuffix = available[i];
      const record = pending[i];
      if (normalizeSuf(record.googleCodeSuffix) === normalizeSuf(newSuffix)) continue;

      const keepAnterior = record.codigoAnterior ?? record.codigoFinal;

      await tx.update(tb_arbol_local)
        .set({
          googleCodeSuffix: newSuffix,
          codigoFinal: `${googleCode}${newSuffix ?? ''}`,
          codigo: `${googleCode}${newSuffix ?? ''}`,
          codigoAnterior: keepAnterior,
          fechaActualizacion: sql`(datetime('now', 'localtime'))`,
        })
        .where(eq(tb_arbol_local.idInterno, record.idInterno));
    }
  });
};

export const getPendingLocalTreeIds = async (): Promise<number[]> => {
  try {
    const rows = await getDb().select({ id: tb_arbol_local.idInterno })
      .from(tb_arbol_local)
      .where(and(
        eq(tb_arbol_local.sincronizado, false),
        or(
          isNull(tb_arbol_local.syncStatus),
          eq(tb_arbol_local.syncStatus, SYNC_STATUS_PENDING_FULL),
          eq(tb_arbol_local.syncStatus, SYNC_STATUS_PENDING_PHOTOS),
          eq(tb_arbol_local.syncStatus, SYNC_STATUS_PENDING_UPDATE),
        ),
      ))
      .orderBy(
        sql`CASE WHEN ${tb_arbol_local.syncStatus} = 'pending_full' THEN 0 WHEN ${tb_arbol_local.syncStatus} = 'pending_update' THEN 1 ELSE 2 END`,
        tb_arbol_local.fechaRegistro,
        tb_arbol_local.idInterno,
      );
    return rows.map((r) => r.id);
  } catch {
    return [];
  }
};

export const getPendingLocalTreeIdsByTenant = async (tenantId: number): Promise<number[]> => {
  try {
    const now = Date.now();
    const rows = await getDb().select({ id: tb_arbol_local.idInterno })
      .from(tb_arbol_local)
      .where(and(
        eq(tb_arbol_local.sincronizado, false),
        eq(tb_arbol_local.tenantId, tenantId),
        or(
          isNull(tb_arbol_local.syncStatus),
          eq(tb_arbol_local.syncStatus, SYNC_STATUS_PENDING_FULL),
          eq(tb_arbol_local.syncStatus, SYNC_STATUS_PENDING_PHOTOS),
          eq(tb_arbol_local.syncStatus, SYNC_STATUS_PENDING_UPDATE),
        ),
        // Backoff/centinela: excluir los que aún no vencen su próxima ventana de reintento. Un
        // centinela grande (terminal o reintentos agotados) los mantiene fuera del auto-retry hasta
        // un reintento manual. CAST por robustez de afinidad (columna creada en runtime).
        sql`CAST(COALESCE(${tb_arbol_local.nextRetryAt}, 0) AS INTEGER) <= ${now}`,
      ))
      .orderBy(
        sql`CASE WHEN ${tb_arbol_local.syncStatus} = 'pending_full' THEN 0 WHEN ${tb_arbol_local.syncStatus} = 'pending_update' THEN 1 ELSE 2 END`,
        tb_arbol_local.fechaRegistro,
        tb_arbol_local.idInterno,
      );
    return rows.map((row) => row.id);
  } catch {
    return [];
  }
};

export const updateLocalTreePhotos = async (
  id: number,
  newPhotoUris: string[],
  principalPhotoIndex?: number,
): Promise<void> => {
  const [tree] = await getDb().select({
    syncStatus: tb_arbol_local.syncStatus,
    sincronizado: tb_arbol_local.sincronizado,
    remoteTreeId: tb_arbol_local.remoteTreeId,
  }).from(tb_arbol_local).where(eq(tb_arbol_local.idInterno, id));

  if (!tree) throw new Error('Local tree not found');

  const persistedUris = await persistLocalPhotoUris(newPhotoUris);
  const storedPhotoValue = stringifyPhotoUris(persistedUris);
  // URI durable de la principal elegida en el gestor de fotos: fuente de verdad para el sync
  // (register/reconcile) y para reabrir/exportar. Sin esto, la principal marcada offline se perdía.
  const principalPhotoUri = derivePrincipalPhotoUri(persistedUris, principalPhotoIndex);

  const currentStatus = normalizeSyncStatus(tree.syncStatus, tree.sincronizado);
  const wasSynced = currentStatus === SYNC_STATUS_SYNCED || currentStatus === SYNC_STATUS_PENDING_UPDATE;

  await getDb().update(tb_arbol_local)
    .set({
      foto: storedPhotoValue,
      principalPhotoUri,
      fechaActualizacion: sql`(datetime('now', 'localtime'))`,
      ...(wasSynced ? {
        sincronizado: false,
        syncStatus: SYNC_STATUS_PENDING_UPDATE,
        photoOnlyUpdate: true,
        // Preservar remoteTreeId para poder hacer update en backend
      } : {}),
    })
    .where(eq(tb_arbol_local.idInterno, id));
};

export const getPendingOtherTenantCount = async (activeTenantId: number): Promise<number> => {
  try {
    const rows = await getDb().select({ tenantId: tb_arbol_local.tenantId })
      .from(tb_arbol_local)
      .where(eq(tb_arbol_local.sincronizado, false));
    return rows.filter((row) => Number(row.tenantId) !== activeTenantId).length;
  } catch {
    return 0;
  }
};

export const cleanOldSyncedTrees = async (): Promise<void> => {
  // Función neutralizada: los árboles sincronizados ahora persisten localmente por solicitud del usuario
  return;
};

/** Registra el cambio de código post-sincronización para mostrarlo en "Códigos actualizados". */
export const updateLocalTreeCodeChanged = async (
  localTreeId: number,
  payload: {
    codigoAnterior: string;
    googleCode: string;
    googleCodeSuffix: string | null;
    codigoFinal: string;
  },
): Promise<void> => {
  await getDb()
    .update(tb_arbol_local)
    .set({
      codigoAnterior: payload.codigoAnterior,
      googleCode: payload.googleCode,
      googleCodeSuffix: payload.googleCodeSuffix ?? null,
      codigoFinal: payload.codigoFinal,
      codigo: payload.codigoFinal,
      fechaActualizacion: sql`(datetime('now', 'localtime'))`,
    })
    .where(eq(tb_arbol_local.idInterno, localTreeId));
};

/** Marca como revisado el cambio de código (limpia codigoAnterior). */
export const markCodeChangeReviewed = async (localTreeId: number): Promise<void> => {
  await getDb()
    .update(tb_arbol_local)
    .set({ codigoAnterior: null })
    .where(eq(tb_arbol_local.idInterno, localTreeId));
};
