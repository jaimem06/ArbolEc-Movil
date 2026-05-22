import { eq, ne, like, isNull, or, and, sql } from 'drizzle-orm';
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

const VALID_SUFFIX_REGEX = /^[A-Z]$/;
const SUFFIX_ORDER: (string | null)[] = [null, ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

const normalizeSuffix = (s: string | null | undefined): string | null =>
  (s === null || s === undefined || s === '') ? null : s;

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
  excludeDraftId?: number,
): Promise<ResolvedTreeCode | null> => {
  const googleCode = generatePlusCodeFromStrings(lat, lng);
  if (!googleCode) return null;

  const db = getDb();

  // ── árboles sincronizados ──
  // Primaria: árboles con googleCode normalizado
  const syncedByCode = await db
    .select({ suf: tb_arbol.googleCodeSuffix })
    .from(tb_arbol)
    .where(eq(tb_arbol.googleCode, googleCode));

  // Fallback legacy: árboles sin googleCode cuyo codigo empieza con el baseCode
  const legacyRows = await db
    .select({
      suf: sql<string | null>`
        CASE
          WHEN LENGTH(${tb_arbol.codigo}) = ${googleCode.length} THEN NULL
          ELSE SUBSTR(${tb_arbol.codigo}, ${googleCode.length + 1})
        END`,
    })
    .from(tb_arbol)
    .where(and(
      isNull(tb_arbol.googleCode),
      like(tb_arbol.codigo, `${googleCode}%`),
    ));

  const legacyValid = sanitizeSuffixes(legacyRows);

  const syncedRows = [
    ...syncedByCode.map(r => ({ suf: normalizeSuffix(r.suf) })),
    ...legacyValid.map(suf => ({ suf })),
  ];

  // ── borradores pendientes ──
  // NULL en syncStatus no es igual a 'synced' en SQL, usar or(isNull, ne)
  const syncStatusFilter = or(
    isNull(tb_arbol_local.syncStatus),
    ne(tb_arbol_local.syncStatus, 'synced'),
  );

  const draftByCodeConditions: ReturnType<typeof eq>[] = [
    eq(tb_arbol_local.googleCode, googleCode),
    syncStatusFilter as any,
  ];
  if (excludeDraftId !== undefined) {
    draftByCodeConditions.push(ne(tb_arbol_local.idInterno, excludeDraftId) as any);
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
  ];
  if (excludeDraftId !== undefined) {
    draftLegacyConditions.push(ne(tb_arbol_local.idInterno, excludeDraftId));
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
  const suffix = SUFFIX_ORDER.find(s => !usedSet.has(s));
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
