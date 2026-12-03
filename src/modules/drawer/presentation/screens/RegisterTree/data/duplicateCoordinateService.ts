/**
 * Guard offline-first contra dos árboles VIVOS en el mismo punto geográfico exacto.
 *
 * Un punto físico admite un solo árbol vivo. Distintas coordenadas (aunque caigan en el mismo
 * cuadrante Plus Code) sí son árboles nuevos y reciben sufijo A, B, C…; eso NO se bloquea aquí.
 * Solo se bloquea la coincidencia exacta de coordenada cuando el árbol existente está vivo. Si el
 * árbol previo en ese punto está muerto, no se considera ocupado (se permite registrar).
 *
 * Busca en dos fuentes para cubrir el caso recién registrado aún no sincronizado al espejo:
 *  - tb_arbol (espejo del servidor): coordenadas en tb_caracteristica (meta 3=lat, 2=lng).
 *  - tb_arbol_local (borradores/sincronizados locales): coordenadas en el JSON de tb_caracteristica_local.
 *
 * El backend es la autoridad final; este pre-check evita el viaje de red y funciona offline.
 */

import { getDb } from '@modules/database/config';
import { tb_arbol } from '@db/schema/arbol';
import { tb_caracteristica } from '@db/schema/caracteristica';
import { tb_arbol_local, tb_caracteristica_local } from '@db/schema/local_drafts';
import { and, eq, sql } from 'drizzle-orm';
import { StorageService } from '@utils/storage';

const LAT_META = 3;
const LNG_META = 2;
/**
 * Tolerancia de "mismo punto": ~1e-6° ≈ 0.11 m. Más fino que la deriva GPS típica, así que solo
 * matchea coordenadas efectivamente idénticas (re-pin del mismo punto), nunca árboles vecinos.
 */
const SAME_POINT_EPSILON = 1e-6;

export type ExistingLiveTree = {
  /** id_a del árbol existente (remoto si lo hay; si no, el id_a local). */
  id: string;
  /** Código a mostrar al usuario (final con sufijo cuando existe). */
  code: string | null;
  source: 'server' | 'local';
};

const toCoord = (value: unknown): number | null => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const samePoint = (lat: number, lng: number, targetLat: number, targetLng: number): boolean =>
  Math.abs(lat - targetLat) <= SAME_POINT_EPSILON && Math.abs(lng - targetLng) <= SAME_POINT_EPSILON;

/**
 * Coordenada del árbol como subconsulta escalar sobre el índice (idArbol, meta, habilitado).
 * CAST a INTEGER en los flags: columnas boolean creadas por runtime migration pueden tener
 * afinidad TEXT y romper la igualdad directa contra 1 (ver CLAUDE.md).
 */
const coordinateSql = (metaId: number) =>
  sql<number | null>`(SELECT CAST(c.valor AS REAL) FROM tb_caracteristica c
    WHERE c.idArbol = ${tb_arbol.id_a} AND c.idMetaCaracteristica = ${metaId}
      AND CAST(COALESCE(c.habilitado, 0) AS INTEGER) = 1 LIMIT 1)`;

/** Árboles vivos del espejo del servidor con su coordenada habilitada. */
const findServerLiveMatch = async (
  tenantId: number,
  targetLat: number,
  targetLng: number,
  excludeIds: Set<string>,
): Promise<ExistingLiveTree | null> => {
  // La coordenada se filtra en SQL (BETWEEN ± tolerancia sobre la subconsulta). Antes la consulta
  // traía TODOS los árboles vivos del tenant con JOIN + GROUP BY y comparaba en JavaScript: con
  // miles de árboles, cada toque en "Registrar" tardaba segundos en el guard.
  const rows = await getDb()
    .select({
      id_a: tb_arbol.id_a,
      codigo: tb_arbol.codigo,
      lat: coordinateSql(LAT_META),
      lng: coordinateSql(LNG_META),
    })
    .from(tb_arbol)
    .where(
      and(
        eq(tb_arbol.tenantId, tenantId),
        sql`CAST(COALESCE(${tb_arbol.habilitado}, 0) AS INTEGER) = 1`,
        sql`CAST(COALESCE(${tb_arbol.vivo}, 0) AS INTEGER) = 1`,
        sql`${tb_arbol.deleted_at} IS NULL`,
        sql`${coordinateSql(LAT_META)} BETWEEN ${targetLat - SAME_POINT_EPSILON} AND ${targetLat + SAME_POINT_EPSILON}`,
        sql`${coordinateSql(LNG_META)} BETWEEN ${targetLng - SAME_POINT_EPSILON} AND ${targetLng + SAME_POINT_EPSILON}`,
      ),
    )
    .limit(20);

  for (const row of rows) {
    if (excludeIds.has(row.id_a)) continue;
    if (row.lat == null || row.lng == null) continue;
    if (samePoint(row.lat, row.lng, targetLat, targetLng)) {
      return { id: row.id_a, code: row.codigo ?? null, source: 'server' };
    }
  }
  return null;
};

/** Árboles vivos locales (borradores/sincronizados) con su coordenada en el JSON de características. */
const findLocalLiveMatch = async (
  tenantId: number,
  targetLat: number,
  targetLng: number,
  excludeIds: Set<string>,
): Promise<ExistingLiveTree | null> => {
  const rows = await getDb()
    .select({
      id_a: tb_arbol_local.id_a,
      remoteTreeId: tb_arbol_local.remoteTreeId,
      codigoFinal: tb_arbol_local.codigoFinal,
      codigo: tb_arbol_local.codigo,
      contenido: tb_caracteristica_local.contenido,
    })
    .from(tb_arbol_local)
    .leftJoin(
      tb_caracteristica_local,
      and(
        eq(tb_arbol_local.id_a, tb_caracteristica_local.idArbol),
        sql`CAST(COALESCE(${tb_caracteristica_local.habilitado}, 0) AS INTEGER) = 1`,
      ),
    )
    .where(
      and(
        eq(tb_arbol_local.tenantId, tenantId),
        sql`CAST(COALESCE(${tb_arbol_local.habilitado}, 0) AS INTEGER) = 1`,
        sql`CAST(COALESCE(${tb_arbol_local.vivo}, 0) AS INTEGER) = 1`,
      ),
    );

  for (const row of rows) {
    if (excludeIds.has(row.id_a)) continue;
    if (row.remoteTreeId && excludeIds.has(row.remoteTreeId)) continue;
    if (!row.contenido) continue;
    let features: { lat?: unknown; lng?: unknown };
    try {
      features = JSON.parse(row.contenido);
    } catch {
      continue;
    }
    const lat = toCoord(features.lat);
    const lng = toCoord(features.lng);
    if (lat == null || lng == null) continue;
    if (samePoint(lat, lng, targetLat, targetLng)) {
      return {
        id: row.remoteTreeId || row.id_a,
        code: row.codigoFinal ?? row.codigo ?? null,
        source: 'local',
      };
    }
  }
  return null;
};

/**
 * Devuelve el árbol VIVO que ya ocupa la coordenada exacta (espejo o local), o null si el punto
 * está libre. `excludeTreeIds` evita auto-bloquear el árbol que se está editando/reenviando.
 */
export const findLiveTreeAtCoordinate = async (
  lat: number | string | null | undefined,
  lng: number | string | null | undefined,
  options?: { excludeTreeIds?: (string | null | undefined)[] },
): Promise<ExistingLiveTree | null> => {
  const targetLat = toCoord(lat);
  const targetLng = toCoord(lng);
  if (targetLat == null || targetLng == null) return null;

  const tenantId = await StorageService.getSelectedTenantId();
  if (typeof tenantId !== 'number' || !Number.isFinite(tenantId) || tenantId <= 0) return null;

  const excludeIds = new Set(
    (options?.excludeTreeIds ?? []).filter((id): id is string => Boolean(id && id.trim())),
  );

  const serverMatch = await findServerLiveMatch(tenantId, targetLat, targetLng, excludeIds);
  if (serverMatch) return serverMatch;
  return findLocalLiveMatch(tenantId, targetLat, targetLng, excludeIds);
};
