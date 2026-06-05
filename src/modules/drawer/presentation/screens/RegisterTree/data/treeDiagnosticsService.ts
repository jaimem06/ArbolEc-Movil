// DIAGNÓSTICO TEMPORAL (read-only) — "árboles que no aparecen al buscar en Mis Registros".
// Phase 1 del plan necesito-que-revises-por-lovely-falcon.md (lado móvil del caso
// recursive-adleman). Clasifica el fallo con datos REALES del SQLite del dispositivo:
//   ¿el árbol está en tb_arbol local? ¿lo devuelve getMyServerTrees (dueño/habilitado)?
//   ¿lo encontraría el buscador? + agregado local vs backend (/tree/my-count).
//
// TODO(diag): borrar este archivo y su entrada en MyRecordsScreen tras el diagnóstico.

import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { getDb } from '../../../../../database/config';
import { tb_arbol } from '../../../../../../db/schema/arbol';
import { StorageService } from '@utils/storage';
import { API_CONFIG } from '@config/apiConfig';
import { getCurrentUserId, getMyServerTrees, getTenantTreeCount } from './serverTreeService';
import { getSearchableCodes, recordMatchesCodeQuery } from '../../../utils/treeCodeSearch';

interface LocalArbolRow {
  id_a: string;
  codigo: string | null;
  googleCode: string | null;
  googleCodeSuffix: string | null;
  idUsuarioHabilito: string;
  tenantId: number | null;
  habilitado: boolean | null;
  deleted_at: string | null;
}

const LOCAL_ROW_COLUMNS = {
  id_a: tb_arbol.id_a,
  codigo: tb_arbol.codigo,
  googleCode: tb_arbol.googleCode,
  googleCodeSuffix: tb_arbol.googleCodeSuffix,
  idUsuarioHabilito: tb_arbol.idUsuarioHabilito,
  tenantId: tb_arbol.tenantId,
  habilitado: tb_arbol.habilitado,
  deleted_at: tb_arbol.deleted_at,
} as const;

export interface DiagnoseCodeReport {
  query: string;
  normalizedQuery: string;
  userId: string | null;
  selectedTenantId: number | null;
  // ¿Existe en tb_arbol local? (match exacto por las 3 formas)
  localExactMatches: LocalArbolRow[];
  // Filas con el mismo prefijo de área (otra precisión/sufijo) — clave para el caso "app vieja".
  localSimilarMatches: LocalArbolRow[];
  // ¿Lo devuelve getMyServerTrees (dueño/tenant/habilitado)?
  inMyServerTrees: boolean;
  // ¿El buscador lo encontraría tal cual?
  searchWouldMatch: boolean;
  // Códigos buscables generados para el record cargado (qué se compara vs lo tecleado).
  searchableCodesOfLoaded: string[] | null;
  // Por qué NO entraría a getMyServerTrees, si aplica.
  visibilityNotes: string[];
}

export interface DiagnoseAggregateReport {
  userId: string | null;
  selectedTenantId: number | null;
  localMyActiveCount: number;     // tb_arbol del usuario, habilitado, no borrado
  localTenantActiveCount: number; // == getTenantTreeCount (todo el tenant, habilitado)
  myServerTreesCount: number;     // lo que realmente carga Mis Registros para el usuario
  backendMyCount: number | null;  // /tree/my-count (autoritativo) — null si sin red/error
  backendError: string | null;
  gap: number | null;             // backendMyCount - localMyActiveCount (>0 = faltan local)
}

const normalize = (value: string): string => value.trim().toUpperCase();

const areaPrefix = (normalizedCode: string): string => {
  const beforePlus = normalizedCode.split('+')[0] ?? '';
  // Primeros 8 chars = "area code" del Plus Code; si no hay '+', usa lo que haya.
  return (beforePlus || normalizedCode).slice(0, 8);
};

/** Diagnóstico por código: existencia local, visibilidad y match de búsqueda. */
export const diagnoseCode = async (code: string): Promise<DiagnoseCodeReport> => {
  const normalizedQuery = code.trim().toLowerCase();
  const normalizedUpper = normalize(code);
  const [userId, selectedTenantId] = await Promise.all([
    getCurrentUserId(),
    StorageService.getSelectedTenantId(),
  ]);

  const db = getDb();

  // Match exacto por las 3 formas (SQLite usa `||`, no CONCAT). UPPER para case-insensitive.
  const localExactMatches = (await db
    .select(LOCAL_ROW_COLUMNS)
    .from(tb_arbol)
    .where(
      or(
        sql`UPPER(${tb_arbol.codigo}) = ${normalizedUpper}`,
        sql`UPPER(${tb_arbol.googleCode}) = ${normalizedUpper}`,
        sql`UPPER(COALESCE(${tb_arbol.googleCode}, '') || COALESCE(${tb_arbol.googleCodeSuffix}, '')) = ${normalizedUpper}`,
      ),
    )) as LocalArbolRow[];

  // Mismo prefijo de área: revela árboles guardados con otra precisión/sufijo (app vieja).
  const prefix = areaPrefix(normalizedUpper);
  const likePrefix = `${prefix}%`;
  const exactIds = new Set(localExactMatches.map(r => r.id_a));
  const localSimilarMatches = ((await db
    .select(LOCAL_ROW_COLUMNS)
    .from(tb_arbol)
    .where(
      or(
        sql`UPPER(${tb_arbol.codigo}) LIKE ${likePrefix}`,
        sql`UPPER(${tb_arbol.googleCode}) LIKE ${likePrefix}`,
      ),
    )
    .limit(15)) as LocalArbolRow[]).filter(r => !exactIds.has(r.id_a));

  // ¿Lo devuelve getMyServerTrees y lo matchea el buscador?
  let inMyServerTrees = false;
  let searchWouldMatch = false;
  let searchableCodesOfLoaded: string[] | null = null;
  const targetIds = new Set(localExactMatches.map(r => r.id_a));

  if (targetIds.size > 0) {
    const serverTrees = await getMyServerTrees(userId, selectedTenantId);
    const loaded = serverTrees.find(t => targetIds.has(t.id_a));
    if (loaded) {
      inMyServerTrees = true;
      searchableCodesOfLoaded = getSearchableCodes(loaded);
      searchWouldMatch = recordMatchesCodeQuery(loaded, normalizedQuery);
    }
  }

  // Notas de por qué (no) sería visible en Mis Registros.
  const visibilityNotes: string[] = [];
  for (const row of localExactMatches) {
    const reasons: string[] = [];
    if (userId && row.idUsuarioHabilito !== userId) {
      reasons.push(`idUsuarioHabilito (${row.idUsuarioHabilito}) ≠ userId actual (${userId})`);
    }
    if (selectedTenantId != null && row.tenantId !== selectedTenantId) {
      reasons.push(`tenantId (${row.tenantId}) ≠ tenant seleccionado (${selectedTenantId})`);
    }
    if (row.habilitado === false) reasons.push('habilitado = false');
    if (row.deleted_at) reasons.push(`deleted_at = ${row.deleted_at}`);
    visibilityNotes.push(
      reasons.length === 0
        ? `${row.id_a}: visible (pasa dueño/tenant/habilitado)`
        : `${row.id_a}: NO visible → ${reasons.join('; ')}`,
    );
  }

  return {
    query: code,
    normalizedQuery,
    userId,
    selectedTenantId,
    localExactMatches,
    localSimilarMatches,
    inMyServerTrees,
    searchWouldMatch,
    searchableCodesOfLoaded,
    visibilityNotes,
  };
};

const fetchBackendMyCount = async (): Promise<{ count: number | null; error: string | null }> => {
  try {
    const token = await StorageService.getToken();
    if (!token) return { count: null, error: 'Sin token (no autenticado).' };
    const res = await fetch(API_CONFIG.TREE.MY_COUNT, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return { count: null, error: `HTTP ${res.status}` };
    const json = await res.json();
    const count = Number(json?.count);
    return { count: Number.isFinite(count) ? count : null, error: null };
  } catch (error: any) {
    return { count: null, error: error?.message || 'Error de red' };
  }
};

/** Diagnóstico agregado: cuántos árboles míos hay local vs cuántos espera el backend. */
export const diagnoseAggregate = async (): Promise<DiagnoseAggregateReport> => {
  const [userId, selectedTenantId] = await Promise.all([
    getCurrentUserId(),
    StorageService.getSelectedTenantId(),
  ]);

  const db = getDb();
  let localMyActiveCount = 0;
  if (userId && selectedTenantId != null) {
    const rows = await db
      .select({ value: sql<number>`COUNT(*)` })
      .from(tb_arbol)
      .where(
        and(
          eq(tb_arbol.idUsuarioHabilito, userId),
          eq(tb_arbol.tenantId, selectedTenantId),
          eq(tb_arbol.habilitado, true),
          isNull(tb_arbol.deleted_at),
        ),
      );
    localMyActiveCount = Number(rows[0]?.value ?? 0);
  }

  const [localTenantActiveCount, serverTrees, backend] = await Promise.all([
    getTenantTreeCount(selectedTenantId),
    getMyServerTrees(userId, selectedTenantId),
    fetchBackendMyCount(),
  ]);

  return {
    userId,
    selectedTenantId,
    localMyActiveCount,
    localTenantActiveCount,
    myServerTreesCount: serverTrees.length,
    backendMyCount: backend.count,
    backendError: backend.error,
    gap: backend.count == null ? null : backend.count - localMyActiveCount,
  };
};

/** Serializa ambos reportes a texto legible (para mostrar y compartir). */
export const formatDiagnosticReport = (
  codeReport: DiagnoseCodeReport | null,
  aggregate: DiagnoseAggregateReport,
): string => {
  const lines: string[] = [];
  lines.push('=== DIAGNÓSTICO MIS REGISTROS (árboles omitidos al buscar) ===');
  lines.push(`Fecha: ${new Date().toISOString()}`);
  lines.push('');
  lines.push('--- AGREGADO (usuario/tenant) ---');
  lines.push(`userId: ${aggregate.userId}`);
  lines.push(`tenantId seleccionado: ${aggregate.selectedTenantId}`);
  lines.push(`Mis árboles activos LOCAL (tb_arbol): ${aggregate.localMyActiveCount}`);
  lines.push(`Cargados por getMyServerTrees: ${aggregate.myServerTreesCount}`);
  lines.push(`Total tenant activo LOCAL: ${aggregate.localTenantActiveCount}`);
  lines.push(
    `Mis árboles en BACKEND (/tree/my-count): ${aggregate.backendMyCount ?? `— (${aggregate.backendError})`}`,
  );
  if (aggregate.gap != null) {
    lines.push(
      `BRECHA backend - local: ${aggregate.gap} ${aggregate.gap > 0 ? '→ faltan árboles en local (sync)' : '→ todos en local (buscador/filtro)'}`,
    );
  }

  if (codeReport) {
    lines.push('');
    lines.push('--- CÓDIGO CONSULTADO ---');
    lines.push(`Buscado: "${codeReport.query}"  (normalizado: "${codeReport.normalizedQuery}")`);
    lines.push(`Coincidencias exactas en LOCAL: ${codeReport.localExactMatches.length}`);
    codeReport.localExactMatches.forEach(r => {
      lines.push(
        `  • ${r.id_a} | codigo=${r.codigo} googleCode=${r.googleCode} suffix=${r.googleCodeSuffix} ` +
          `| dueño=${r.idUsuarioHabilito} tenant=${r.tenantId} habilitado=${r.habilitado} deleted=${r.deleted_at}`,
      );
    });
    lines.push(`¿Lo carga getMyServerTrees?: ${codeReport.inMyServerTrees ? 'SÍ' : 'NO'}`);
    lines.push(`¿El buscador lo encontraría?: ${codeReport.searchWouldMatch ? 'SÍ' : 'NO'}`);
    if (codeReport.searchableCodesOfLoaded) {
      lines.push(`Códigos buscables del record: [${codeReport.searchableCodesOfLoaded.join(', ')}]`);
    }
    if (codeReport.visibilityNotes.length) {
      lines.push('Visibilidad:');
      codeReport.visibilityNotes.forEach(n => lines.push(`  - ${n}`));
    }
    lines.push(`Similares (mismo prefijo de área): ${codeReport.localSimilarMatches.length}`);
    codeReport.localSimilarMatches.forEach(r => {
      lines.push(
        `  ~ ${r.id_a} | codigo=${r.codigo} googleCode=${r.googleCode} suffix=${r.googleCodeSuffix} ` +
          `| dueño=${r.idUsuarioHabilito} habilitado=${r.habilitado}`,
      );
    });
  }

  return lines.join('\n');
};
