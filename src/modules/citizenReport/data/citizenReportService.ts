import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { API_CONFIG } from '@config/apiConfig';
import { ApiError, apiFetch, getAuthHeaders, isApiError } from '@utils/apiUtils';

const DEVICE_ID_STORAGE_KEY = 'citizen_report_device_id';
const SUBMIT_TIMEOUT_MS = 60000;

export const MIN_REPORT_PHOTOS = 3;
export const MAX_REPORT_PHOTOS = 5;

export type ReportEstado = 'pendiente' | 'asignado' | 'en_atencion' | 'resuelto' | 'descartado';
export type ReportPrioridad = 'baja' | 'media' | 'alta' | 'urgente';

export interface ProblemCatalogCategory {
  idCategoria: number;
  categoria: string;
  tipos: { id: number; descripcion: string }[];
}

export interface CitizenReportSummary {
  id: number;
  estado: ReportEstado;
  prioridad: ReportPrioridad | null;
  descripcion: string | null;
  nombreReportante: string | null;
  contactoReportante: string | null;
  tenantId: number | null;
  arbol: { id: string; codigo: string | null };
  problemas: { id: number; descripcion: string | null; categoria: string | null }[];
  fotoCount: number;
  thumbnail: string | null;
  asignado: { id: string; nombre: string } | null;
  fechaAsignacion: string | null;
  createdAt: string;
}

export interface CitizenReportDetail extends CitizenReportSummary {
  notaResolucion: string | null;
  motivoDescarte: string | null;
  fechaResolucion: string | null;
  updatedAt: string;
  asignador: { id: string; nombre: string } | null;
  fotos: {
    id: number;
    orden: number;
    originalName: string | null;
    size: number | null;
    url: string;
    variants: { md: string; th: string; mb: string };
  }[];
}

export interface ReportPage {
  data: CitizenReportSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
    nextPage: number | null;
  };
}

export interface TenantUserOption {
  userId: string;
  userName: string;
  userEmail: string;
}

export interface SubmitReportInput {
  treeId: string;
  problemIds: number[];
  descripcion?: string;
  nombreReportante?: string;
  contactoReportante?: string;
  photoUris: string[];
}

/** Mensajes amigables para los códigos de error del backend de reportes. */
const FRIENDLY_ERROR_MESSAGES: Record<string, string> = {
  duplicateOpenReport: 'Ya enviaste un reporte para este árbol y todavía está en proceso de atención.',
  treeCooldown: 'Ya reportaste este árbol en las últimas 24 horas. Inténtalo más tarde.',
  deviceRateLimitExceeded: 'Alcanzaste el límite de reportes por hoy desde este dispositivo.',
  ipRateLimitExceeded: 'Se alcanzó el límite de reportes por hoy desde esta red. Inténtalo mañana.',
  treeNotFound: 'El árbol que intentas reportar no existe en el sistema.',
  treeNotAvailable: 'Este árbol ya no está disponible para reportes.',
  photosRequired: `Debes adjuntar entre ${MIN_REPORT_PHOTOS} y ${MAX_REPORT_PHOTOS} fotos del problema.`,
  invalidPhotos: 'Alguna foto no es válida (máx. 5 imágenes JPG/PNG/WebP de 5 MB).',
  invalidImage: 'No se pudo procesar una de las fotos. Intenta tomarla de nuevo.',
  invalidProblemTypes: 'La selección de problemas no es válida. Actualiza el catálogo e intenta de nuevo.',
};

export const getFriendlyReportError = (err: unknown): string => {
  if (isApiError(err)) {
    const slug = err.body?.error as string | undefined;
    if (slug && FRIENDLY_ERROR_MESSAGES[slug]) return FRIENDLY_ERROR_MESSAGES[slug];
    if (err.status === 400 && err.body?.errors?.length) {
      return err.body.errors[0]?.msg || 'Los datos del reporte no son válidos.';
    }
    if (err.status === 0) return 'Sin conexión. Verifica tu internet e inténtalo de nuevo.';
  }
  return 'No se pudo enviar el reporte. Inténtalo de nuevo en unos minutos.';
};

/** UUID persistente del dispositivo para antispam de reportes anónimos. */
export const getDeviceId = async (): Promise<string> => {
  const stored = await AsyncStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (stored) return stored;
  const generated = Crypto.randomUUID().toLowerCase();
  await AsyncStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
  return generated;
};

const PUBLIC_JSON_HEADERS = { 'Content-Type': 'application/json' } as any;

/**
 * Reescribe el origen (esquema + host + puerto) de las URLs de fotos que
 * devuelve el backend para que apunten al host que la app realmente usa.
 *
 * El backend las construye con su propio API_BASE_URL, que en desarrollo es
 * `http://localhost:4000`: desde el dispositivo Android "localhost" es el
 * propio teléfono, así que las imágenes no cargaban. Solo se sustituye el
 * origen y se conserva la ruta, de modo que en producción (mismo host que
 * BASE_URL) la URL queda idéntica.
 */
const rebaseToApiHost = (url: string | null | undefined): string => {
  if (!url) return '';
  const origin = API_CONFIG.BASE_URL.match(/^https?:\/\/[^/]+/i)?.[0];
  if (!origin) return url;
  return url.replace(/^https?:\/\/[^/]+/i, origin);
};

const normalizeReportSummaryUrls = (report: CitizenReportSummary): CitizenReportSummary => ({
  ...report,
  thumbnail: report.thumbnail ? rebaseToApiHost(report.thumbnail) : null,
});

export const fetchProblemCatalog = async (): Promise<ProblemCatalogCategory[]> => {
  const response = await apiFetch<{ catalog: ProblemCatalogCategory[] }>(
    API_CONFIG.CITIZEN_REPORTS.PROBLEM_CATALOG,
    { method: 'GET' },
    PUBLIC_JSON_HEADERS,
  );
  return response.catalog;
};

const getMimeTypeFromUri = (uri: string): string => {
  const normalized = uri.toLowerCase();
  if (normalized.endsWith('.png')) return 'image/png';
  if (normalized.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
};

const getFileNameFromUri = (uri: string, index: number): string => {
  const lastSegment = (uri.split('/').pop() || '').split('?')[0];
  return lastSegment || `reporte_${index + 1}.jpg`;
};

const LOG_TAG = '[CitizenReport]';

/**
 * POST multipart vía XMLHttpRequest.
 *
 * NO usar `fetch`: Expo sustituye el fetch global por `expo/fetch` (WinterCG),
 * cuyo serializador de FormData solo admite string, Blob o File y rechaza el
 * descriptor de archivo por URI de React Native ({uri, type, name}) con
 * "Unsupported FormDataPart implementation". XHR es la capa que usa RN por
 * debajo y sí sube archivos locales por URI sin cargarlos en memoria JS.
 *
 * Tampoco se fija Content-Type: RN lo genera con el boundary correcto.
 */
const postMultipart = (
  url: string,
  formData: FormData,
): Promise<{ status: number; text: string }> =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.timeout = SUBMIT_TIMEOUT_MS;
    request.onload = () => resolve({ status: request.status, text: request.responseText ?? '' });
    request.onerror = () => reject(new Error('No se pudo conectar con el servidor'));
    request.ontimeout = () => reject(new Error('Tiempo de espera agotado'));
    request.send(formData);
  });

/**
 * Diagnóstico: confirma que el archivo de la foto existe y es legible. Un URI
 * inválido/borrado hace que RN falle todo el multipart con "Network request
 * failed", indistinguible de un fallo de red real.
 */
const inspectPhotoFile = async (uri: string): Promise<string> => {
  // API legacy (getInfoAsync) y API nueva (clase File) según versión de expo-file-system.
  try {
    const legacy = require('expo-file-system/legacy');
    const info = await legacy.getInfoAsync(uri);
    return info?.exists ? `existe (${info.size ?? '?'} bytes)` : 'NO EXISTE';
  } catch (legacyError: any) {
    try {
      const { File } = require('expo-file-system');
      const file = new File(uri);
      return file.exists ? `existe (${file.size ?? '?'} bytes)` : 'NO EXISTE';
    } catch (modernError: any) {
      return `no verificable (${modernError?.message ?? legacyError?.message ?? 'desconocido'})`;
    }
  }
};

/**
 * Envía el reporte ciudadano como multipart (campos + 3–5 fotos) en un solo
 * POST atómico. Público: no requiere sesión. Lanza ApiError en fallo; usar
 * getFriendlyReportError para el mensaje al usuario.
 *
 * Usa fetch directo con Content-Type multipart explícito y SIN AbortController,
 * replicando el patrón de registerService.registerTreePhotos: en Android RN,
 * FormData con archivos vía apiFetch (signal + headers vacíos) falla con
 * "Network request failed" aunque el backend esté accesible.
 */
export const submitCitizenReport = async (
  input: SubmitReportInput,
): Promise<{ id: number; estado: ReportEstado; createdAt: string }> => {
  const deviceId = await getDeviceId();

  const url = API_CONFIG.CITIZEN_REPORTS.CREATE;
  const photoUris = input.photoUris.slice(0, MAX_REPORT_PHOTOS);

  const formData = new FormData();
  formData.append('treeId', input.treeId);
  formData.append('deviceId', deviceId);
  if (input.problemIds.length > 0) formData.append('problemas', JSON.stringify(input.problemIds));
  if (input.descripcion) formData.append('descripcion', input.descripcion);
  if (input.nombreReportante) formData.append('nombreReportante', input.nombreReportante);
  if (input.contactoReportante) formData.append('contactoReportante', input.contactoReportante);

  const photoDescriptors = photoUris.map((uri, index) => ({
    uri,
    type: getMimeTypeFromUri(uri),
    name: getFileNameFromUri(uri, index),
  }));

  photoDescriptors.forEach(descriptor => {
    formData.append('photos', descriptor as any);
  });

  if (__DEV__) {
    console.log(`${LOG_TAG} ── Enviando reporte ──────────────────────────`);
    console.log(`${LOG_TAG} URL:`, url);
    console.log(`${LOG_TAG} BASE_URL configurada:`, API_CONFIG.BASE_URL);
    console.log(`${LOG_TAG} treeId:`, input.treeId);
    console.log(`${LOG_TAG} deviceId:`, deviceId);
    console.log(`${LOG_TAG} problemas:`, JSON.stringify(input.problemIds));
    console.log(`${LOG_TAG} descripcion:`, input.descripcion ? `"${input.descripcion}"` : '(vacía)');
    console.log(`${LOG_TAG} fotos:`, photoDescriptors.length);
    for (let i = 0; i < photoDescriptors.length; i += 1) {
      const descriptor = photoDescriptors[i];
      const fileState = await inspectPhotoFile(descriptor.uri);
      console.log(
        `${LOG_TAG}   foto[${i}] name=${descriptor.name} type=${descriptor.type} archivo=${fileState}`
      );
      console.log(`${LOG_TAG}   foto[${i}] uri=${descriptor.uri}`);
    }
  }

  let status: number;
  let text: string;
  const startedAt = Date.now();
  try {
    ({ status, text } = await postMultipart(url, formData));
  } catch (err: any) {
    if (__DEV__) {
      console.error(`${LOG_TAG} ✖ envío FALLÓ tras ${Date.now() - startedAt}ms`);
      console.error(`${LOG_TAG}   error.name:`, err?.name);
      console.error(`${LOG_TAG}   error.message:`, err?.message);
      console.error(
        `${LOG_TAG}   Revisa que el dispositivo alcance ${API_CONFIG.BASE_URL} y que las fotos existan.`
      );
    }
    throw new ApiError(0, { retryable: true }, err?.message || 'Error de red');
  }

  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }

  if (__DEV__) {
    console.log(`${LOG_TAG} ✔ respuesta HTTP ${status} en ${Date.now() - startedAt}ms`);
    console.log(`${LOG_TAG}   body:`, text ? text.slice(0, 500) : '(vacío)');
  }

  if (status < 200 || status >= 300) {
    throw new ApiError(status, body, text || `HTTP ${status}`);
  }

  return body.report;
};

export const fetchMyAssignedReports = async (estado?: string): Promise<ReportPage> => {
  const headers = await getAuthHeaders();
  const url = estado
    ? `${API_CONFIG.CITIZEN_REPORTS.MY_ASSIGNED}?estado=${encodeURIComponent(estado)}`
    : API_CONFIG.CITIZEN_REPORTS.MY_ASSIGNED;
  const page = await apiFetch<ReportPage>(url, { method: 'GET' }, headers);
  return { ...page, data: page.data.map(normalizeReportSummaryUrls) };
};

/**
 * Cantidad de reportes abiertos asignados al usuario (para el badge del menú).
 * Devuelve 0 ante cualquier fallo: el badge nunca debe romper el drawer.
 */
export const fetchMyAssignedCount = async (): Promise<number> => {
  try {
    const page = await fetchMyAssignedReports('asignado,en_atencion');
    return page.pagination?.total ?? page.data.length;
  } catch {
    return 0;
  }
};

/** Listado admin (por defecto pendientes, para la pestaña "Por asignar"). */
export const fetchReportsByEstado = async (estado: string): Promise<ReportPage> => {
  const headers = await getAuthHeaders();
  const url = `${API_CONFIG.CITIZEN_REPORTS.LIST}?estado=${encodeURIComponent(estado)}`;
  const page = await apiFetch<ReportPage>(url, { method: 'GET' }, headers);
  return { ...page, data: page.data.map(normalizeReportSummaryUrls) };
};

export const fetchReportDetail = async (reportId: number): Promise<CitizenReportDetail> => {
  const headers = await getAuthHeaders();
  const response = await apiFetch<{ report: CitizenReportDetail }>(
    API_CONFIG.CITIZEN_REPORTS.DETAIL(reportId),
    { method: 'GET' },
    headers,
  );
  const report = response.report;
  return {
    ...report,
    thumbnail: report.thumbnail ? rebaseToApiHost(report.thumbnail) : null,
    fotos: (report.fotos ?? []).map(foto => ({
      ...foto,
      url: rebaseToApiHost(foto.url),
      variants: {
        md: rebaseToApiHost(foto.variants?.md),
        th: rebaseToApiHost(foto.variants?.th),
        mb: rebaseToApiHost(foto.variants?.mb),
      },
    })),
  };
};

export const assignReport = async (
  reportId: number,
  userId: string,
  prioridad: ReportPrioridad,
): Promise<void> => {
  const headers = await getAuthHeaders();
  await apiFetch(
    API_CONFIG.CITIZEN_REPORTS.ASSIGN(reportId),
    { method: 'PUT', body: JSON.stringify({ userId, prioridad }) },
    headers,
  );
};

export const updateReportStatus = async (
  reportId: number,
  estado: 'en_atencion' | 'resuelto',
  notaResolucion?: string,
): Promise<void> => {
  const headers = await getAuthHeaders();
  await apiFetch(
    API_CONFIG.CITIZEN_REPORTS.STATUS(reportId),
    { method: 'PUT', body: JSON.stringify({ estado, notaResolucion }) },
    headers,
  );
};

/** Usuarios asignables del tenant (requiere admin). */
export const fetchTenantUsers = async (tenantId: number): Promise<TenantUserOption[]> => {
  const headers = await getAuthHeaders();
  const response = await apiFetch<{ assignments: TenantUserOption[] }>(
    API_CONFIG.USER_TENANTS.LIST_BY_TENANT(tenantId),
    { method: 'GET' },
    headers,
  );
  const uniqueByUser = new Map<string, TenantUserOption>();
  for (const assignment of response.assignments) {
    if (assignment.userId && !uniqueByUser.has(assignment.userId)) {
      uniqueByUser.set(assignment.userId, assignment);
    }
  }
  return Array.from(uniqueByUser.values());
};
