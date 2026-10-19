/**
 * Cliente del módulo de reportes ciudadanos del backend (`/citizen-reports`).
 *
 * - Crear un reporte y leer el catálogo de problemas son públicos (sin sesión).
 * - La bandeja, el detalle y las acciones requieren sesión; asignar, descartar y el listado del
 *   tenant requieren rol administrador.
 * Los errores se lanzan como `ApiError`; la pantalla usa `mapReportError` para el mensaje.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { API_CONFIG } from '@config/apiConfig';
import { ApiError, apiFetch, getAuthHeaders, PUBLIC_JSON_HEADERS } from '@utils/apiUtils';
import { getDeviceId } from '@utils/deviceId';
import { postMultipart } from '@utils/multipartUpload';
import {
  checkLocalEligibility,
  dedupeBy,
  pruneHistory,
  rebaseToApiHost,
  REPORT_LIMITS,
  type ReportEstado,
  type ReportPrioridad,
  type SentReportEntry,
  type StatusTarget,
} from '../domain/reportRules';

export interface ProblemCatalogCategory {
  idCategoria: number;
  categoria: string;
  tipos: { id: number; descripcion: string }[];
}

export interface ReportPerson {
  id: string;
  nombre: string;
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
  asignado: ReportPerson | null;
  fechaAsignacion: string | null;
  createdAt: string;
}

export interface CitizenReportPhoto {
  id: number;
  orden: number;
  url: string;
  variants: { md: string; th: string; mb: string };
}

export interface CitizenReportDetail extends CitizenReportSummary {
  notaResolucion: string | null;
  motivoDescarte: string | null;
  fechaResolucion: string | null;
  updatedAt: string;
  asignador: ReportPerson | null;
  fotos: CitizenReportPhoto[];
}

export interface ReportPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
  nextPage: number | null;
}

export interface ReportPage {
  data: CitizenReportSummary[];
  pagination: ReportPagination;
}

export interface TenantUserOption {
  userId: string;
  userName: string;
  userEmail: string | null;
}

export interface SubmitReportInput {
  treeId: string;
  problemIds: number[];
  descripcion?: string;
  nombreReportante?: string;
  contactoReportante?: string;
  photoUris: string[];
}

export interface CreatedReport {
  id: number;
  estado: ReportEstado;
  createdAt: string;
}

const PAGE_SIZE = 20;
/** Margen bajo el límite de 5 MB del backend (multer) para no rozarlo tras recodificar. */
const SAFE_PHOTO_BYTES = Math.floor(REPORT_LIMITS.maxPhotoBytes * 0.9);
const UPLOADABLE_EXTENSION_RE = /\.(jpe?g|png|webp)$/i;
const CATALOG_TTL_MS = 15 * 60 * 1000;
const SENT_HISTORY_KEY = '@arbolec:citizenReport:sentHistory';

// ---- Público: catálogo y envío -------------------------------------------------------------------

let catalogCache: { at: number; data: ProblemCatalogCategory[] } | null = null;

export const fetchProblemCatalog = async (options: { force?: boolean } = {}): Promise<ProblemCatalogCategory[]> => {
  if (!options.force && catalogCache && Date.now() - catalogCache.at < CATALOG_TTL_MS) {
    return catalogCache.data;
  }
  const response = await apiFetch<{ catalog: ProblemCatalogCategory[] }>(
    API_CONFIG.CITIZEN_REPORTS.PROBLEM_CATALOG,
    { method: 'GET' },
    PUBLIC_JSON_HEADERS,
  );
  const data = (response?.catalog ?? []).filter((category) => category.tipos?.length > 0);
  catalogCache = { at: Date.now(), data };
  return data;
};

/** Una foto del formulario ya no existe en disco (caché limpiada, foto borrada…). */
export class MissingReportPhotoError extends Error {
  constructor() {
    super('Una de las fotos ya no está disponible. Quítala y vuelve a tomarla.');
    this.name = 'MissingReportPhotoError';
  }
}

const mimeFromUri = (uri: string): string => {
  const path = uri.split(/[?#]/)[0].toLowerCase();
  if (path.endsWith('.png')) return 'image/png';
  if (path.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
};

const fileSizeOf = async (uri: string): Promise<number | null> => {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) return null;
  return typeof info.size === 'number' ? info.size : 0;
};

/** Recodifica a JPEG; solo reduce si el lado mayor supera `maxSide` (nunca agranda). */
const reencodeJpeg = async (uri: string, maxSide: number, compress: number): Promise<string> => {
  let image = await ImageManipulator.manipulate(uri).renderAsync();
  if (Math.max(image.width, image.height) > maxSide) {
    const context = ImageManipulator.manipulate(image);
    context.resize(image.width >= image.height ? { width: maxSide } : { height: maxSide });
    image = await context.renderAsync();
  }
  const result = await image.saveAsync({ compress, format: SaveFormat.JPEG, base64: false });
  return result.uri;
};

/**
 * Garantiza que la foto sea aceptable para el backend (jpg/png/webp y < 5 MB). Las que ya pasaron
 * por `prepareTreePhoto` normalmente no necesitan nada; las demás se recodifican a JPEG.
 */
const ensureUploadablePhoto = async (uri: string, index: number) => {
  const size = await fileSizeOf(uri);
  if (size === null) throw new MissingReportPhotoError();

  let finalUri = uri;
  const path = uri.split(/[?#]/)[0];
  if (!UPLOADABLE_EXTENSION_RE.test(path) || size > SAFE_PHOTO_BYTES) {
    finalUri = await reencodeJpeg(uri, 2048, 0.7);
    const reencodedSize = await fileSizeOf(finalUri);
    if (reencodedSize !== null && reencodedSize > SAFE_PHOTO_BYTES) {
      finalUri = await reencodeJpeg(uri, 1600, 0.5);
    }
  }

  const type = mimeFromUri(finalUri);
  const extension = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  return { uri: finalUri, type, name: `reporte_${index + 1}.${extension}` };
};

/**
 * Envía el reporte (campos + 3–5 fotos) en un solo POST multipart. Público. Rechaza con
 * `ApiError` (status 0 = sin red o timeout, resultado incierto) o `MissingReportPhotoError`.
 */
export const submitCitizenReport = async (
  input: SubmitReportInput,
  options: { onProgress?: (fraction: number) => void } = {},
): Promise<CreatedReport> => {
  const deviceId = await getDeviceId();
  const photos = [];
  for (const [index, uri] of input.photoUris.slice(0, REPORT_LIMITS.maxPhotos).entries()) {
    photos.push(await ensureUploadablePhoto(uri, index));
  }

  const formData = new FormData();
  formData.append('treeId', input.treeId);
  formData.append('deviceId', deviceId);
  if (input.problemIds.length > 0) formData.append('problemas', JSON.stringify(input.problemIds));
  if (input.descripcion) formData.append('descripcion', input.descripcion);
  if (input.nombreReportante) formData.append('nombreReportante', input.nombreReportante);
  if (input.contactoReportante) formData.append('contactoReportante', input.contactoReportante);
  // Descriptor de archivo por URI propio de React Native (no es un Blob).
  photos.forEach((photo) => formData.append('photos', photo as unknown as Blob));

  const response = await postMultipart(API_CONFIG.CITIZEN_REPORTS.CREATE, formData, {
    onProgress: options.onProgress,
  });
  if (!response.ok || !response.body?.report) {
    throw new ApiError(response.status, response.body, response.text || `HTTP ${response.status}`);
  }
  return response.body.report as CreatedReport;
};

// ---- Historial local de envíos -------------------------------------------------------------------

const readSentHistory = async (): Promise<SentReportEntry[]> => {
  try {
    const raw = await AsyncStorage.getItem(SENT_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? pruneHistory(parsed) : [];
  } catch {
    return [];
  }
};

/** Bloqueo previo (24 h por árbol, 5 por día) para no subir fotos que el backend rechazaría. */
export const checkReportEligibility = async (treeId: string) =>
  checkLocalEligibility(await readSentHistory(), treeId);

export const recordSentReport = async (treeId: string, reportId: number): Promise<void> => {
  try {
    const history = await readSentHistory();
    history.push({ treeId, reportId, createdAt: Date.now() });
    await AsyncStorage.setItem(SENT_HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Solo es una ayuda previa: el backend aplica el antispam de todas formas.
  }
};

// ---- Con sesión: bandeja, detalle y acciones ----------------------------------------------------

const normalizeSummary = <T extends CitizenReportSummary>(report: T): T => ({
  ...report,
  thumbnail: rebaseToApiHost(report.thumbnail, API_CONFIG.BASE_URL),
});

const normalizePage = (page: ReportPage): ReportPage => ({
  data: (page?.data ?? []).map(normalizeSummary),
  pagination: page?.pagination ?? {
    page: 1,
    limit: PAGE_SIZE,
    total: page?.data?.length ?? 0,
    totalPages: 1,
    hasMore: false,
    nextPage: null,
  },
});

const buildQuery = (params: Record<string, string | number | null | undefined>): string => {
  const parts = Object.entries(params)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return parts.length ? `?${parts.join('&')}` : '';
};

export interface ReportListQuery {
  estados: ReportEstado[];
  page?: number;
  limit?: number;
}

/** Reportes asignados al usuario (de cualquier tenant), ordenados por prioridad y antigüedad. */
export const fetchMyAssignedReports = async (query: ReportListQuery): Promise<ReportPage> => {
  const headers = await getAuthHeaders();
  const url = `${API_CONFIG.CITIZEN_REPORTS.MY_ASSIGNED}${buildQuery({
    estado: query.estados.join(','),
    page: query.page ?? 1,
    limit: query.limit ?? PAGE_SIZE,
  })}`;
  return normalizePage(await apiFetch<ReportPage>(url, { method: 'GET' }, headers));
};

/** Listado del tenant (admin), del más reciente al más antiguo. */
export const fetchTenantReports = async (query: ReportListQuery & { tenantId: number }): Promise<ReportPage> => {
  const headers = await getAuthHeaders();
  const url = `${API_CONFIG.CITIZEN_REPORTS.LIST}${buildQuery({
    estado: query.estados.join(','),
    tenantId: query.tenantId,
    page: query.page ?? 1,
    limit: query.limit ?? PAGE_SIZE,
  })}`;
  return normalizePage(await apiFetch<ReportPage>(url, { method: 'GET' }, headers));
};

/** Reportes abiertos asignados al usuario y, si es admin, los pendientes de asignar del tenant. */
export const fetchOpenReportCount = async (params: { isAdmin: boolean; tenantId: number | null }): Promise<number> => {
  const requests: Promise<ReportPage>[] = [
    fetchMyAssignedReports({ estados: ['asignado', 'en_atencion'], limit: 1 }),
  ];
  if (params.isAdmin && params.tenantId) {
    requests.push(fetchTenantReports({ estados: ['pendiente'], tenantId: params.tenantId, limit: 1 }));
  }
  const pages = await Promise.all(requests);
  return pages.reduce((total, page) => total + (page.pagination?.total ?? page.data.length), 0);
};

export const fetchReportDetail = async (reportId: number): Promise<CitizenReportDetail> => {
  const headers = await getAuthHeaders();
  const { report } = await apiFetch<{ report: CitizenReportDetail }>(
    API_CONFIG.CITIZEN_REPORTS.DETAIL(reportId),
    { method: 'GET' },
    headers,
  );
  const rebase = (url: string | null | undefined) => rebaseToApiHost(url, API_CONFIG.BASE_URL) ?? '';
  return {
    ...normalizeSummary(report),
    fotos: (report.fotos ?? []).map((foto) => ({
      id: foto.id,
      orden: foto.orden,
      url: rebase(foto.url),
      variants: {
        md: rebase(foto.variants?.md ?? foto.url),
        th: rebase(foto.variants?.th ?? foto.url),
        mb: rebase(foto.variants?.mb ?? foto.url),
      },
    })),
  };
};

export const assignReport = async (reportId: number, userId: string, prioridad: ReportPrioridad): Promise<void> => {
  const headers = await getAuthHeaders();
  await apiFetch(
    API_CONFIG.CITIZEN_REPORTS.ASSIGN(reportId),
    { method: 'PUT', body: JSON.stringify({ userId, prioridad }) },
    headers,
  );
};

export const updateReportStatus = async (
  reportId: number,
  estado: StatusTarget,
  notaResolucion?: string,
): Promise<void> => {
  const headers = await getAuthHeaders();
  const nota = notaResolucion?.trim();
  await apiFetch(
    API_CONFIG.CITIZEN_REPORTS.STATUS(reportId),
    { method: 'PUT', body: JSON.stringify(nota ? { estado, notaResolucion: nota } : { estado }) },
    headers,
  );
};

export const discardReport = async (reportId: number, motivo?: string): Promise<void> => {
  const headers = await getAuthHeaders();
  const reason = motivo?.trim();
  await apiFetch(
    API_CONFIG.CITIZEN_REPORTS.DISCARD(reportId),
    { method: 'PUT', body: JSON.stringify(reason ? { motivo: reason } : {}) },
    headers,
  );
};

/** Usuarios del tenant a los que se puede asignar (admin). Un usuario aparece una sola vez. */
export const fetchTenantUsers = async (tenantId: number): Promise<TenantUserOption[]> => {
  const headers = await getAuthHeaders();
  const response = await apiFetch<{ assignments: TenantUserOption[] }>(
    API_CONFIG.USER_TENANTS.LIST_BY_TENANT(tenantId),
    { method: 'GET' },
    headers,
  );
  const users = dedupeBy(response?.assignments ?? [], (assignment) => assignment.userId);
  return users
    .map((user) => ({ userId: user.userId, userName: user.userName || user.userEmail || 'Usuario', userEmail: user.userEmail ?? null }))
    .sort((a, b) => a.userName.localeCompare(b.userName, 'es'));
};
