import { eq, ne, like, isNull, isNotNull, or, and, sql } from 'drizzle-orm';
import { getDb } from '@modules/database/config';
import { tb_arbol } from '@db/schema/arbol';
import { tb_arbol_local } from '@db/schema/local_drafts';
import { generatePlusCodeFromStrings } from '@utils/plusCode';

export interface ResolvedTreeCode {
  googleCode: string;
  googleCodeSuffix: string | null;
  codigoFinal: string;
  /** Vista completa (synced + pending) — usada por el móvil para calcular firstFreeSuffix offline. */
  allLocalOccupiedSuffixes: (string | null)[];
  /** SOLO borradores locales no sincronizados — lo único que el backend no conoce. */
  pendingLocalOccupiedSuffixes: (string | null)[];
}

export interface ResolveLocalTreeCodeOptions {
  tenantId?: number | null;
  excludeDraftId?: number;
  preferredGoogleCode?: string | null;
  preferredSuffix?: string | null;
}

const VALID_SUFFIX_REGEX = /^[A-Z]$/;
export const SUFFIX_ORDER: (string | null)[] = [null, ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

const normalizeSuffix = (s: string | null | undefined): string | null =>
  (s === null || s === undefined || s === '') ? null : String(s).trim().toUpperCase();

const normalizeGoogleCode = (code: string | null | undefined): string | null => {
  if (!code) return null;
  const normalized = String(code).trim().toUpperCase();
  return normalized ? normalized : null;
};

const isValidTenantId = (tenantId: number | null | undefined): tenantId is number =>
  typeof tenantId === 'number' && Number.isFinite(tenantId) && tenantId > 0;

const sanitizeSuffixes = (rows: { suf: string | null }[]): (string | null)[] =>
  rows
    .map(r => normalizeSuffix(r.suf))
    .filter((s): s is string | null => s === null || VALID_SUFFIX_REGEX.test(s));

/**
 * Resuelve el primer sufijo libre para un Plus Code dado consultando tb_arbol (synced)
 * y tb_arbol_local (pending), excluyendo opcionalmente el borrador que se está editando.
 */
export const resolveLocalTreeCode = async (
  lat: string | number | null | undefined,
  lng: string | number | null | undefined,
  options: ResolveLocalTreeCodeOptions = {},
): Promise<ResolvedTreeCode | null> => {
  const googleCode = normalizeGoogleCode(options.preferredGoogleCode) || generatePlusCodeFromStrings(lat, lng);
  if (!googleCode) return null;

  const db = getDb();
  const tenantId = isValidTenantId(options.tenantId) ? options.tenantId : null;
  const preferredSuffix = normalizeSuffix(options.preferredSuffix);

  if (tenantId === null) {
    console.warn('[treeCodeResolver] Resolviendo sin tenant scope — riesgo de colisión de sufijo. tenantId recibido:', options.tenantId);
    const suffix = preferredSuffix !== null && VALID_SUFFIX_REGEX.test(preferredSuffix)
      ? preferredSuffix
      : null;

    return {
      googleCode,
      googleCodeSuffix: suffix,
      codigoFinal: `${googleCode}${suffix ?? ''}`,
      allLocalOccupiedSuffixes: [],
      pendingLocalOccupiedSuffixes: [],
    };
  }

  // ── árboles sincronizados ──
  // Primaria: árboles con googleCode normalizado
  const syncedByCodeConditions: any[] = [
    eq(tb_arbol.googleCode, googleCode),
    eq(tb_arbol.habilitado, true),
    isNull(tb_arbol.deleted_at),
  ];
  syncedByCodeConditions.push(eq(tb_arbol.tenantId, tenantId));

  const syncedByCode = await db
    .select({ suf: tb_arbol.googleCodeSuffix })
    .from(tb_arbol)
    .where(and(...syncedByCodeConditions));

  // Fallback legacy: árboles sin googleCode cuyo codigo empieza con el baseCode
  const legacyConditions: any[] = [
    isNull(tb_arbol.googleCode),
    like(tb_arbol.codigo, `${googleCode}%`),
    eq(tb_arbol.habilitado, true),
    isNull(tb_arbol.deleted_at),
  ];
  legacyConditions.push(eq(tb_arbol.tenantId, tenantId));

  const legacyRows = await db
    .select({
      suf: sql<string | null>`
        CASE
          WHEN LENGTH(${tb_arbol.codigo}) = ${googleCode.length} THEN NULL
          ELSE SUBSTR(${tb_arbol.codigo}, ${googleCode.length + 1})
        END`,
    })
    .from(tb_arbol)
    .where(and(...legacyConditions));

  const legacyValid = sanitizeSuffixes(legacyRows);

  // Árboles locales ya confirmados en backend pero no descargados aún por SyncCoordinator:
  // - syncStatus='synced': registrados online, esperando pull
  // - syncStatus='pending_photos' con remoteTreeId: árbol ya en backend, solo fotos pendientes
  const confirmedLocalConditions: any[] = [
    eq(tb_arbol_local.googleCode, googleCode),
    eq(tb_arbol_local.habilitado, true),
    or(
      eq(tb_arbol_local.syncStatus, 'synced'),
      and(
        eq(tb_arbol_local.syncStatus, 'pending_photos'),
        isNotNull(tb_arbol_local.remoteTreeId),
      ),
    ),
  ];
  if (tenantId !== null) {
    confirmedLocalConditions.push(eq(tb_arbol_local.tenantId, tenantId));
  }

  const confirmedLocalByCode = await db
    .select({ suf: tb_arbol_local.googleCodeSuffix })
    .from(tb_arbol_local)
    .where(and(...confirmedLocalConditions));

  const syncedRows = [
    ...syncedByCode.map(r => ({ suf: normalizeSuffix(r.suf) })),
    ...legacyValid.map(suf => ({ suf })),
    ...confirmedLocalByCode.map(r => ({ suf: normalizeSuffix(r.suf) })),
  ];

  // ── borradores pendientes ──
  // Filtro explícito: solo null/pending_full/pending_draft cuentan como borradores.
  // pending_photos ya tiene remoteTreeId → va en confirmedLocalByCode, no aquí.
  const syncStatusFilter = or(
    isNull(tb_arbol_local.syncStatus),
    eq(tb_arbol_local.syncStatus, 'pending_full'),
    eq(tb_arbol_local.syncStatus, 'pending_draft'),
  );

  const draftByCodeConditions: any[] = [
    eq(tb_arbol_local.googleCode, googleCode),
    syncStatusFilter as any,
    eq(tb_arbol_local.habilitado, true),
  ];
  draftByCodeConditions.push(eq(tb_arbol_local.tenantId, tenantId));
  if (options.excludeDraftId !== undefined) {
    draftByCodeConditions.push(ne(tb_arbol_local.idInterno, options.excludeDraftId) as any);
  }

  const draftByCode = await db
    .select({ suf: tb_arbol_local.googleCodeSuffix })
    .from(tb_arbol_local)
    .where(and(...draftByCodeConditions));

  // Fallback legacy de borradores: sin googleCode, buscar en codigoFinal / codigo / codigoTemporal
  const draftLegacyConditions: any[] = [
    isNull(tb_arbol_local.googleCode),
    or(
      like(tb_arbol_local.codigoFinal, `${googleCode}%`),
      like(tb_arbol_local.codigo, `${googleCode}%`),
      like(tb_arbol_local.codigoTemporal, `${googleCode}%`),
    ),
    syncStatusFilter,
    eq(tb_arbol_local.habilitado, true),
  ];
  draftLegacyConditions.push(eq(tb_arbol_local.tenantId, tenantId));
  if (options.excludeDraftId !== undefined) {
    draftLegacyConditions.push(ne(tb_arbol_local.idInterno, options.excludeDraftId));
  }

  const draftLegacyRows = await db
    .select({
      suf: sql<string | null>`
        CASE
          WHEN ${tb_arbol_local.codigoFinal} LIKE ${googleCode + '%'}
            THEN CASE WHEN LENGTH(${tb_arbol_local.codigoFinal}) = ${googleCode.length} THEN NULL
                      ELSE SUBSTR(${tb_arbol_local.codigoFinal}, ${googleCode.length + 1}) END
          WHEN ${tb_arbol_local.codigo} LIKE ${googleCode + '%'}
            THEN CASE WHEN LENGTH(${tb_arbol_local.codigo}) = ${googleCode.length} THEN NULL
                      ELSE SUBSTR(${tb_arbol_local.codigo}, ${googleCode.length + 1}) END
          WHEN ${tb_arbol_local.codigoTemporal} LIKE ${googleCode + '%'}
            THEN CASE WHEN LENGTH(${tb_arbol_local.codigoTemporal}) = ${googleCode.length} THEN NULL
                      ELSE SUBSTR(${tb_arbol_local.codigoTemporal}, ${googleCode.length + 1}) END
          ELSE NULL
        END`,
    })
    .from(tb_arbol_local)
    .where(and(...draftLegacyConditions));

  const draftLegacyValid = sanitizeSuffixes(draftLegacyRows);

  const draftRows = [
    ...draftByCode.map(r => ({ suf: normalizeSuffix(r.suf) })),
    ...draftLegacyValid.map(suf => ({ suf })),
  ];

  const allLocalOccupiedSuffixes: (string | null)[] = Array.from(
    new Set(sanitizeSuffixes([...syncedRows, ...draftRows])),
  );

  // Solo borradores pendientes — NO synced: tb_arbol local puede estar stale
  const pendingLocalOccupiedSuffixes: (string | null)[] = Array.from(
    new Set(sanitizeSuffixes(draftRows)),
  );

  const usedSet = new Set<string | null>(allLocalOccupiedSuffixes);
  const suffix = preferredSuffix !== null && VALID_SUFFIX_REGEX.test(preferredSuffix) && !usedSet.has(preferredSuffix)
    ? preferredSuffix
    : SUFFIX_ORDER.find(s => !usedSet.has(s));
  if (suffix === undefined) {
    throw new Error('Cuadrante lleno (más de 26 árboles en ~3.5m²)');
  }

  return {
    googleCode,
    googleCodeSuffix: suffix ?? null,
    codigoFinal: `${googleCode}${suffix ?? ''}`,
    allLocalOccupiedSuffixes,
    pendingLocalOccupiedSuffixes,
  };
};
