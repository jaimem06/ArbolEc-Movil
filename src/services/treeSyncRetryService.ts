import { eq } from 'drizzle-orm';
import { getDb } from '@modules/database/config';
import { tb_arbol_local } from '@db/schema/local_drafts';
import { classifySyncError, type SyncErrorKind } from '@utils/classifySyncError';

/**
 * Política de reintentos del push de árboles. Encapsula la metadata de resiliencia
 * (`retryCount`, `lastSyncError`, `nextRetryAt`) para que `SyncManager` solo orqueste y las
 * pantallas solo lean una salud derivada. Objetivo: no reintentar indefinidamente un árbol que el
 * backend rechaza y dar salida al usuario (reintento manual → exportar JSON → descartar).
 */

/** Reintentos automáticos antes de escalar a "necesita atención". */
export const MAX_AUTO_RETRIES = 5;

const BACKOFF_BASE_MS = 60_000; // 1 min
const BACKOFF_MAX_MS = 16 * 60_000; // 16 min (1→2→4→8→16)

/**
 * Centinela de `nextRetryAt` (~año 2286) que excluye un árbol del auto-retry "para siempre" hasta
 * que el usuario fuerce un reintento manual (que lo limpia). Se usa para terminales y para
 * reintentos agotados. El filtro de pendientes lo descarta con `nextRetryAt <= now`.
 */
export const RETRY_SENTINEL_NEXT_AT = 9_999_999_999_999;

export interface StoredSyncError {
  status: number | null;
  code: string | null;
  kind: SyncErrorKind;
  message: string;
  at: number;
}

const where = (idInterno: number) => eq(tb_arbol_local.idInterno, idInterno);

const clearRetryState = async (idInterno: number): Promise<void> => {
  await getDb().update(tb_arbol_local)
    .set({ retryCount: 0, lastSyncError: null, nextRetryAt: null })
    .where(where(idInterno));
};

/** Sync exitoso: limpia toda la metadata de reintentos. */
export const recordSyncSuccess = async (idInterno: number): Promise<void> => {
  try {
    await clearRetryState(idInterno);
  } catch (err) {
    console.warn('[treeSyncRetryService] recordSyncSuccess failed', { idInterno, err });
  }
};

/**
 * Registra un intento fallido y decide el siguiente paso según la clasificación del error:
 * - `terminal_tenant`: no penaliza (se resuelve activando el tenant correcto); backoff suave.
 * - terminal duro (`terminal_conflict`/`terminal_deleted`/`terminal_permission`): "necesita atención"
 *   inmediato (centinela). Un rechazo por permiso (`updateNotAllowed`, `registerNotAllowed`) no se
 *   resuelve cambiando de tenant ni reenviando: solo un administrador puede ampliar la asignación.
 * - `transient`: incrementa el contador con backoff exponencial; al agotar el tope, "necesita atención".
 */
export const recordSyncFailure = async (idInterno: number, error: unknown): Promise<void> => {
  const classified = classifySyncError(error);
  const now = Date.now();
  const payload: StoredSyncError = {
    status: classified.status,
    code: classified.code,
    kind: classified.kind,
    message: classified.message,
    at: now,
  };
  const lastSyncError = JSON.stringify(payload);

  try {
    if (classified.kind === 'terminal_tenant') {
      // No es error de datos: no toca retryCount; backoff suave para no martillar al backend.
      await getDb().update(tb_arbol_local)
        .set({ lastSyncError, nextRetryAt: now + BACKOFF_BASE_MS })
        .where(where(idInterno));
      return;
    }

    if (!classified.autoRetry) {
      // Terminal duro: el reenvío fallaría igual. Marca el tope para que la salud derivada lo muestre
      // como "necesita atención" y excluye el auto-retry con el centinela.
      await getDb().update(tb_arbol_local)
        .set({ retryCount: MAX_AUTO_RETRIES, lastSyncError, nextRetryAt: RETRY_SENTINEL_NEXT_AT })
        .where(where(idInterno));
      return;
    }

    // Transitorio: contar y reprogramar con backoff exponencial.
    const [row] = await getDb()
      .select({ retryCount: tb_arbol_local.retryCount })
      .from(tb_arbol_local)
      .where(where(idInterno));
    const nextCount = Math.max(0, Number(row?.retryCount ?? 0)) + 1;
    const exhausted = nextCount >= MAX_AUTO_RETRIES;
    const delay = Math.min(BACKOFF_BASE_MS * 2 ** (nextCount - 1), BACKOFF_MAX_MS);

    await getDb().update(tb_arbol_local)
      .set({
        retryCount: nextCount,
        lastSyncError,
        nextRetryAt: exhausted ? RETRY_SENTINEL_NEXT_AT : now + delay,
      })
      .where(where(idInterno));
  } catch (err) {
    console.warn('[treeSyncRetryService] recordSyncFailure failed', { idInterno, err });
  }
};

/**
 * Reintento manual: "empezar de nuevo". Limpia el contador y el error para que el árbol vuelva a ser
 * elegible y la salud derivada muestre "reintentando" durante el intento. Si vuelve a fallar,
 * `recordSyncFailure` lo re-clasifica.
 */
export const resetForManualRetry = async (idInterno: number): Promise<void> => {
  try {
    await clearRetryState(idInterno);
  } catch (err) {
    console.warn('[treeSyncRetryService] resetForManualRetry failed', { idInterno, err });
  }
};

/** Pura: ¿el backoff ya venció? (el filtro real de pendientes lo aplica en SQL). */
export const isEligibleForAutoRetry = (
  row: { nextRetryAt?: number | null },
  now: number = Date.now(),
): boolean => Math.max(0, Number(row.nextRetryAt ?? 0)) <= now;

// ── Salud de sync derivada (para la UI) ───────────────────────────────────────────────────────

export type SyncHealth = 'pending' | 'retrying' | 'needs_attention' | 'tenant_blocked';

export interface DerivedSyncHealth {
  health: SyncHealth;
  retryCount: number;
  maxRetries: number;
  /** Motivo legible del último error, null si nunca falló. */
  message: string | null;
  kind: SyncErrorKind | null;
}

export const parseStoredSyncError = (raw?: string | null): StoredSyncError | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredSyncError;
    return parsed && typeof parsed === 'object' && parsed.kind ? parsed : null;
  } catch {
    return null;
  }
};

/**
 * Deriva la etiqueta de salud de envío desde la metadata persistida. No introduce un nuevo
 * `syncStatus` (preserva la máquina de 5 estados); es una capa de presentación.
 */
export const deriveSyncHealth = (input: {
  retryCount?: number | null;
  lastSyncError?: string | null;
}): DerivedSyncHealth => {
  const retryCount = Math.max(0, Number(input.retryCount ?? 0));
  const parsed = parseStoredSyncError(input.lastSyncError);
  const kind = parsed?.kind ?? null;
  const message = parsed?.message ?? null;
  const base = { retryCount, maxRetries: MAX_AUTO_RETRIES, message, kind };

  if (kind === 'terminal_tenant') return { ...base, health: 'tenant_blocked' };
  if (kind === 'terminal_conflict' || kind === 'terminal_deleted' || kind === 'terminal_permission') {
    return { ...base, health: 'needs_attention' };
  }
  if (retryCount >= MAX_AUTO_RETRIES) return { ...base, health: 'needs_attention' };
  if (retryCount >= 1) return { ...base, health: 'retrying' };
  return { ...base, health: 'pending', message: null };
};
