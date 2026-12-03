import { eq, sql } from 'drizzle-orm';
import { getDb } from '../../../../../database/config';
import { tb_arbol } from '../../../../../../db/schema/arbol';
import { tb_arbol_detalle_local } from '../../../../../../db/schema/local_drafts';
import { getTreeById, transformServerToForm } from '../../TreeList/data/TreeApiService';
import { getTreePhotos } from './registerService';
import { StorageService } from '@utils/storage';
import { RegisterTreeForm } from '../types';
import { mapFormToRecordFields, type TreeRecordDetailFields } from '../utils/mapFormToRecordFields';

/**
 * treeDetailService — preparación y cache de DETALLE COMPLETO de árboles sincronizados.
 *
 * El espejo local (tb_arbol + tb_caracteristica con meta 2,3,5,6) es parcial: solo trae
 * lat/lng/dap/ht. Para editar un árbol sincronizado sin perder datos hay que descargar su
 * detalle completo (GET /feature/:id + /tree-photos) y guardarlo en tb_arbol_detalle_local.
 *
 * Reglas:
 * - Preparar ≠ adoptar: esto SOLO llena la cache de lectura; la fila editable (pending_update)
 *   la crea el editor vía adoptRemoteTreeForEdit.
 * - Un árbol queda "listo" únicamente si /feature Y /tree-photos descargaron con éxito.
 * - Frescura: la cache es válida mientras detailUpdatedAt >= tb_arbol.fecha_actualizo (epoch ms).
 */

// Normaliza un raw integer de SQLite (segundos o ms) a epoch ms.
// Umbral 1e10: segundos actuales ~1.7e9, ms actuales ~1.7e12. Espeja toISOSafe de serverTreeService.
const toEpochMs = (value: number | null | undefined): number | null => {
  if (value == null) return null;
  const num = Number(value);
  if (!isFinite(num) || num <= 0) return null;
  return num > 1e10 ? num : num * 1000;
};

export interface PrepareTreeDetailResult {
  success: boolean;
  error?: 'NO_REMOTE_ID' | 'NO_CONNECTION' | 'DETAIL_UNAVAILABLE' | 'PHOTOS_UNAVAILABLE' | 'DETAIL_INCOMPLETE';
  message?: string;
}

export interface TreeDetailReadiness {
  photosLoaded: boolean;
  detailComplete: boolean;
  detailUpdatedAt: number | null;
}

export interface TreeDetailCacheEntry extends TreeDetailReadiness {
  detalleForm: RegisterTreeForm;
  photoUris: string[];
}

interface TreeRecordIds {
  id_a?: string | null;
  remoteTreeId?: string | null;
}

/**
 * Id con el que se ESCRIBE, se verifica el readiness y se LEE la cache de detalle
 * (tb_arbol_detalle_local.id_a). Debe ser idéntico en las tres rutas o la card aparece
 * "Listo para editar" pero el editor no encuentra la fila (→ "Datos no preparados").
 * En cards locales sincronizadas id_a (UUID local) ≠ remoteTreeId (id del servidor);
 * la cache usa id_a primero, así que la lectura DEBE usar la misma precedencia.
 * Las peticiones HTTP usan resolveServerTreeId, no necesariamente el id de cache.
 */
export const resolveDetailCacheId = (item: TreeRecordIds): string | undefined =>
  item?.id_a || item?.remoteTreeId || undefined;

/**
 * Id del servidor para adoptar/sincronizar la edición: reusa la fila local existente por
 * remoteTreeId (evita duplicados) y es el target de PATCH/upload en el sync. Distinto del
 * cache id en cards locales sincronizadas, donde remoteTreeId es el id remoto real.
 */
export const resolveServerTreeId = (item: TreeRecordIds): string | undefined =>
  item?.remoteTreeId || item?.id_a || undefined;

/** Lee la fecha_actualizo del espejo (tb_arbol) para un árbol, normalizada a epoch ms. */
export const getMirrorUpdatedAtMs = async (remoteTreeId: string): Promise<number | null> => {
  try {
    const [row] = await getDb()
      .select({ updatedAt: sql<number | null>`${tb_arbol.fecha_actualizo}` })
      .from(tb_arbol)
      .where(eq(tb_arbol.id_a, remoteTreeId));
    return toEpochMs(row?.updatedAt);
  } catch {
    return null;
  }
};

/** Mapa id_a -> fecha_actualizo (epoch ms) del espejo, scope por tenant. Para readiness en listas. */
export const getMirrorUpdatedAtMap = async (
  tenantId: number | null,
): Promise<Map<string, number | null>> => {
  const map = new Map<string, number | null>();
  if (typeof tenantId !== 'number') return map;
  try {
    const rows = await getDb()
      .select({ id_a: tb_arbol.id_a, updatedAt: sql<number | null>`${tb_arbol.fecha_actualizo}` })
      .from(tb_arbol)
      .where(eq(tb_arbol.tenantId, tenantId));
    for (const r of rows) map.set(r.id_a, toEpochMs(r.updatedAt));
  } catch (error) {
    console.warn('[treeDetailService] getMirrorUpdatedAtMap error:', error);
  }
  return map;
};

/** Mapa id_a -> readiness (photosLoaded, detailUpdatedAt) de la cache, scope por tenant. */
export const getDetailReadinessMap = async (
  tenantId: number | null,
): Promise<Map<string, TreeDetailReadiness>> => {
  const map = new Map<string, TreeDetailReadiness>();
  try {
    const base = getDb()
      .select({
        id_a: tb_arbol_detalle_local.id_a,
        photosLoaded: tb_arbol_detalle_local.photosLoaded,
        detailComplete: tb_arbol_detalle_local.detailComplete,
        detailUpdatedAt: tb_arbol_detalle_local.detailUpdatedAt,
      })
      .from(tb_arbol_detalle_local);
    const rows = typeof tenantId === 'number'
      ? await base.where(eq(tb_arbol_detalle_local.tenantId, tenantId))
      : await base;
    for (const r of rows) {
      map.set(r.id_a, {
        photosLoaded: Boolean(r.photosLoaded),
        detailComplete: Boolean(r.detailComplete),
        detailUpdatedAt: r.detailUpdatedAt ?? null,
      });
    }
  } catch (error) {
    console.warn('[treeDetailService] getDetailReadinessMap error:', error);
  }
  return map;
};

export interface DetailPhotos {
  photoUris: string[];
  principalPhotoIndex: number;
}

/**
 * Mapa id_a -> fotos descargadas (tb_arbol_detalle_local), scope por tenant. Para PINTAR la card
 * y el visor en Mis Registros. Complementa las fotos del espejo tras "descargar datos".
 * Solo incluye filas con al menos una foto. Mostrar imágenes no habilita la edición del detalle.
 */
export const getDetailPhotosMap = async (
  tenantId: number | null,
): Promise<Map<string, DetailPhotos>> => {
  const map = new Map<string, DetailPhotos>();
  try {
    const base = getDb()
      .select({
        id_a: tb_arbol_detalle_local.id_a,
        photoUris: tb_arbol_detalle_local.photoUris,
        detalleForm: tb_arbol_detalle_local.detalleForm,
      })
      .from(tb_arbol_detalle_local);
    const rows = typeof tenantId === 'number'
      ? await base.where(eq(tb_arbol_detalle_local.tenantId, tenantId))
      : await base;
    for (const r of rows) {
      if (!r.photoUris) continue;
      let photoUris: string[];
      try {
        photoUris = JSON.parse(r.photoUris) as string[];
      } catch {
        continue;
      }
      if (!Array.isArray(photoUris) || photoUris.length === 0) continue;
      // El índice de la principal vive dentro de detalleForm; está alineado al orden de photoUris
      // (mismo orden de servidor con el que prepareTreeDetail lo calculó).
      let principalPhotoIndex = 0;
      try {
        const parsed = JSON.parse(r.detalleForm) as { principalPhotoIndex?: number };
        if (typeof parsed?.principalPhotoIndex === 'number') principalPhotoIndex = parsed.principalPhotoIndex;
      } catch {
        // default 0
      }
      map.set(r.id_a, { photoUris, principalPhotoIndex });
    }
  } catch (error) {
    console.warn('[treeDetailService] getDetailPhotosMap error:', error);
  }
  return map;
};

/**
 * Mapa id_a -> campos de la ficha descargada (mediciones, sanidad, riesgos…) ya planos para la
 * tarjeta de Mis Registros, scope por tenant. Solo filas estructuralmente completas. Mostrar la
 * ficha no exige que esté fresca respecto al espejo: eso solo condiciona la edición (isDetailReady).
 */
export const getDetailFieldsMap = async (
  tenantId: number | null,
): Promise<Map<string, TreeRecordDetailFields>> => {
  const map = new Map<string, TreeRecordDetailFields>();
  try {
    const base = getDb()
      .select({
        id_a: tb_arbol_detalle_local.id_a,
        detalleForm: tb_arbol_detalle_local.detalleForm,
        detailComplete: tb_arbol_detalle_local.detailComplete,
      })
      .from(tb_arbol_detalle_local);
    const rows = typeof tenantId === 'number'
      ? await base.where(eq(tb_arbol_detalle_local.tenantId, tenantId))
      : await base;
    for (const r of rows) {
      if (!r.detailComplete || !r.detalleForm) continue;
      try {
        const form = JSON.parse(r.detalleForm) as Partial<RegisterTreeForm>;
        const fields = mapFormToRecordFields(form);
        if (Object.keys(fields).length > 0) map.set(r.id_a, fields);
      } catch {
        // Fila corrupta: se ignora; la descarga la reescribe.
      }
    }
  } catch (error) {
    console.warn('[treeDetailService] getDetailFieldsMap error:', error);
  }
  return map;
};

/**
 * Decide si un árbol está "listo para editar".
 * - Requiere cache con fotos cargadas con éxito Y detalle estructuralmente completo.
 * - Si el espejo no tiene versión (mirror null), la cache es autoritativa.
 * - Si el espejo tiene versión, la cache debe ser igual o más nueva.
 */
export const isDetailReady = (
  cache: TreeDetailReadiness | null | undefined,
  mirrorUpdatedAtMs: number | null,
): boolean => {
  if (!cache || !cache.photosLoaded) return false;
  // Solo se persisten descargas completas, pero filas viejas (pre-detailComplete) podrían
  // tener detailComplete=false: no marcarlas listas hasta re-descargar.
  if (!cache.detailComplete) return false;
  if (mirrorUpdatedAtMs == null) return true;
  if (cache.detailUpdatedAt == null) return false;
  return cache.detailUpdatedAt >= mirrorUpdatedAtMs;
};

/** Lee la cache de detalle de un árbol para abrir el editor offline. */
export const getTreeDetailCache = async (
  remoteTreeId: string,
): Promise<TreeDetailCacheEntry | null> => {
  try {
    const [row] = await getDb()
      .select()
      .from(tb_arbol_detalle_local)
      .where(eq(tb_arbol_detalle_local.id_a, remoteTreeId));
    if (!row) return null;
    const detalleForm = JSON.parse(row.detalleForm) as RegisterTreeForm;
    const photoUris = row.photoUris ? (JSON.parse(row.photoUris) as string[]) : [];
    return {
      detalleForm: { ...detalleForm, photoUris },
      photoUris,
      photosLoaded: Boolean(row.photosLoaded),
      detailComplete: Boolean(row.detailComplete),
      detailUpdatedAt: row.detailUpdatedAt ?? null,
    };
  } catch (error) {
    console.warn('[treeDetailService] getTreeDetailCache parse error:', error);
    return null;
  }
};

/**
 * Descarga el detalle completo + fotos de un árbol sincronizado y lo guarda en cache.
 * NO adopta ni crea pending_update. Solo marca "listo" si AMBAS llamadas tuvieron éxito:
 * si getTreePhotos falla, NO persiste la fila (una lista de fotos no autoritativa haría que
 * el sync borre las fotos remotas vía reconcileTreePhotos).
 */
export const prepareTreeDetail = async (
  remoteTreeId: string,
  cacheId: string = remoteTreeId,
): Promise<PrepareTreeDetailResult> => {
  if (!remoteTreeId) {
    return { success: false, error: 'NO_REMOTE_ID', message: 'El árbol no tiene identificador remoto.' };
  }

  const detailResult = await getTreeById(remoteTreeId);
  if (!detailResult.success || !detailResult.data) {
    return {
      success: false,
      error: detailResult.error === 'NO_CONNECTION' ? 'NO_CONNECTION'
        : detailResult.error === 'DETAIL_INCOMPLETE' ? 'DETAIL_INCOMPLETE' : 'DETAIL_UNAVAILABLE',
      message: detailResult.message,
    };
  }

  // Completitud estructural: si /feature no devolvió la forma completa, NO persistir ni marcar
  // listo → la card queda en "descargar" y el usuario puede reintentar (evita editor con huecos).
  if (!detailResult.complete) {
    return {
      success: false,
      error: 'DETAIL_INCOMPLETE',
      message: 'El servidor no devolvió todos los datos del árbol. Reintenta con buena conexión.',
    };
  }

  const detalleForm = transformServerToForm(detailResult.data);

  // photoUris=[] es válido SOLO si la llamada respondió con éxito (árbol sin fotos).
  // Si la llamada falla, abortamos: no marcar listo con una lista no autoritativa.
  let photoUris: string[];
  let principalPhotoIndex = 0;
  try {
    const serverPhotos = await getTreePhotos(remoteTreeId);
    photoUris = serverPhotos.map((p) => p.url);
    const serverPrincipalIdx = serverPhotos.findIndex((p) => Boolean(Number(p.es_principal)));
    principalPhotoIndex = serverPrincipalIdx >= 0 ? serverPrincipalIdx : 0;
  } catch (photoErr) {
    console.warn('[treeDetailService] getTreePhotos falló; no se marca el árbol como listo:', photoErr);
    return {
      success: false,
      error: 'PHOTOS_UNAVAILABLE',
      message: 'No se pudieron descargar las fotos del árbol. Intenta nuevamente con buena conexión.',
    };
  }

  const tenantId = await StorageService.getSelectedTenantId();
  const detailUpdatedAt = await getMirrorUpdatedAtMs(remoteTreeId);
  const now = Date.now();

  const detalleFormJson = JSON.stringify({ ...detalleForm, photoUris, principalPhotoIndex });
  const photoUrisJson = JSON.stringify(photoUris);

  const cacheValues = {
    tenantId: typeof tenantId === 'number' ? tenantId : null,
    detalleForm: detalleFormJson,
    photoUris: photoUrisJson,
    photosLoaded: true,
    detailComplete: true,
    detailUpdatedAt,
    fetchedAt: now,
  };

  await getDb()
    .insert(tb_arbol_detalle_local)
    .values({ id_a: cacheId, ...cacheValues })
    .onConflictDoUpdate({ target: tb_arbol_detalle_local.id_a, set: cacheValues });

  return { success: true };
};
