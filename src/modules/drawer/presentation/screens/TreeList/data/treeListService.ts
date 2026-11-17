import { getDb } from '../../../../../database/config';
import {
  tb_arbol, tb_especie, tb_familia, tb_sitio,
  tb_sitio_seccion, tb_sitio_tenant, tb_caracteristica, tb_meta_caracteristica,
  tb_parroquia, tb_inconveniente, tb_tipo_categoria, tb_categoria,
} from '../../../../../../db/schema';
import {
  tb_arbol_local, tb_sitio_local,
  tb_caracteristica_local, tb_inconveniente_local, tb_arbol_detalle_local,
} from '../../../../../../db/schema/local_drafts';
import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/sqlite-core';
import { StorageService } from '@utils/storage';
import { getInventoryTenantIds } from '@sync/inventoryScope';
import type { TreeRecordDetailFields } from '../../RegisterTree/utils/mapFormToRecordFields';
import {
  mapLocalJsonToRecordFields,
  mapMirrorCharacteristics,
  mapMirrorInconveniences,
  type MirrorCharacteristicRow,
  type MirrorInconvenienceRow,
} from '../../RegisterTree/utils/mirrorRecordFields';

export type TreeSource = 'synced' | 'local';
export type TreeRegistrationStatus = 'verificado' | 'no_verificado' | 'en_revision';
export type TreeSort = 'recent' | 'oldest' | 'code' | 'species' | 'dap' | 'height';

export interface TreeDataItem {
  /** id_a: UUID del árbol (servidor) o del registro local. */
  id: string;
  /** idInterno de tb_arbol_local: lo que abre el editor para un registro local. */
  localId: number | null;
  source: TreeSource;
  isLocal: boolean;
  /** Tenant dueño del árbol. La lista incluye los tenants del cantón; solo se edita el del tenant activo. */
  tenantId: number | null;
  code: string | null;
  specieName: string;
  familyName: string;
  commonName: string;
  siteName: string;
  siteSection: string;
  siteParish: string;
  dap: number | null;
  cap: number | null;
  ht: number | null;
  hc: number | null;
  copaNS: number | null;
  copaEW: number | null;
  madurez: string;
  fusteRectitud: string;
  espaciamiento: string;
  bifurcaciones: number | null;
  inclArbol: number | null;
  compInclArbol: number | null;
  /** Nivel de riesgo general; si el registro no lo tiene, el mayor de los riesgos parciales. */
  riskLevel: string;
  priority: string;
  diseaseCount: number;
  pestCount: number;
  physicalCount: number;
  registrationStatus: TreeRegistrationStatus;
  alive: boolean;
  /** syncStatus de tb_arbol_local (solo registros locales). */
  syncStatus: string | null;
  biomass: number | null;
  lat: number | null;
  lng: number | null;
  /** Primera foto (principal): miniatura de la tarjeta. */
  photoUri: string | null;
  /** Todas las fotos conocidas (ficha descargada o espejo): galería al expandir la tarjeta. */
  photoUris: string[];
  /** Ficha del árbol que el teléfono ya tiene (mediciones, sanidad, riesgos, acciones). */
  detail: TreeRecordDetailFields;
  commit: string;
  dateLog: string;
  registeredByUserId: string;
}

export interface TreeListCounts {
  total: number;
  synced: number;
  local: number;
}

export interface PaginatedTreeResponse {
  resultALL: TreeDataItem[];
  total: number;
  counts: TreeListCounts;
  page: number;
  limit: number;
}

export interface TreeFilters {
  /** Texto libre: código, especie, nombre común, familia o sitio. */
  search?: string;
  source?: TreeSource;
  registrationStatus?: TreeRegistrationStatus;
  alive?: boolean;
  familia?: string;
  sitio?: string;
  section?: string;
  parroquia?: string;
  madurez?: string;
  riesgo?: string;
  /**
   * Problemas físicos (descripciones de la categoría 6, p. ej. "Anillamiento"). Misma semántica que la
   * búsqueda avanzada de la web: varios valores se combinan con O (el árbol tiene alguno de ellos).
   */
  problemasFisicos?: string[];
  /**
   * Riesgos potenciales (categoría 7), cada uno con su nivel opcional. Como las filas de la web, se
   * combinan con Y: el árbol debe cumplir todos. Sin nivel, basta con que el riesgo esté evaluado.
   */
  riesgos?: RiskFilter[];
}

export interface RiskFilter {
  /** Descripción del tipo de riesgo (p. ej. "Caida"). */
  tipo: string;
  /** Nivel (`enum` del catálogo: Bajo/Medio/Alto/Crítico); se compara sin mayúsculas ni tildes. */
  nivel?: string;
}

/** Ids de tb_meta_caracteristica. */
const META = {
  LNG: 2,
  LAT: 3,
  CAP: 4,
  DAP: 5,
  HT: 6,
  HC: 7,
  COPA_NS: 8,
  COPA_EW: 9,
  MADUREZ: 10,
  FUSTE: 14,
  ESPACIAMIENTO: 15,
  BIFURCACIONES: 16,
  INCL_ARBOL: 17,
  COMP_INCL_ARBOL: 18,
} as const;

/** Ids de tb_categoria usados para la sanidad y el riesgo. */
const CATEGORY = { DISEASE: 2, PEST: 4, PHYSICAL: 6, RISK: 7 } as const;

/** La key del "nivel de riesgo general" cambió entre despliegues (ver registerService). */
const GENERAL_RISK_KEYS = ['nivelRiesgoGeneral', 'generalRiskLevel', 'nivel_riesgo_general', 'disabled_generalRiskLevel'];
const PARTIAL_RISK_KEYS = ['rsgoCaida', 'rsgoAfeccionConstr', 'rsgoInterfCirculacion', 'rsgoRedesElectricas', 'rsgoInfraestructura'];
const RISK_RANK: Record<string, number> = { bajo: 1, medio: 2, alto: 3, extremo: 4 };

const GENERAL_RISK_KEYS_SQL = sql.join(GENERAL_RISK_KEYS.map((key) => sql`${key}`), sql`, `);

/** Tipos de texto libre ("Otros…"): no son opciones de filtro. */
const FREE_TEXT_CATEGORY_KEYS = ['probFisicosOtros', 'riesgoOtros'];
const FREE_TEXT_CATEGORY_KEYS_SQL = sql.join(FREE_TEXT_CATEGORY_KEYS.map((key) => sql`${key}`), sql`, `);

// ---- utilidades ---------------------------------------------------------------------------

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, (c) => `\\${c}`);
const likeParam = (value: string): string => `%${escapeLike(value.trim())}%`;
const likeSql = (column: SQL | unknown, value: string): SQL =>
  sql`${column} LIKE ${likeParam(value)} ESCAPE '\\'`;

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(String(value).replace(',', '.'));
  return Number.isFinite(num) ? num : null;
};

const toText = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim());

const safeJson = <T>(value: unknown): T | null => {
  if (typeof value !== 'string' || !value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
};

/** Cuenta valores de un campo multiselección local ("A, B, C"); "Ninguno/a" no cuenta. */
const countCsv = (value: unknown): number =>
  toText(value)
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && !/^ningun/i.test(part)).length;

const maxRisk = (levels: string[]): string => {
  let best = '';
  for (const level of levels) {
    const rank = RISK_RANK[level.trim().toLowerCase()] ?? 0;
    if (rank > (RISK_RANK[best.toLowerCase()] ?? 0)) best = level.trim();
  }
  return best;
};

const normalizeStatus = (value: unknown, verifiedFlag?: unknown): TreeRegistrationStatus => {
  const text = toText(value);
  if (text === 'verificado' || text === 'en_revision' || text === 'no_verificado') return text;
  return Number(verifiedFlag) === 1 || verifiedFlag === true ? 'verificado' : 'no_verificado';
};

/** Fecha a ISO; acepta epoch en segundos o milisegundos, Date o texto "YYYY-MM-DD HH:MM:SS". */
export const formatDateLog = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '';
  let date: Date;
  if (value instanceof Date) date = value;
  else if (typeof value === 'number') date = new Date(value < 1e11 ? value * 1000 : value);
  else {
    const text = String(value);
    date = /^\d+$/.test(text)
      ? new Date(Number(text) < 1e11 ? Number(text) * 1000 : Number(text))
      : new Date(text.includes('T') ? text : text.replace(' ', 'T'));
  }
  if (isNaN(date.getTime()) || date.getFullYear() < 1971 || date.getFullYear() > 2100) return '';
  return date.toISOString();
};

// ---- condiciones por origen ---------------------------------------------------------------

/**
 * Condiciones de tb_arbol (sincronizados). Las de texto se aplican sobre los joins del branch.
 * CAST por afinidad TEXT/INTEGER de columnas creadas en runtime.
 */
/**
 * El nombre del tipo de riesgo puede escribirse distinto en el catálogo y en el formulario
 * ("Caida"/"Caída", "Inteferencia"/"Interferencia"): se compara sin tildes, mayúsculas ni espacios
 * dobles, como hace la web con su normalización de etiquetas.
 */
const foldText = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Versión SQL de `foldText` para columnas (SQLite no normaliza Unicode): cubre las vocales con tilde. */
const foldSql = (column: SQL | unknown): SQL => {
  let expr = sql`LOWER(TRIM(${column as SQL}))`;
  for (const [accented, plain] of [['á', 'a'], ['é', 'e'], ['í', 'i'], ['ó', 'o'], ['ú', 'u'], ['ñ', 'n']]) {
    expr = sql`REPLACE(${expr}, ${accented}, ${plain})`;
  }
  return expr;
};

/**
 * Ids de tb_tipo_categoria de una categoría cuya descripción es alguna de `labels` y, si se pide, cuyo
 * `enum` coincide con `level`. Subconsulta sin correlación: SQLite la resuelve una sola vez sobre el
 * catálogo (≈100 filas), así la normalización de texto no se evalúa por cada árbol.
 */
const categoryTypeIdsSql = (categoryId: number, labels: string[], level?: string): SQL => {
  const folded = sql.join(labels.map((label) => sql`${foldText(label)}`), sql`, `);
  return sql`(SELECT c.id_ctgT FROM tb_tipo_categoria c
       WHERE c.idCategoria = ${categoryId} AND COALESCE(c.habilitado, 1) = 1
         AND ${foldSql(sql`c.descripcion`)} IN (${folded})${level ? sql` AND ${foldSql(sql`c.enum`)} = ${foldText(level)}` : sql``})`;
};

/** El árbol del espejo tiene un inconveniente activo de alguno de esos tipos (usa idx_inconveniente_idArbol). */
const hasInconvenienceOfTypesSql = (typeIdsSql: SQL): SQL =>
  sql`EXISTS (SELECT 1 FROM tb_inconveniente ti WHERE ti.idArbol = ${tb_arbol.id_a}
    AND COALESCE(ti.habilitado, 1) = 1 AND ti.idTipoCategoria IN ${typeIdsSql})`;

/** `IN (...)` sobre los tenants del alcance (tenant activo + tenants del cantón). */
const tenantIdsSql = (tenantIds: number[]): SQL => sql.join(tenantIds.map((id) => sql`${id}`), sql`, `);

const buildSyncedConditions = (tenantIds: number[], filters: TreeFilters): SQL[] => {
  const conditions: SQL[] = [
    sql`CAST(COALESCE(${tb_arbol.habilitado}, 1) AS INTEGER) = 1`,
    sql`CAST(${tb_arbol.tenantId} AS INTEGER) IN (${tenantIdsSql(tenantIds)})`,
  ];
  const {
    search, registrationStatus, alive, familia, sitio, section, parroquia, madurez, riesgo,
    problemasFisicos, riesgos,
  } = filters;

  if (search?.trim()) {
    const pattern = likeParam(search);
    conditions.push(sql`(
      ${tb_arbol.codigo} LIKE ${pattern} ESCAPE '\\'
      OR ${tb_especie.nombre_cientifico} LIKE ${pattern} ESCAPE '\\'
      OR ${tb_familia.nombre} LIKE ${pattern} ESCAPE '\\'
      OR ${tb_sitio.nombre} LIKE ${pattern} ESCAPE '\\'
      OR EXISTS (SELECT 1 FROM tb_pseudonimo p WHERE p.idEspecie = ${tb_arbol.idEspecie}
                 AND COALESCE(p.habilitado, 1) = 1 AND p.nombre_comun LIKE ${pattern} ESCAPE '\\')
    )`);
  }
  if (registrationStatus) {
    conditions.push(registrationStatus === 'verificado'
      ? sql`(${tb_arbol.estadoRegistro} = 'verificado' OR (${tb_arbol.estadoRegistro} IS NULL AND CAST(COALESCE(${tb_arbol.arbolVerificado}, 0) AS INTEGER) = 1))`
      : registrationStatus === 'no_verificado'
        ? sql`(${tb_arbol.estadoRegistro} = 'no_verificado' OR (${tb_arbol.estadoRegistro} IS NULL AND CAST(COALESCE(${tb_arbol.arbolVerificado}, 0) AS INTEGER) = 0))`
        : sql`${tb_arbol.estadoRegistro} = 'en_revision'`);
  }
  if (alive !== undefined) {
    conditions.push(sql`CAST(COALESCE(${tb_arbol.vivo}, 1) AS INTEGER) = ${alive ? 1 : 0}`);
  }
  if (familia) conditions.push(likeSql(tb_familia.nombre, familia));
  if (sitio) conditions.push(likeSql(tb_sitio.nombre, sitio));
  if (section) conditions.push(likeSql(tb_sitio_seccion.nombre, section));
  if (parroquia) conditions.push(likeSql(tb_parroquia.nombre, parroquia));
  if (madurez) {
    conditions.push(sql`EXISTS (SELECT 1 FROM tb_caracteristica tc WHERE tc.idArbol = ${tb_arbol.id_a}
      AND tc.idMetaCaracteristica = ${META.MADUREZ} AND tc.valor = ${madurez} AND COALESCE(tc.habilitado, 1) = 1)`);
  }
  if (riesgo) {
    // El valor de un campo de catálogo vive en tb_tipo_categoria.enum; inforExtra solo como respaldo.
    conditions.push(sql`EXISTS (SELECT 1 FROM tb_inconveniente ti
      JOIN tb_tipo_categoria ttc ON ti.idTipoCategoria = ttc.id_ctgT
      WHERE ti.idArbol = ${tb_arbol.id_a} AND COALESCE(ti.habilitado, 1) = 1
        AND ttc.key IN (${GENERAL_RISK_KEYS_SQL})
        AND (ttc.enum = ${riesgo} OR ti.inforExtra = ${riesgo}))`);
  }
  // Igual que la búsqueda avanzada de la web (geojson-filters-advanced): dentro de una fila los valores
  // se combinan con O y las filas con Y. Problemas físicos = una fila con varios valores; cada riesgo
  // (con su nivel en `enum`) = una fila. Se compara por descripción, que es lo que ve el usuario.
  if (problemasFisicos?.length) {
    conditions.push(hasInconvenienceOfTypesSql(categoryTypeIdsSql(CATEGORY.PHYSICAL, problemasFisicos)));
  }
  for (const riesgoPotencial of riesgos ?? []) {
    if (!riesgoPotencial?.tipo) continue;
    conditions.push(hasInconvenienceOfTypesSql(categoryTypeIdsSql(CATEGORY.RISK, [riesgoPotencial.tipo], riesgoPotencial.nivel)));
  }
  return conditions;
};

/**
 * Clave JSON de tb_inconveniente_local para un tipo de riesgo del catálogo: `mapFormToInconveniences`
 * guarda cada riesgo bajo su `key` de tb_tipo_categoria (rsgoCaida…) y el nivel general bajo
 * `nivelRiesgoGeneral`, sea cual sea la variante de clave que use el servidor.
 */
const localRiskJsonPathSql = (riesgoTipo: string): SQL =>
  sql`(SELECT CASE WHEN c.key IN (${GENERAL_RISK_KEYS_SQL}) THEN '$.nivelRiesgoGeneral' ELSE '$.' || c.key END
       FROM tb_tipo_categoria c
       WHERE c.idCategoria = ${CATEGORY.RISK} AND ${foldSql(sql`c.descripcion`)} = ${foldText(riesgoTipo)}
         AND COALESCE(c.habilitado, 1) = 1 LIMIT 1)`;

/**
 * Condiciones de tb_arbol_local. Se excluyen las filas cuyo remoto ya está en el espejo: o las
 * representa tb_arbol (mismo tenant) o son una adopción cruzada (otro tenant).
 */
const buildLocalConditions = (tenantId: number, filters: TreeFilters): SQL[] => {
  const conditions: SQL[] = [
    sql`CAST(COALESCE(${tb_arbol_local.habilitado}, 1) AS INTEGER) = 1`,
    eq(tb_arbol_local.tenantId, tenantId),
    sql`NOT EXISTS (SELECT 1 FROM tb_arbol a WHERE a.id_a = ${tb_arbol_local.remoteTreeId})`,
  ];
  const {
    search, registrationStatus, alive, familia, sitio, section, parroquia, madurez, riesgo,
    problemasFisicos, riesgos,
  } = filters;
  const localJson = (table: 'tb_caracteristica_local' | 'tb_inconveniente_local', path: string | SQL) =>
    sql`(SELECT json_extract(j.contenido, ${path}) FROM ${sql.raw(table)} j
         WHERE j.idArbol = ${tb_arbol_local.id_a} AND COALESCE(j.habilitado, 1) = 1 LIMIT 1)`;

  if (search?.trim()) {
    const pattern = likeParam(search);
    conditions.push(sql`(
      ${tb_arbol_local.codigo} LIKE ${pattern} ESCAPE '\\'
      OR COALESCE(${tb_especie.nombre_cientifico}, ${tb_arbol_local.especie_nombre}) LIKE ${pattern} ESCAPE '\\'
      OR COALESCE(${tb_familia.nombre}, ${tb_arbol_local.familia_nombre}) LIKE ${pattern} ESCAPE '\\'
      OR ${tb_arbol_local.nombre_comun} LIKE ${pattern} ESCAPE '\\'
      OR ${tb_sitio_local.nombre} LIKE ${pattern} ESCAPE '\\'
    )`);
  }
  if (registrationStatus) {
    conditions.push(registrationStatus === 'verificado'
      ? sql`(${tb_arbol_local.estadoRegistro} = 'verificado' OR (${tb_arbol_local.estadoRegistro} IS NULL AND CAST(COALESCE(${tb_arbol_local.arbolVerificado}, 0) AS INTEGER) = 1))`
      : registrationStatus === 'no_verificado'
        ? sql`(COALESCE(${tb_arbol_local.estadoRegistro}, 'no_verificado') = 'no_verificado' AND CAST(COALESCE(${tb_arbol_local.arbolVerificado}, 0) AS INTEGER) = 0)`
        : sql`${tb_arbol_local.estadoRegistro} = 'en_revision'`);
  }
  if (alive !== undefined) {
    conditions.push(sql`CAST(COALESCE(${tb_arbol_local.vivo}, 1) AS INTEGER) = ${alive ? 1 : 0}`);
  }
  if (familia) conditions.push(likeSql(sql`COALESCE(${tb_familia.nombre}, ${tb_arbol_local.familia_nombre})`, familia));
  if (sitio) conditions.push(likeSql(tb_sitio_local.nombre, sitio));
  // Un registro local no tiene sección ni parroquia propias: con esos filtros no aplica.
  if (section || parroquia) conditions.push(sql`0 = 1`);
  if (madurez) conditions.push(sql`${localJson('tb_caracteristica_local', '$.madurez')} = ${madurez}`);
  if (riesgo) conditions.push(sql`${localJson('tb_inconveniente_local', '$.nivelRiesgoGeneral')} = ${riesgo}`);
  if (problemasFisicos?.length) {
    // El borrador guarda los problemas físicos como CSV de descripciones ("Anillamiento, Descortezamiento").
    // Se normaliza a ",a,b," sin espacios tras la coma para buscar valores exactos (sin tildes ni
    // mayúsculas); varios problemas se combinan con O, como en la web.
    const csv = sql`',' || REPLACE(${foldSql(localJson('tb_inconveniente_local', '$.problemasFisicos'))}, ', ', ',') || ','`;
    conditions.push(sql`(${sql.join(problemasFisicos.map((p) => sql`${csv} LIKE ${`%,${foldText(p)},%`}`), sql` OR `)})`);
  }
  for (const riesgoPotencial of riesgos ?? []) {
    if (!riesgoPotencial?.tipo) continue;
    const value = localJson('tb_inconveniente_local', localRiskJsonPathSql(riesgoPotencial.tipo));
    conditions.push(riesgoPotencial.nivel
      ? sql`${foldSql(value)} = ${foldText(riesgoPotencial.nivel)}`
      : sql`COALESCE(${value}, '') <> ''`);
  }
  return conditions;
};

// ---- consultas base -----------------------------------------------------------------------

// COALESCE a -1: en un UNION, ORDER BY solo admite nombres de columna (no `x IS NULL`), así que los
// árboles sin medir se mandan al final del orden descendente desde la propia columna.
const syncedMetricSql = (metaId: number) =>
  sql<number>`COALESCE((SELECT CAST(REPLACE(tc.valor, ',', '.') AS REAL) FROM tb_caracteristica tc
    WHERE tc.idArbol = ${tb_arbol.id_a} AND tc.idMetaCaracteristica = ${metaId}
      AND COALESCE(tc.habilitado, 1) = 1 LIMIT 1), -1)`;

const localMetricSql = (path: string) =>
  sql<number>`COALESCE((SELECT CAST(REPLACE(CAST(json_extract(c.contenido, ${path}) AS TEXT), ',', '.') AS REAL)
    FROM tb_caracteristica_local c
    WHERE c.idArbol = ${tb_arbol_local.id_a} AND COALESCE(c.habilitado, 1) = 1
      AND json_extract(c.contenido, ${path}) IS NOT NULL AND json_extract(c.contenido, ${path}) <> '' LIMIT 1), -1)`;

/** Selección mínima por fila: solo lo necesario para ordenar y paginar. */
const buildSyncedPageQuery = (tenantIds: number[], filters: TreeFilters, sort: TreeSort) =>
  getDb()
    .select({
      src: sql<TreeSource>`'synced'`.as('src'),
      id: sql<string>`${tb_arbol.id_a}`.as('id'),
      sortDate: sql<number>`CAST(${tb_arbol.fechaRegistro} AS INTEGER)`.as('sortDate'),
      sortCode: sql<string>`COALESCE(${tb_arbol.codigo}, '')`.as('sortCode'),
      sortSpecies: sql<string>`COALESCE(${tb_especie.nombre_cientifico}, '')`.as('sortSpecies'),
      // Las métricas solo se calculan si se ordena por ellas (subconsulta por fila).
      sortDap: (sort === 'dap' ? syncedMetricSql(META.DAP) : sql<number>`-1`).as('sortDap'),
      sortHt: (sort === 'height' ? syncedMetricSql(META.HT) : sql<number>`-1`).as('sortHt'),
    })
    .from(tb_arbol)
    .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
    .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
    .leftJoin(tb_sitio_seccion, eq(tb_arbol.idSitioSeccion, tb_sitio_seccion.id_ss))
    .leftJoin(tb_sitio_tenant, eq(tb_sitio_seccion.idSitioTenant, tb_sitio_tenant.id_st))
    .leftJoin(tb_sitio, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
    .leftJoin(tb_parroquia, eq(tb_arbol.idParroquia, tb_parroquia.id_pa))
    .where(and(...buildSyncedConditions(tenantIds, filters)));

const buildLocalPageQuery = (tenantId: number, filters: TreeFilters, sort: TreeSort) =>
  getDb()
    .select({
      src: sql<TreeSource>`'local'`.as('src'),
      id: sql<string>`${tb_arbol_local.id_a}`.as('id'),
      sortDate: sql<number>`CAST(strftime('%s', ${tb_arbol_local.fechaRegistro}) AS INTEGER)`.as('sortDate'),
      sortCode: sql<string>`COALESCE(${tb_arbol_local.codigo}, '')`.as('sortCode'),
      sortSpecies: sql<string>`COALESCE(${tb_especie.nombre_cientifico}, ${tb_arbol_local.especie_nombre}, '')`.as('sortSpecies'),
      sortDap: (sort === 'dap' ? localMetricSql('$.dap') : sql<number>`-1`).as('sortDap'),
      sortHt: (sort === 'height' ? localMetricSql('$.ht') : sql<number>`-1`).as('sortHt'),
    })
    .from(tb_arbol_local)
    .leftJoin(tb_especie, eq(tb_arbol_local.idEspecie, tb_especie.id_e))
    .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
    .leftJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
    .where(and(...buildLocalConditions(tenantId, filters)));

const ORDER_BY: Record<TreeSort, SQL> = {
  recent: sql`sortDate DESC, sortCode ASC`,
  oldest: sql`sortDate ASC, sortCode ASC`,
  code: sql`sortCode COLLATE NOCASE ASC`,
  species: sql`sortSpecies COLLATE NOCASE ASC, sortCode ASC`,
  // Sin medida = -1 (ver syncedMetricSql): quedan al final.
  dap: sql`sortDap DESC, sortCode ASC`,
  height: sql`sortHt DESC, sortCode ASC`,
};

const countQuery = async (source: TreeSource, tenantId: number, tenantIds: number[], filters: TreeFilters): Promise<number> => {
  const query = source === 'synced'
    ? getDb()
      .select({ count: sql<number>`COUNT(*)` })
      .from(tb_arbol)
      .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio_seccion, eq(tb_arbol.idSitioSeccion, tb_sitio_seccion.id_ss))
      .leftJoin(tb_sitio_tenant, eq(tb_sitio_seccion.idSitioTenant, tb_sitio_tenant.id_st))
      .leftJoin(tb_sitio, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
      .leftJoin(tb_parroquia, eq(tb_arbol.idParroquia, tb_parroquia.id_pa))
      .where(and(...buildSyncedConditions(tenantIds, filters)))
    : getDb()
      .select({ count: sql<number>`COUNT(*)` })
      .from(tb_arbol_local)
      .leftJoin(tb_especie, eq(tb_arbol_local.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
      .where(and(...buildLocalConditions(tenantId, filters)));
  const [row] = await query;
  return Number(row?.count) || 0;
};

// ---- hidratación de la página -------------------------------------------------------------

const PHOTO_URI_RE = /^(https?|file|content):\/\//;

/** Lista de fotos del primer candidato que tenga alguna (JSON de URIs o una URI directa). */
const allPhotos = (...candidates: unknown[]): string[] => {
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'string') continue;
    const parsed = safeJson<unknown>(candidate);
    const uris = (Array.isArray(parsed) ? parsed : [candidate])
      .filter((u): u is string => typeof u === 'string' && PHOTO_URI_RE.test(u));
    if (uris.length) return [...new Set(uris)];
  }
  return [];
};

const firstPhoto = (...candidates: unknown[]): string | null => {
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (typeof candidate === 'string') {
      const parsed = safeJson<unknown>(candidate);
      if (Array.isArray(parsed)) {
        const uri = parsed.find((u) => typeof u === 'string' && u);
        if (uri) return uri as string;
        continue;
      }
      if (/^(https?|file|content):\/\//.test(candidate)) return candidate;
    }
  }
  return null;
};

const hydrateSynced = async (ids: string[]): Promise<Map<string, TreeDataItem>> => {
  const result = new Map<string, TreeDataItem>();
  if (ids.length === 0) return result;

  const [rows, characteristics, inconveniences, details] = await Promise.all([
    getDb()
      .select({
        id: tb_arbol.id_a,
        code: tb_arbol.codigo,
        specieName: tb_especie.nombre_cientifico,
        familyName: tb_familia.nombre,
        commonName: sql<string | null>`(SELECT p.nombre_comun FROM tb_pseudonimo p
          WHERE p.idEspecie = ${tb_arbol.idEspecie} AND COALESCE(p.habilitado, 1) = 1 ORDER BY p.id_ps LIMIT 1)`,
        siteName: tb_sitio.nombre,
        siteSection: tb_sitio_seccion.nombre,
        siteParish: tb_parroquia.nombre,
        estadoRegistro: tb_arbol.estadoRegistro,
        arbolVerificado: sql<number | null>`CAST(${tb_arbol.arbolVerificado} AS INTEGER)`,
        vivo: sql<number | null>`CAST(COALESCE(${tb_arbol.vivo}, 1) AS INTEGER)`,
        biomasa: tb_arbol.biomasaCalculada,
        biomasaValida: sql<number | null>`CAST(${tb_arbol.biomasaValida} AS INTEGER)`,
        prioridad: tb_arbol.prioridadAtencion,
        comentario: tb_arbol.comentario,
        foto: tb_arbol.foto,
        registeredBy: tb_arbol.idUsuarioHabilito,
        tenantId: sql<number | null>`CAST(${tb_arbol.tenantId} AS INTEGER)`,
        fecha: sql<number | null>`CAST(${tb_arbol.fechaRegistro} AS INTEGER)`,
      })
      .from(tb_arbol)
      .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio_seccion, eq(tb_arbol.idSitioSeccion, tb_sitio_seccion.id_ss))
      .leftJoin(tb_sitio_tenant, eq(tb_sitio_seccion.idSitioTenant, tb_sitio_tenant.id_st))
      .leftJoin(tb_sitio, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
      .leftJoin(tb_parroquia, eq(tb_arbol.idParroquia, tb_parroquia.id_pa))
      .where(inArray(tb_arbol.id_a, ids)),
    getDb()
      .select({
        idArbol: tb_caracteristica.idArbol,
        meta: tb_caracteristica.idMetaCaracteristica,
        metaKey: tb_meta_caracteristica.key,
        valor: tb_caracteristica.valor,
      })
      .from(tb_caracteristica)
      .leftJoin(tb_meta_caracteristica, eq(tb_caracteristica.idMetaCaracteristica, tb_meta_caracteristica.id_mc))
      .where(and(inArray(tb_caracteristica.idArbol, ids), sql`COALESCE(${tb_caracteristica.habilitado}, 1) = 1`)),
    getDb()
      .select({
        idArbol: tb_inconveniente.idArbol,
        inforExtra: tb_inconveniente.inforExtra,
        key: tb_tipo_categoria.key,
        enumValue: tb_tipo_categoria.enum,
        idCategoria: tb_tipo_categoria.idCategoria,
        descripcion: tb_tipo_categoria.descripcion,
        categoria: tb_categoria.nombre,
      })
      .from(tb_inconveniente)
      .innerJoin(tb_tipo_categoria, eq(tb_inconveniente.idTipoCategoria, tb_tipo_categoria.id_ctgT))
      .leftJoin(tb_categoria, eq(tb_tipo_categoria.idCategoria, tb_categoria.id_ctg))
      .where(and(inArray(tb_inconveniente.idArbol, ids), sql`COALESCE(${tb_inconveniente.habilitado}, 1) = 1`)),
    getDb()
      .select({ id: tb_arbol_detalle_local.id_a, photoUris: tb_arbol_detalle_local.photoUris })
      .from(tb_arbol_detalle_local)
      .where(inArray(tb_arbol_detalle_local.id_a, ids)),
  ]);

  const charsById = new Map<string, Map<number, string>>();
  const charRowsById = new Map<string, MirrorCharacteristicRow[]>();
  for (const c of characteristics) {
    const byMeta = charsById.get(c.idArbol) ?? new Map<number, string>();
    if (!byMeta.has(c.meta)) byMeta.set(c.meta, c.valor);
    charsById.set(c.idArbol, byMeta);
    const rowsForTree = charRowsById.get(c.idArbol) ?? [];
    rowsForTree.push({ key: c.metaKey, valor: c.valor });
    charRowsById.set(c.idArbol, rowsForTree);
  }
  const incsById = new Map<string, typeof inconveniences>();
  for (const inc of inconveniences) {
    const list = incsById.get(inc.idArbol) ?? [];
    list.push(inc);
    incsById.set(inc.idArbol, list);
  }
  const photoById = new Map(details.map((d) => [d.id, d.photoUris]));

  for (const row of rows) {
    const chars = charsById.get(row.id) ?? new Map<number, string>();
    const incs = incsById.get(row.id) ?? [];
    const valueOf = (inc: (typeof incs)[number]) => toText(inc.enumValue) || toText(inc.inforExtra);
    const general = incs.find((inc) => inc.key && GENERAL_RISK_KEYS.includes(inc.key));
    const partials = incs.filter((inc) => inc.key && PARTIAL_RISK_KEYS.includes(inc.key)).map(valueOf);
    const isIssue = (categoryId: number) => (inc: (typeof incs)[number]) =>
      Number(inc.idCategoria) === categoryId && !/^ningun/i.test(valueOf(inc) || toText(inc.key));
    const photoUris = allPhotos(photoById.get(row.id), row.foto);
    const detail: TreeRecordDetailFields = {
      ...mapMirrorCharacteristics(charRowsById.get(row.id) ?? []),
      ...mapMirrorInconveniences(incs as MirrorInconvenienceRow[]),
    };

    result.set(row.id, {
      id: row.id,
      localId: null,
      source: 'synced',
      isLocal: false,
      tenantId: toNumber(row.tenantId),
      code: row.code,
      specieName: toText(row.specieName),
      familyName: toText(row.familyName),
      commonName: toText(row.commonName),
      siteName: toText(row.siteName),
      siteSection: toText(row.siteSection),
      siteParish: toText(row.siteParish),
      dap: toNumber(chars.get(META.DAP)),
      cap: toNumber(chars.get(META.CAP)),
      ht: toNumber(chars.get(META.HT)),
      hc: toNumber(chars.get(META.HC)),
      copaNS: toNumber(chars.get(META.COPA_NS)),
      copaEW: toNumber(chars.get(META.COPA_EW)),
      madurez: toText(chars.get(META.MADUREZ)),
      fusteRectitud: toText(chars.get(META.FUSTE)),
      espaciamiento: toText(chars.get(META.ESPACIAMIENTO)),
      bifurcaciones: toNumber(chars.get(META.BIFURCACIONES)),
      inclArbol: toNumber(chars.get(META.INCL_ARBOL)),
      compInclArbol: toNumber(chars.get(META.COMP_INCL_ARBOL)),
      riskLevel: (general ? valueOf(general) : '') || maxRisk(partials),
      priority: toText(row.prioridad),
      diseaseCount: incs.filter(isIssue(CATEGORY.DISEASE)).length,
      pestCount: incs.filter(isIssue(CATEGORY.PEST)).length,
      physicalCount: incs.filter(isIssue(CATEGORY.PHYSICAL)).length,
      registrationStatus: normalizeStatus(row.estadoRegistro, row.arbolVerificado),
      alive: Number(row.vivo) !== 0,
      syncStatus: null,
      biomass: Number(row.biomasaValida) === 1 ? toNumber(row.biomasa) : null,
      lat: toNumber(chars.get(META.LAT)),
      lng: toNumber(chars.get(META.LNG)),
      photoUri: photoUris[0] ?? null,
      photoUris,
      detail,
      commit: toText(row.comentario),
      dateLog: formatDateLog(row.fecha),
      registeredByUserId: toText(row.registeredBy),
    });
  }
  return result;
};

interface LocalFeaturesJson {
  lat?: unknown; lng?: unknown; cap?: unknown; dap?: unknown; ht?: unknown; hc?: unknown;
  copaNS?: unknown; copaEW?: unknown; madurez?: unknown; fusteRectitud?: unknown; espaciamiento?: unknown;
  bifurcaciones?: unknown; inclArbol?: unknown; compInclArbol?: unknown;
}
interface LocalInconveniencesJson {
  nivelRiesgoGeneral?: unknown; enfermedades?: unknown; plagas?: unknown; problemasFisicos?: unknown;
  rsgoCaida?: unknown; rsgoAfeccionConstr?: unknown; rsgoInterfCirculacion?: unknown;
  rsgoRedesElectricas?: unknown; rsgoInfraestructura?: unknown;
}

const hydrateLocal = async (ids: string[]): Promise<Map<string, TreeDataItem>> => {
  const result = new Map<string, TreeDataItem>();
  if (ids.length === 0) return result;

  const [rows, features, inconveniences] = await Promise.all([
    getDb()
      .select({
        id: tb_arbol_local.id_a,
        localId: tb_arbol_local.idInterno,
        code: tb_arbol_local.codigo,
        specieName: sql<string | null>`COALESCE(${tb_especie.nombre_cientifico}, ${tb_arbol_local.especie_nombre})`,
        familyName: sql<string | null>`COALESCE(${tb_familia.nombre}, ${tb_arbol_local.familia_nombre})`,
        commonName: tb_arbol_local.nombre_comun,
        siteName: tb_sitio_local.nombre,
        estadoRegistro: tb_arbol_local.estadoRegistro,
        arbolVerificado: sql<number | null>`CAST(${tb_arbol_local.arbolVerificado} AS INTEGER)`,
        vivo: sql<number | null>`CAST(COALESCE(${tb_arbol_local.vivo}, 1) AS INTEGER)`,
        prioridad: tb_arbol_local.prioridadAtencion,
        comentario: tb_arbol_local.comentario,
        foto: tb_arbol_local.foto,
        principalPhotoUri: tb_arbol_local.principalPhotoUri,
        syncStatus: tb_arbol_local.syncStatus,
        registeredBy: tb_arbol_local.idUsuarioHabilito,
        tenantId: tb_arbol_local.tenantId,
        fecha: tb_arbol_local.fechaRegistro,
      })
      .from(tb_arbol_local)
      .leftJoin(tb_especie, eq(tb_arbol_local.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
      .where(inArray(tb_arbol_local.id_a, ids)),
    getDb()
      .select({ idArbol: tb_caracteristica_local.idArbol, contenido: tb_caracteristica_local.contenido })
      .from(tb_caracteristica_local)
      .where(and(inArray(tb_caracteristica_local.idArbol, ids), sql`COALESCE(${tb_caracteristica_local.habilitado}, 1) = 1`)),
    getDb()
      .select({ idArbol: tb_inconveniente_local.idArbol, contenido: tb_inconveniente_local.contenido })
      .from(tb_inconveniente_local)
      .where(and(inArray(tb_inconveniente_local.idArbol, ids), sql`COALESCE(${tb_inconveniente_local.habilitado}, 1) = 1`)),
  ]);

  const featuresById = new Map<string, LocalFeaturesJson>();
  for (const f of features) if (!featuresById.has(f.idArbol)) featuresById.set(f.idArbol, safeJson<LocalFeaturesJson>(f.contenido) ?? {});
  const incsById = new Map<string, LocalInconveniencesJson>();
  for (const i of inconveniences) if (!incsById.has(i.idArbol)) incsById.set(i.idArbol, safeJson<LocalInconveniencesJson>(i.contenido) ?? {});

  for (const row of rows) {
    const f = featuresById.get(row.id) ?? {};
    const inc = incsById.get(row.id) ?? {};
    const partials = PARTIAL_RISK_KEYS.map((key) => toText(inc[key as keyof LocalInconveniencesJson]));

    result.set(row.id, {
      id: row.id,
      localId: row.localId,
      source: 'local',
      isLocal: true,
      tenantId: toNumber(row.tenantId),
      code: row.code,
      specieName: toText(row.specieName),
      familyName: toText(row.familyName),
      commonName: toText(row.commonName),
      siteName: toText(row.siteName),
      siteSection: '',
      siteParish: '',
      dap: toNumber(f.dap),
      cap: toNumber(f.cap),
      ht: toNumber(f.ht),
      hc: toNumber(f.hc),
      copaNS: toNumber(f.copaNS),
      copaEW: toNumber(f.copaEW),
      madurez: toText(f.madurez),
      fusteRectitud: toText(f.fusteRectitud),
      espaciamiento: toText(f.espaciamiento),
      bifurcaciones: toNumber(f.bifurcaciones),
      inclArbol: toNumber(f.inclArbol),
      compInclArbol: toNumber(f.compInclArbol),
      riskLevel: toText(inc.nivelRiesgoGeneral) || maxRisk(partials),
      priority: toText(row.prioridad),
      diseaseCount: countCsv(inc.enfermedades),
      pestCount: countCsv(inc.plagas),
      physicalCount: countCsv(inc.problemasFisicos),
      registrationStatus: normalizeStatus(row.estadoRegistro, row.arbolVerificado),
      alive: Number(row.vivo) !== 0,
      syncStatus: row.syncStatus ?? null,
      biomass: null,
      lat: toNumber(f.lat),
      lng: toNumber(f.lng),
      photoUri: firstPhoto(row.principalPhotoUri, row.foto),
      // Principal primero y el resto del álbum (sin repetir la principal).
      photoUris: [...new Set([...allPhotos(row.principalPhotoUri), ...allPhotos(row.foto)])],
      detail: mapLocalJsonToRecordFields(f, inc),
      commit: toText(row.comentario),
      dateLog: formatDateLog(row.fecha),
      registeredByUserId: toText(row.registeredBy),
    });
  }
  return result;
};

// ---- API pública ------------------------------------------------------------------------------

const EMPTY_COUNTS: TreeListCounts = { total: 0, synced: 0, local: 0 };

/**
 * Fuente única de la "Lista de Árboles": SQLite local filtrado por el tenant activo. No hay
 * fallback a servidor: el antiguo endpoint público /public-reports/data no es filtrable por tenant
 * ni autenticado. Ordena y pagina en SQL (UNION ALL de sincronizados + registros locales) y solo
 * completa el detalle de las filas de la página.
 *
 * Lanza ante un error real de SQLite para que la pantalla muestre su estado de reintento.
 */
export const fetchTreeData = async (
  page: number = 1,
  limit: number = 25,
  filters: TreeFilters = {},
  sort: TreeSort = 'recent',
): Promise<PaginatedTreeResponse> => {
  const tenantId = await StorageService.getSelectedTenantId();
  if (typeof tenantId !== 'number' || !Number.isFinite(tenantId) || tenantId <= 0) {
    return { resultALL: [], total: 0, counts: EMPTY_COUNTS, page, limit };
  }

  try {
    const wantSynced = filters.source !== 'local';
    const wantLocal = filters.source !== 'synced';
    const offset = (Math.max(page, 1) - 1) * limit;
    const tenantIds = await getInventoryTenantIds(tenantId);

    const [syncedCount, localCount] = await Promise.all([
      wantSynced ? countQuery('synced', tenantId, tenantIds, filters) : Promise.resolve(0),
      wantLocal ? countQuery('local', tenantId, tenantIds, filters) : Promise.resolve(0),
    ]);
    const counts = { total: syncedCount + localCount, synced: syncedCount, local: localCount };
    if (counts.total === 0 || offset >= counts.total) {
      return { resultALL: [], total: counts.total, counts, page, limit };
    }

    const syncedQuery = buildSyncedPageQuery(tenantIds, filters, sort);
    const localQuery = buildLocalPageQuery(tenantId, filters, sort);
    const base = wantSynced && wantLocal
      ? unionAll(syncedQuery, localQuery)
      : wantSynced ? syncedQuery : localQuery;
    const pageRows = await base.orderBy(ORDER_BY[sort]).limit(limit).offset(offset);

    const syncedIds = pageRows.filter((r) => r.src === 'synced').map((r) => r.id);
    const localIds = pageRows.filter((r) => r.src === 'local').map((r) => r.id);
    const [syncedItems, localItems] = await Promise.all([hydrateSynced(syncedIds), hydrateLocal(localIds)]);

    const resultALL = pageRows
      .map((r) => (r.src === 'synced' ? syncedItems.get(r.id) : localItems.get(r.id)))
      .filter((item): item is TreeDataItem => Boolean(item));

    return { resultALL, total: counts.total, counts, page, limit };
  } catch (error) {
    console.error('Error fetching local tree data:', error);
    throw new Error('No se pudieron cargar los árboles locales. Intenta nuevamente.');
  }
};

/** Solo el conteo (sin cargar filas): para previsualizar el resultado de unos filtros. */
export const countTrees = async (filters: TreeFilters = {}): Promise<number> => {
  const tenantId = await StorageService.getSelectedTenantId();
  if (typeof tenantId !== 'number' || !Number.isFinite(tenantId) || tenantId <= 0) return 0;
  const tenantIds = await getInventoryTenantIds(tenantId);
  const [synced, local] = await Promise.all([
    filters.source !== 'local' ? countQuery('synced', tenantId, tenantIds, filters) : Promise.resolve(0),
    filters.source !== 'synced' ? countQuery('local', tenantId, tenantIds, filters) : Promise.resolve(0),
  ]);
  return synced + local;
};

export interface RiskTypeOption {
  /** Descripción del tipo (lo que elige el usuario y lo que guarda el filtro). */
  label: string;
  /** Niveles disponibles (enum de tb_tipo_categoria) en el orden del catálogo. */
  levels: string[];
}

export interface TreeFilterOptions {
  parishes: string[];
  /** Catálogo de problemas físicos (categoría 6), sin el tipo de texto libre. */
  physicalProblems: string[];
  /** Catálogo de riesgos potenciales (categoría 7) con sus niveles, sin el tipo de texto libre. */
  riskTypes: RiskTypeOption[];
}

/** Un `enum` puede venir como texto plano o como JSON `[{ value }]` (ver registerService). */
const enumToLevel = (value: unknown): string => {
  const text = toText(value);
  if (!text.startsWith('[')) return text;
  try {
    const parsed = JSON.parse(text);
    const first = Array.isArray(parsed) ? parsed[0] : null;
    return toText(first && typeof first === 'object' ? first.value : first);
  } catch {
    return text;
  }
};

/**
 * Opciones de los filtros "Problemas físicos" y "Riesgos potenciales" desde el catálogo local
 * (tb_tipo_categoria, sincronizado en la preparación del tenant): disponibles sin conexión.
 */
const fetchInconvenienceFilterOptions = async (): Promise<Pick<TreeFilterOptions, 'physicalProblems' | 'riskTypes'>> => {
  const rows = await getDb()
    .select({
      idCategoria: tb_tipo_categoria.idCategoria,
      key: tb_tipo_categoria.key,
      descripcion: tb_tipo_categoria.descripcion,
      enumValue: tb_tipo_categoria.enum,
    })
    .from(tb_tipo_categoria)
    .where(sql`${tb_tipo_categoria.idCategoria} IN (${CATEGORY.PHYSICAL}, ${CATEGORY.RISK})
      AND COALESCE(${tb_tipo_categoria.habilitado}, 1) = 1
      AND COALESCE(${tb_tipo_categoria.key}, '') NOT IN (${FREE_TEXT_CATEGORY_KEYS_SQL})`)
    .orderBy(tb_tipo_categoria.id_ctgT);

  const physicalProblems: string[] = [];
  const riskTypes = new Map<string, RiskTypeOption>();
  for (const row of rows) {
    const label = toText(row.descripcion);
    if (!label) continue;
    if (Number(row.idCategoria) === CATEGORY.PHYSICAL) {
      if (!physicalProblems.some((p) => foldText(p) === foldText(label))) physicalProblems.push(label);
      continue;
    }
    const existing = riskTypes.get(foldText(label)) ?? { label, levels: [] };
    const level = enumToLevel(row.enumValue);
    if (level && !existing.levels.some((l) => foldText(l) === foldText(level))) existing.levels.push(level);
    riskTypes.set(foldText(label), existing);
  }
  return { physicalProblems, riskTypes: Array.from(riskTypes.values()) };
};

/** Valores reales presentes en el inventario del tenant, para los selectores de filtros. */
export const fetchTreeFilterOptions = async (): Promise<TreeFilterOptions> => {
  const empty: TreeFilterOptions = { parishes: [], physicalProblems: [], riskTypes: [] };
  const tenantId = await StorageService.getSelectedTenantId();
  if (typeof tenantId !== 'number' || !Number.isFinite(tenantId) || tenantId <= 0) return empty;

  const tenantIds = await getInventoryTenantIds(tenantId);
  const syncedTenant = sql`CAST(COALESCE(a.habilitado, 1) AS INTEGER) = 1 AND CAST(a.tenantId AS INTEGER) IN (${tenantIdsSql(tenantIds)})`;
  const distinct = async (query: SQL): Promise<string[]> => {
    const rows = await getDb().select({ value: sql<string>`v.value` }).from(sql`(${query}) v`);
    return Array.from(new Set(rows.map((r) => toText(r.value)).filter(Boolean)))
      .sort((x, y) => x.localeCompare(y, 'es', { sensitivity: 'base' }));
  };

  try {
    const [parishes, inconvenienceOptions] = await Promise.all([
      distinct(sql`SELECT p.nombre AS value FROM tb_arbol a JOIN tb_parroquia p ON p.id_pa = a.idParroquia
        WHERE ${syncedTenant}`),
      fetchInconvenienceFilterOptions(),
    ]);
    return { parishes, ...inconvenienceOptions };
  } catch (error) {
    console.warn('[treeListService] no se pudieron cargar las opciones de filtro', error);
    return empty;
  }
};
