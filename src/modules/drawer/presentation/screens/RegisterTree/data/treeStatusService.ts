import { eq, or } from 'drizzle-orm';
import { getDb } from '../../../../../database/config';
import { tb_arbol } from '../../../../../../db/schema/arbol';
import {
  tb_arbol_local,
  tb_caracteristica_local,
  tb_inconveniente_local,
  tb_sitio_local,
  tb_tree_status_change_local,
} from '../../../../../../db/schema/local_drafts';
import { StorageService } from '@utils/storage';
import { hasInternetConnection } from '@utils/networkService';
import { API_CONFIG } from '@config/apiConfig';
import { getAuthHeaders } from '@utils/apiUtils';
import { getApiErrorCode, getApiUserMessage, isAccountDisabledResponse, isPermissionErrorCode } from '@utils/apiErrorCodes';
import { handleAccountDisabledResponse } from '@services/sessionGuard';
import { SyncEventBus } from '../../../../../../sync/SyncEventBus';

export interface TreeStatusChangeResult {
  success: boolean;
  status?: number;
  message?: string;
  /** Código estable del backend (`body.error`), p. ej. 'updateNotAllowed'. */
  code?: string | null;
  /** Rechazo definitivo por permiso o cuenta deshabilitada: reintentar fallaría igual. */
  rejected?: boolean;
}

/** Respuesta no-2xx de /tree/delete | /tree/enable: conserva código y userMessage; cierra sesión ante 401 accountDisabled. */
const rejectedResult = async (response: Response): Promise<TreeStatusChangeResult> => {
  const data = await response.json().catch(() => ({}));
  handleAccountDisabledResponse(response.status, data);
  const code = getApiErrorCode(data);
  return {
    success: false,
    status: response.status,
    code,
    message: getApiUserMessage(data) || data?.message,
    rejected: isPermissionErrorCode(code) || isAccountDisabledResponse(response.status, data),
  };
};

export const apiDisableTree = async (
  treeId: string,
  reason?: string | null,
): Promise<TreeStatusChangeResult> => {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(API_CONFIG.TREE.DISABLE(treeId), {
      method: 'PUT',
      headers,
      body: JSON.stringify({ reason: reason ?? null }),
    });
    if (!response.ok) {
      return rejectedResult(response);
    }
    return { success: true, status: response.status };
  } catch {
    return { success: false, message: 'Error de conexión' };
  }
};

export const apiEnableTree = async (treeId: string): Promise<TreeStatusChangeResult> => {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(API_CONFIG.TREE.ENABLE(treeId), {
      method: 'PUT',
      headers,
    });
    if (!response.ok) {
      return rejectedResult(response);
    }
    return { success: true, status: response.status };
  } catch {
    return { success: false, message: 'Error de conexión' };
  }
};

/**
 * treeStatusService — deshabilitar (eliminado lógico) / rehabilitar árboles del servidor, offline-first.
 *
 * Flujo: la UI encola la acción en tb_tree_status_change_local. Si el backend confirma, recién
 * ahí se actualiza el espejo (tb_arbol) para mover la card entre Sincronizados/Deshabilitados.
 * Mientras esté en cola, la UI la muestra en Pendientes. PK por treeId → una acción pendiente por
 * árbol (last-wins): rehabilitar pisa un deshabilitar pendiente y viceversa.
 */

export type TreeStatusAction = 'disable' | 'enable';

// El backend (validateDeleteTree) exige un motivo NO vacío para el eliminado lógico.
export const DEFAULT_DISABLE_REASON = 'Deshabilitado desde la app móvil';

export interface TreeStatusChangeOutcome {
  ok: boolean;
  /** true si quedó pendiente de enviar (sin conexión o fallo de red/servidor). */
  queued: boolean;
  /** true si había conexión pero el servidor rechazó la operación (se reintentará al sincronizar). */
  online?: boolean;
  /** mensaje del servidor cuando falló online. */
  message?: string;
  /**
   * true si el servidor lo rechazó por permiso (403 updateNotAllowed / eventTreeAccessDenied): el
   * cambio NO queda en cola (reenviarlo fallaría igual) y el espejo local no se toca.
   */
  rejected?: boolean;
}

let isProcessingQueue = false;

/** Marca el espejo local como deshabilitado (sin encolar): para reflejar un estado ya vigente en el servidor. */
export const markServerTreeDisabledLocally = async (
  treeId: string,
  reason?: string | null,
): Promise<void> => {
  try {
    await getDb()
      .update(tb_arbol)
      .set({ habilitado: false, deleted_at: new Date().toISOString(), reason_deleted: reason ?? null })
      .where(eq(tb_arbol.id_a, treeId));
  } catch (e) {
    console.warn('[treeStatusService] markServerTreeDisabledLocally error:', e);
  }
};

/** Marca el espejo local como habilitado (sin encolar): para reflejar un estado ya vigente en el servidor. */
export const markServerTreeEnabledLocally = async (treeId: string): Promise<void> => {
  try {
    await getDb()
      .update(tb_arbol)
      .set({ habilitado: true, deleted_at: null, reason_deleted: null })
      .where(eq(tb_arbol.id_a, treeId));
  } catch (e) {
    console.warn('[treeStatusService] markServerTreeEnabledLocally error:', e);
  }
};

const upsertQueueEntry = async (
  treeId: string,
  tenantId: number | null,
  action: TreeStatusAction,
  reason: string | null,
): Promise<void> => {
  const values = { treeId, tenantId, action, reason, createdAt: Date.now() };
  await getDb()
    .insert(tb_tree_status_change_local)
    .values(values)
    .onConflictDoUpdate({ target: tb_tree_status_change_local.treeId, set: values });
};

const clearQueueEntry = async (treeId: string): Promise<void> => {
  await getDb().delete(tb_tree_status_change_local).where(eq(tb_tree_status_change_local.treeId, treeId));
};

const deleteLocalRowsForRemoteTree = async (treeId: string): Promise<void> => {
  const rows = await getDb()
    .select({
      idInterno: tb_arbol_local.idInterno,
      id_a: tb_arbol_local.id_a,
    })
    .from(tb_arbol_local)
    .where(or(
      eq(tb_arbol_local.remoteTreeId, treeId),
      eq(tb_arbol_local.id_a, treeId),
    ));

  if (!rows.length) return;

  await getDb().transaction(async tx => {
    for (const row of rows) {
      await tx.delete(tb_caracteristica_local).where(eq(tb_caracteristica_local.idArbol, row.id_a));
      await tx.delete(tb_inconveniente_local).where(eq(tb_inconveniente_local.idArbol, row.id_a));
      // tb_arbol_local.idSitio → tb_sitio_local.id_s: borrar el árbol (hijo) ANTES que su sitio
      // (padre); el orden inverso deja al árbol apuntando a un sitio inexistente → FOREIGN KEY failed.
      await tx.delete(tb_arbol_local).where(eq(tb_arbol_local.idInterno, row.idInterno));
      await tx.delete(tb_sitio_local).where(eq(tb_sitio_local.idArbol, row.id_a));
    }
  });
};

export const getQueuedTreeStatusChanges = async (
  tenantId?: number | null,
): Promise<Array<{
  treeId: string;
  tenantId: number | null;
  action: TreeStatusAction;
  reason: string | null;
  createdAt: number | null;
}>> => {
  const base = getDb().select().from(tb_tree_status_change_local);
  const rows = typeof tenantId === 'number'
    ? await base.where(eq(tb_tree_status_change_local.tenantId, tenantId))
    : await base;

  return rows.map(row => ({
    treeId: row.treeId,
    tenantId: row.tenantId,
    action: row.action as TreeStatusAction,
    reason: row.reason,
    createdAt: row.createdAt,
  }));
};

/** ¿El árbol ya existe en el espejo (tb_arbol)? Decide si el estado se refleja en el espejo o en la fila local. */
const mirrorTreeExists = async (treeId: string): Promise<boolean> => {
  const rows = await getDb()
    .select({ id_a: tb_arbol.id_a })
    .from(tb_arbol)
    .where(eq(tb_arbol.id_a, treeId))
    .limit(1);
  return rows.length > 0;
};

/**
 * Marca habilitado/deshabilitado la fila local (tb_arbol_local) de un árbol sincronizado que aún
 * no está en el espejo (recién registrado, pull de catálogo pendiente). CAST por la afinidad
 * TEXT/INTEGER de columnas creadas en runtime; Drizzle escribe el booleano como 0/1.
 */
const setLocalTreeEnabled = async (treeId: string, enabled: boolean): Promise<void> => {
  await getDb()
    .update(tb_arbol_local)
    .set({ habilitado: enabled })
    .where(or(
      eq(tb_arbol_local.remoteTreeId, treeId),
      eq(tb_arbol_local.id_a, treeId),
    ));
};

/**
 * Refleja un deshabilitado YA confirmado por el servidor. Si el árbol está en el espejo, lo marca
 * deshabilitado ahí y borra la copia local (no debe reaparecer en Sincronizados). Si todavía no
 * está en el espejo, marca la fila local como deshabilitada para que aparezca en "Deshabilitados"
 * sin perder el único registro local (offline-first: este camino también corre desde el sync).
 */
const applyConfirmedDisable = async (treeId: string, reason: string | null): Promise<void> => {
  if (await mirrorTreeExists(treeId)) {
    await markServerTreeDisabledLocally(treeId, reason);
    await deleteLocalRowsForRemoteTree(treeId);
  } else {
    await setLocalTreeEnabled(treeId, false);
  }
  await clearQueueEntry(treeId);
};

/** Refleja un rehabilitado YA confirmado por el servidor (espejo o fila local, según cuál exista). */
const applyConfirmedEnable = async (treeId: string): Promise<void> => {
  if (await mirrorTreeExists(treeId)) {
    await markServerTreeEnabledLocally(treeId);
  } else {
    await setLocalTreeEnabled(treeId, true);
  }
  await clearQueueEntry(treeId);
};

/**
 * Deshabilita un árbol del servidor: encola; si hay red, procesa ya. El espejo local solo se marca
 * como deshabilitado cuando el servidor confirma. Devuelve { queued } si quedó pendiente.
 */
export const disableServerTree = async (
  treeId: string,
  reason?: string | null,
): Promise<TreeStatusChangeOutcome> => {
  const tenantId = await StorageService.getSelectedTenantId();
  const finalReason = reason && reason.trim() ? reason.trim() : DEFAULT_DISABLE_REASON;
  await upsertQueueEntry(treeId, tenantId, 'disable', finalReason);

  if (await hasInternetConnection()) {
    const result = await apiDisableTree(treeId, finalReason);
    // 404: el árbol ya no existe en el servidor → el estado local ya es correcto, no reintentar.
    if (result.success || result.status === 404) {
      await applyConfirmedDisable(treeId, finalReason);
      return { ok: true, queued: false };
    }
    if (result.rejected) {
      await clearQueueEntry(treeId);
      return { ok: false, queued: false, online: true, rejected: true, message: result.message };
    }
    return { ok: true, queued: true, online: true, message: result.message };
  }
  return { ok: true, queued: true, online: false };
};

/**
 * Rehabilita un árbol del servidor: encola; si hay red, procesa ya. El espejo local solo se marca
 * como habilitado cuando el servidor confirma. Devuelve { queued } si quedó pendiente.
 */
export const enableServerTree = async (
  treeId: string,
): Promise<TreeStatusChangeOutcome> => {
  const tenantId = await StorageService.getSelectedTenantId();
  await upsertQueueEntry(treeId, tenantId, 'enable', null);

  if (await hasInternetConnection()) {
    const result = await apiEnableTree(treeId);
    if (result.success) {
      await applyConfirmedEnable(treeId);
      return { ok: true, queued: false };
    }
    if (result.rejected) {
      await clearQueueEntry(treeId);
      return { ok: false, queued: false, online: true, rejected: true, message: result.message };
    }
    return { ok: true, queued: true, online: true, message: result.message };
  }
  return { ok: true, queued: true, online: false };
};

/**
 * Procesa la cola pendiente de cambios de estado para el tenant activo. Push-then-pull: invocar
 * ANTES del pull de árboles en el ciclo de sync. Reentrante-seguro vía mutex simple.
 */
export const processTreeStatusChangeQueue = async (): Promise<number> => {
  if (isProcessingQueue) return 0;
  if (!(await hasInternetConnection())) return 0;

  isProcessingQueue = true;
  let processed = 0;
  try {
    const tenantId = await StorageService.getSelectedTenantId();
    const base = getDb().select().from(tb_tree_status_change_local);
    const rows = typeof tenantId === 'number'
      ? await base.where(eq(tb_tree_status_change_local.tenantId, tenantId))
      : await base;

    for (const row of rows) {
      const result = row.action === 'enable'
        ? await apiEnableTree(row.treeId)
        : await apiDisableTree(row.treeId, row.reason || DEFAULT_DISABLE_REASON);
      // En disable, 404 también cumple el propósito local; en enable solo confirmación 2xx restaura.
      const confirmed = result.success || (row.action === 'disable' && result.status === 404);
      if (confirmed) {
        if (row.action === 'disable') {
          await applyConfirmedDisable(row.treeId, row.reason || DEFAULT_DISABLE_REASON);
        } else {
          await applyConfirmedEnable(row.treeId);
        }
        processed += 1;
      } else if (result.rejected) {
        // Rechazo por permiso (403 updateNotAllowed) o cuenta deshabilitada: reintentar fallaría igual
        // y la entrada bloquearía la cola para siempre. Se descarta sin tocar el espejo.
        console.warn(`[treeStatusService] Cambio de estado rechazado por el servidor (${result.code}); se descarta:`, row.treeId);
        await clearQueueEntry(row.treeId);
      }
      // Otros errores (red/500) → se deja para reintentar en el próximo ciclo.
    }
  } catch (e) {
    console.warn('[treeStatusService] processTreeStatusChangeQueue error:', e);
  } finally {
    isProcessingQueue = false;
  }
  if (processed > 0) {
    SyncEventBus.emit('sync:item-done', { resource: 'tree-status-change', count: processed });
  }
  return processed;
};
