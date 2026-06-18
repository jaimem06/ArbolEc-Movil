import { getDb } from '../../../../../database/config';
import {
  tb_familia,
  tb_especie,
  tb_parroquia,
  tb_sitio,
  tb_sitio_tenant,
  tb_categoria,
  tb_tipo_categoria,
  tb_pseudonimo,
  tb_meta_caracteristica,
  tb_tipo_zona,
  tb_tipo_sitio,
  tb_sitio_local,
  tb_arbol_local,
} from '../../../../../../db/schema';
import { eq, and, isNotNull, desc, sql, inArray, or, ne } from 'drizzle-orm';
import { StorageService } from '@utils/storage';
import { Family, Specie, Parish, CommonName, Site, MetaFeature, Category, CategoryType, SelectData } from './selectService';

// Defaults para el vínculo sitio↔tenant creado offline (alineados con createSite)
const DEFAULT_SITE_ACRONYM = 'GPS';
const DEFAULT_SITE_ZONE_TYPE = 1;
const DEFAULT_SITE_PLACE_TYPE = 5;

// --- DB health probe ---

/**
 * Lectura mínima que NO traga el error (a diferencia de los getLocalX, que devuelven []).
 * Permite distinguir un fallo real de SQLite/schema de un simple "sin datos / sin preparar".
 * Lanza si la base local no es legible.
 */
export const probeLocalDb = async (): Promise<void> => {
  await getDb().select({ id: tb_familia.id_f }).from(tb_familia).limit(1);
};

// --- Local Fetchers ---

export const getLocalFamilies = async (): Promise<Family[]> => {
  try {
    const rows = await getDb().select().from(tb_familia).where(eq(tb_familia.habilitado, true));
    return rows.map(r => ({
      id: r.id_f,
      name: r.nombre,
      estadoValidacion: r.estado_validacion ?? 'verificado',
    }));
  } catch (e) {
    console.error('Error fetching local families:', e);
    return [];
  }
};

export const getLocalSpecies = async (): Promise<Specie[]> => {
  try {
    const rows = await getDb().select().from(tb_especie).where(eq(tb_especie.habilitado, true));
    return rows.map(r => ({
      id: r.id_e,
      scientificName: r.nombre_cientifico,
      familyId: r.idFamilia,
      estadoValidacion: r.estado_validacion ?? 'verificado',
    }));
  } catch (e) {
    console.error('Error fetching local species:', e);
    return [];
  }
};

export const getLocalCommonNames = async (): Promise<CommonName[]> => {
  try {
    const rows = await getDb().select().from(tb_pseudonimo).where(eq(tb_pseudonimo.habilitado, true));
    return rows.map(r => ({
      id: r.id_ps,
      name: r.nombre_comun,
      specieId: r.idEspecie,
      estadoValidacion: r.estado_validacion ?? 'verificado',
    }));
  } catch (e) {
    console.error('Error fetching local common names:', e);
    return [];
  }
};

export const getLocalParishes = async (): Promise<Parish[]> => {
  try {
    const rows = await getDb().select().from(tb_parroquia).where(eq(tb_parroquia.habilitado, true));
    return rows.map(r => ({ id: r.id_pa, name: r.nombre }));
  } catch (e) {
    console.error('Error fetching local parishes:', e);
    return [];
  }
};

export const getLocalSites = async (explicitTenantId?: number | null): Promise<Site[]> => {
  try {
    // Tenant explícito (provider) o fallback al storage para retrocompatibilidad.
    const tenantId = explicitTenantId ?? await StorageService.getSelectedTenantId();
    // Sin tenant activo no se opera con sitios: evita fuga de otros tenants.
    if (tenantId == null) return [];

    // Solo sitios vinculados al tenant activo via tb_sitio_tenant.
    const rows = await getDb()
      .select({
        id_s: tb_sitio.id_s,
        nombre: tb_sitio.nombre,
        estado_validacion: tb_sitio.estado_validacion,
      })
      .from(tb_sitio)
      .innerJoin(tb_sitio_tenant, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
      .where(and(
        eq(tb_sitio.habilitado, true),
        eq(tb_sitio_tenant.tenantId, tenantId),
        eq(tb_sitio_tenant.habilitado, true),
      ));

    // Deduplicar por nombre normalizado: el JOIN puede repetir un sitio con varios
    // acronimos, y pueden coexistir id_s local/remoto con el mismo nombre. El formulario
    // usa el sitio por nombre, asi que se conserva la fila estable (menor id_s).
    const byName = new Map<string, { id: number; name: string; estadoValidacion?: string | null }>();
    for (const r of rows) {
      const key = r.nombre.trim().toLowerCase();
      const existing = byName.get(key);
      const isPending = r.estado_validacion === 'pendiente';
      const existingIsPending = existing?.estadoValidacion === 'pendiente';
      if (!existing || (isPending && !existingIsPending) || (!existingIsPending && r.id_s < existing.id)) {
        byName.set(key, {
          id: r.id_s,
          name: r.nombre,
          estadoValidacion: r.estado_validacion ?? 'verificado',
        });
      }
    }

    return Array.from(byName.values()).map(r => ({
      id: r.id,
      name: r.name,
      type: '',
      acronym: '',
      section: '',
      parishId: 0,
      estadoValidacion: r.estadoValidacion ?? 'verificado',
    }));
  } catch (e) {
    console.error('Error fetching local sites:', e);
    return [];
  }
};

export const getRecentLocalSiteNames = async (
  explicitTenantId?: number | null,
  limit = 3,
): Promise<string[]> => {
  try {
    const tenantId = explicitTenantId ?? await StorageService.getSelectedTenantId();
    if (tenantId == null) return [];

    const rows = await getDb()
      .select({
        name: tb_sitio_local.nombre,
        date: tb_arbol_local.fechaRegistro,
        id: tb_arbol_local.idInterno,
      })
      .from(tb_arbol_local)
      .innerJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
      .where(and(
        eq(tb_arbol_local.habilitado, true),
        eq(tb_sitio_local.habilitado, true),
        eq(tb_arbol_local.tenantId, tenantId),
      ))
      .orderBy(desc(tb_arbol_local.fechaRegistro), desc(tb_arbol_local.idInterno))
      .limit(30);

    const recent: string[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      const name = row.name?.trim();
      if (!name) continue;

      const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (seen.has(key)) continue;

      seen.add(key);
      recent.push(name);
      if (recent.length >= limit) break;
    }

    return recent;
  } catch (e) {
    console.error('Error fetching recent local sites:', e);
    return [];
  }
};

export const getRecentLocalSiteTypeNames = async (
  explicitTenantId?: number | null,
  limit = 2,
): Promise<string[]> => {
  try {
    const tenantId = explicitTenantId ?? await StorageService.getSelectedTenantId();
    if (tenantId == null) return [];

    const rows = await getDb()
      .select({
        name: tb_tipo_sitio.nombre,
        date: tb_arbol_local.fechaRegistro,
        id: tb_arbol_local.idInterno,
      })
      .from(tb_arbol_local)
      .innerJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
      .innerJoin(tb_tipo_sitio, eq(tb_sitio_local.idTipoSitio, tb_tipo_sitio.id_ts))
      .where(and(
        eq(tb_arbol_local.habilitado, true),
        eq(tb_sitio_local.habilitado, true),
        eq(tb_tipo_sitio.habilitado, true),
        eq(tb_arbol_local.tenantId, tenantId),
        isNotNull(tb_sitio_local.idTipoSitio),
      ))
      .orderBy(desc(tb_arbol_local.fechaRegistro), desc(tb_arbol_local.idInterno))
      .limit(30);

    const recent: string[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      const name = row.name?.trim();
      if (!name) continue;

      const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (seen.has(key)) continue;

      seen.add(key);
      recent.push(name);
      if (recent.length >= limit) break;
    }

    return recent;
  } catch (e) {
    console.error('Error fetching recent local site types:', e);
    return [];
  }
};

export const getLocalMetaFeatures = async (): Promise<MetaFeature[]> => {
  try {
    const rows = await getDb().select().from(tb_meta_caracteristica).where(eq(tb_meta_caracteristica.habilitado, true));
    return rows.map(r => ({
      id: r.id_mc,
      key: r.key,
      name: r.nombre,
      dataType: r.tipo_dato,
      measurementUnit: r.u_medida || '',
      options: r.u_medida ? r.u_medida.split(',').map(o => o.trim()) : [],
    }));
  } catch (e) {
    console.error('Error fetching local meta features:', e);
    return [];
  }
};

export const getLocalCategories = async (): Promise<Category[]> => {
  try {
    const rows = await getDb().select().from(tb_categoria).where(eq(tb_categoria.habilitado, true));
    return rows.map(r => ({ id: r.id_ctg, name: r.nombre }));
  } catch (e) {
    console.error('Error fetching local categories:', e);
    return [];
  }
};

export const getLocalCategoryTypes = async (categoryId: number): Promise<CategoryType[]> => {
  try {
    const rows = await getDb()
      .select()
      .from(tb_tipo_categoria)
      .where(and(
        eq(tb_tipo_categoria.idCategoria, categoryId),
        eq(tb_tipo_categoria.habilitado, true)
      ));

    return rows.map(r => ({
      id: r.id_ctgT,
      key: r.key || '',
      description: r.descripcion,
      enumValue: r.enum || ''
    }));
  } catch (e) {
    console.error(`Error fetching local category types for ${categoryId}:`, e);
    return [];
  }
};


// --- Local Catalog Inserters (persist new offline values for future dropdowns) ---

/**
 * Reserva un id negativo único para una fila de catálogo creada offline.
 * Los ids del servidor son positivos, así que un id negativo nunca colisiona con el
 * `onConflictDoUpdate(target: id)` de los repos de sync (no se sobrescriben entre sí).
 * Monotónicamente decreciente: min(existente, 0) - 1.
 */
const allocateReservedCatalogId = async (
  db: any,
  minExpr: ReturnType<typeof sql<number | null>>,
  table: any,
): Promise<number> => {
  const [row] = await db.select({ minId: minExpr }).from(table);
  const minId = Number(row?.minId ?? 0);
  return Math.min(0, Number.isFinite(minId) ? minId : 0) - 1;
};

export const insertLocalFamily = async (
  name: string,
  estadoValidacion: 'pendiente' | 'verificado' = 'pendiente',
): Promise<number | undefined> => {
  try {
    const existing = await getDb().select({ id: tb_familia.id_f })
      .from(tb_familia)
      .where(eq(tb_familia.nombre, name.trim()));
    if (existing.length > 0) return existing[0].id;
    const reservedId = await allocateReservedCatalogId(
      getDb() as any, sql<number | null>`MIN(${tb_familia.id_f})`, tb_familia,
    );
    await getDb().insert(tb_familia).values({
      id_f: reservedId,
      nombre: name.trim(),
      habilitado: true,
      estado_validacion: estadoValidacion,
    });
    return reservedId;
  } catch (e) {
    console.warn('insertLocalFamily error:', e);
    return undefined;
  }
};

export const insertLocalSpecie = async (
  name: string,
  familyId: number,
  estadoValidacion: 'pendiente' | 'verificado' = 'pendiente',
): Promise<number | undefined> => {
  try {
    const existing = await getDb().select({ id: tb_especie.id_e })
      .from(tb_especie)
      .where(eq(tb_especie.nombre_cientifico, name.trim()));
    if (existing.length > 0) return existing[0].id;
    const reservedId = await allocateReservedCatalogId(
      getDb() as any, sql<number | null>`MIN(${tb_especie.id_e})`, tb_especie,
    );
    await getDb().insert(tb_especie).values({
      id_e: reservedId,
      nombre_cientifico: name.trim(),
      idFamilia: familyId,
      habilitado: true,
      estado_validacion: estadoValidacion,
    });
    return reservedId;
  } catch (e) {
    console.warn('insertLocalSpecie error:', e);
    return undefined;
  }
};

/** Normaliza para comparar nombres ignorando tildes y mayúsculas (NFD). */
const normalizeForCompare = (value: string): string =>
  value.normalize('NFD').replace(new RegExp('[\\u0300-\\u036f]', 'g'), '').trim().toLowerCase();

export const insertLocalCommonName = async (
  name: string,
  specieId: number,
  estadoValidacion: 'pendiente' | 'verificado' = 'pendiente',
): Promise<number | undefined> => {
  try {
    const target = normalizeForCompare(name);
    if (!target) return undefined;
    // Defensa anti-duplicado por especie ignorando tildes/mayúsculas (la UI ya oculta el botón
    // crear ante coincidencias; esto cubre cualquier ruta directa). Devuelve el id existente.
    const existing = await getDb()
      .select({ id: tb_pseudonimo.id_ps, name: tb_pseudonimo.nombre_comun })
      .from(tb_pseudonimo)
      .where(eq(tb_pseudonimo.idEspecie, specieId));
    const dup = existing.find(row => normalizeForCompare(row.name) === target);
    if (dup) return dup.id;

    const reservedId = await allocateReservedCatalogId(
      getDb() as any, sql<number | null>`MIN(${tb_pseudonimo.id_ps})`, tb_pseudonimo,
    );
    await getDb().insert(tb_pseudonimo).values({
      id_ps: reservedId,
      nombre_comun: name.trim(),
      idEspecie: specieId,
      habilitado: true,
      estado_validacion: estadoValidacion,
    });
    return reservedId;
  } catch (e) {
    console.warn('insertLocalCommonName error:', e);
    return undefined;
  }
};

export const getLocalZoneTypes = async (): Promise<{ id: number; nombre: string }[]> => {
  try {
    const rows = await getDb().select().from(tb_tipo_zona).where(eq(tb_tipo_zona.habilitado, true));
    return rows.map(r => ({ id: r.id_tz, nombre: r.nombre }));
  } catch (e) {
    console.error('Error fetching local zone types:', e);
    return [];
  }
};

export const getLocalSiteTypes = async (): Promise<{ id: number; nombre: string }[]> => {
  try {
    const rows = await getDb().select().from(tb_tipo_sitio).where(eq(tb_tipo_sitio.habilitado, true));
    return rows.map(r => ({ id: r.id_ts, nombre: r.nombre }));
  } catch (e) {
    console.error('Error fetching local site types:', e);
    return [];
  }
};

/**
 * Inserta/asegura un sitio local y su vinculo con el tenant activo, para que un sitio
 * creado offline aparezca de inmediato en el selector (que filtra por tb_sitio_tenant).
 * @param name Nombre del sitio
 * @param tenantId Tenant activo al que se vincula el sitio
 * @param opts.remoteSiteId id_s remoto devuelto por createSite (si hubo red)
 * @param opts.acronimoSitio acronimo del vinculo (default 'GPS', igual que createSite)
 * @returns id_s resuelto del sitio
 */
export const insertLocalSite = async (
  name: string,
  tenantId: number,
  opts?: { remoteSiteId?: number; acronimoSitio?: string; estadoValidacion?: 'pendiente' | 'verificado' },
): Promise<number | undefined> => {
  const trimmed = name.trim();
  const acronimoSitio = opts?.acronimoSitio ?? DEFAULT_SITE_ACRONYM;
  const estadoValidacion = opts?.estadoValidacion ?? 'pendiente';
  try {
    return await getDb().transaction(async (tx) => {
      let siteId: number;

      if (opts?.remoteSiteId != null) {
        // Sembrar tb_sitio con el id remoto (fuente de verdad).
        siteId = opts.remoteSiteId;
        await tx.insert(tb_sitio)
          .values({ id_s: siteId, nombre: trimmed, habilitado: true, estado_validacion: estadoValidacion })
          .onConflictDoUpdate({
            target: tb_sitio.id_s,
            set: { nombre: trimmed, habilitado: true, estado_validacion: estadoValidacion },
          });

        // Si existia una fila local previa con el mismo nombre y otro id, repuntar su
        // vinculo al id remoto para no dejar dos filas iguales con ids distintos.
        const localDup = await tx.select({ id: tb_sitio.id_s })
          .from(tb_sitio)
          .where(eq(tb_sitio.nombre, trimmed));
        for (const row of localDup) {
          if (row.id !== siteId) {
            await tx.update(tb_sitio_tenant)
              .set({ idSitio: siteId })
              .where(eq(tb_sitio_tenant.idSitio, row.id));
          }
        }
      } else {
        // Offline total: reusar fila por nombre o crear una nueva.
        const existing = await tx.select({ id: tb_sitio.id_s })
          .from(tb_sitio)
          .where(eq(tb_sitio.nombre, trimmed));
        if (existing.length > 0) {
          siteId = existing[0].id;
          await tx.update(tb_sitio)
            .set({ estado_validacion: estadoValidacion })
            .where(eq(tb_sitio.id_s, siteId));
        } else {
          // Id reservado negativo: un sitio creado offline no debe colisionar con un id_s
          // del servidor en el próximo sync (SiteRepository hace upsert por id_s).
          siteId = await allocateReservedCatalogId(
            tx, sql<number | null>`MIN(${tb_sitio.id_s})`, tb_sitio,
          );
          await tx.insert(tb_sitio).values({
            id_s: siteId,
            nombre: trimmed,
            habilitado: true,
            estado_validacion: estadoValidacion,
          });
        }
      }

      // Asegurar un vinculo activo para (idSitio, tenantId) sin asumir unique local.
      const link = await tx.select({ id: tb_sitio_tenant.id_st })
        .from(tb_sitio_tenant)
        .where(and(
          eq(tb_sitio_tenant.idSitio, siteId),
          eq(tb_sitio_tenant.tenantId, tenantId),
          eq(tb_sitio_tenant.habilitado, true),
        ));
      if (link.length === 0) {
        await tx.insert(tb_sitio_tenant).values({
          idSitio: siteId,
          tenantId,
          idTipoZona: DEFAULT_SITE_ZONE_TYPE,
          idTipoSitio: DEFAULT_SITE_PLACE_TYPE,
          acronimoSitio,
          habilitado: true,
        });
      }

      return siteId;
    });
  } catch (e) {
    console.warn('insertLocalSite error:', e);
    return undefined;
  }
};

/**
 * Busca una especie en el catálogo local por nombre científico (case-insensitive), con su familia.
 * Usado en el push para anclar una especie a una fila REAL del catálogo (repara id stored inválido
 * y familia perdida en filas viejas). `estadoValidacion='verificado'` ⇒ id sincronizado del
 * servidor (válido); 'pendiente' ⇒ id local, hay que crear por nombre. [[Parte B/C]]
 */
export const findLocalSpecieByName = async (
  name: string,
): Promise<{ id: number; familyId: number; familyName: string | null; estadoValidacion: string | null; habilitado: boolean } | undefined> => {
  const trimmed = name.trim();
  if (!trimmed) return undefined;
  try {
    const rows = await getDb()
      .select({
        id: tb_especie.id_e,
        familyId: tb_especie.idFamilia,
        familyName: tb_familia.nombre,
        estadoValidacion: tb_especie.estado_validacion,
        habilitado: tb_especie.habilitado,
      })
      .from(tb_especie)
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .where(eq(sql`lower(${tb_especie.nombre_cientifico})`, trimmed.toLowerCase()))
      .limit(1);
    const row = rows[0];
    if (!row) return undefined;
    return { ...row, habilitado: Boolean(row.habilitado) };
  } catch (e) {
    console.warn('findLocalSpecieByName error:', e);
    return undefined;
  }
};

export const markLocalSiteVerifiedByName = async (name: string): Promise<void> => {
  const trimmed = name.trim();
  if (!trimmed) return;

  try {
    await getDb()
      .update(tb_sitio)
      .set({ estado_validacion: 'verificado' })
      .where(eq(tb_sitio.nombre, trimmed));
  } catch (e) {
    console.warn('markLocalSiteVerifiedByName error:', e);
  }
};

export type DeleteUnusedPendingSiteResult = {
  deleted: boolean;
  reason?: 'not_found' | 'not_pending' | 'in_use';
};

export const deleteUnusedPendingLocalSite = async ({
  siteId,
  name,
  tenantId,
}: {
  siteId?: number;
  name: string;
  tenantId?: number | null;
}): Promise<DeleteUnusedPendingSiteResult> => {
  const trimmed = name.trim();
  if (!trimmed) return { deleted: false, reason: 'not_found' };

  try {
    return await getDb().transaction(async (tx) => {
      const siteRows = await tx
        .select({
          id: tb_sitio.id_s,
          name: tb_sitio.nombre,
          estadoValidacion: tb_sitio.estado_validacion,
        })
        .from(tb_sitio)
        .where(siteId != null ? eq(tb_sitio.id_s, siteId) : eq(tb_sitio.nombre, trimmed))
        .limit(1);

      const site = siteRows[0];
      if (!site) return { deleted: false, reason: 'not_found' as const };
      if (site.estadoValidacion !== 'pendiente') {
        return { deleted: false, reason: 'not_pending' as const };
      }

      const usedRows = await tx
        .select({ id: tb_sitio_local.id_s })
        .from(tb_sitio_local)
        .where(eq(tb_sitio_local.nombre, site.name))
        .limit(1);

      if (usedRows.length > 0) {
        return { deleted: false, reason: 'in_use' as const };
      }

      await tx
        .delete(tb_sitio_tenant)
        .where(
          tenantId != null
            ? and(eq(tb_sitio_tenant.idSitio, site.id), eq(tb_sitio_tenant.tenantId, tenantId))
            : eq(tb_sitio_tenant.idSitio, site.id),
        );

      const remainingLinks = await tx
        .select({ id: tb_sitio_tenant.id_st })
        .from(tb_sitio_tenant)
        .where(eq(tb_sitio_tenant.idSitio, site.id))
        .limit(1);

      if (remainingLinks.length === 0) {
        await tx.delete(tb_sitio).where(eq(tb_sitio.id_s, site.id));
      }

      return { deleted: true };
    });
  } catch (e) {
    console.warn('deleteUnusedPendingLocalSite error:', e);
    return { deleted: false, reason: 'not_found' };
  }
};

// --- Editar/eliminar catálogos PENDIENTES (ventana local antes del push) ---
// Solo aplica a estado_validacion='pendiente' (id reservado negativo). Lo verificado/sincronizado
// (id positivo del servidor) queda protegido. [[project_new_catalog_offline_creation]]

export type DeletePendingResult = {
  deleted: boolean;
  reason?: 'not_found' | 'not_pending' | 'in_use';
  deletedFamilyId?: number;
  deletedSpecieIds?: number[];
  deletedCommonNameIds?: number[];
};

export type RenamePendingResult = {
  ok: boolean;
  reason?: 'not_found' | 'not_pending' | 'duplicate' | 'empty';
};

const lowerNameSet = (names: (string | null)[]): string[] =>
  Array.from(new Set(names.map(n => (n ?? '').trim().toLowerCase()).filter(Boolean)));

/**
 * ¿Algún árbol local guardado/borrador referencia (por NOMBRE de snapshot) alguno de estos
 * nombres de familia/especie/nombre común? Los borradores guardan la taxonomía pendiente por
 * texto (tb_arbol_local.familia_nombre / especie_nombre / nombre_comun), no por id negativo.
 */
const isTaxonomyInUseByTree = async (
  tx: any,
  groups: { familyNames?: (string | null)[]; specieNames?: (string | null)[]; commonNames?: (string | null)[] },
): Promise<boolean> => {
  const fams = lowerNameSet(groups.familyNames ?? []);
  const specs = lowerNameSet(groups.specieNames ?? []);
  const commons = lowerNameSet(groups.commonNames ?? []);
  const conditions = [];
  if (fams.length) conditions.push(inArray(sql`lower(${tb_arbol_local.familia_nombre})`, fams));
  if (specs.length) conditions.push(inArray(sql`lower(${tb_arbol_local.especie_nombre})`, specs));
  if (commons.length) conditions.push(inArray(sql`lower(${tb_arbol_local.nombre_comun})`, commons));
  if (!conditions.length) return false;
  const rows = await tx
    .select({ id: tb_arbol_local.idInterno })
    .from(tb_arbol_local)
    .where(or(...conditions))
    .limit(1);
  return rows.length > 0;
};

export const deleteUnusedPendingLocalFamily = async ({ id }: { id: number }): Promise<DeletePendingResult> => {
  try {
    return await getDb().transaction(async (tx) => {
      const [fam] = await tx
        .select({ id: tb_familia.id_f, name: tb_familia.nombre, estado: tb_familia.estado_validacion })
        .from(tb_familia).where(eq(tb_familia.id_f, id)).limit(1);
      if (!fam) return { deleted: false, reason: 'not_found' as const };
      if (fam.estado !== 'pendiente') return { deleted: false, reason: 'not_pending' as const };

      const species = await tx
        .select({ id: tb_especie.id_e, name: tb_especie.nombre_cientifico, estado: tb_especie.estado_validacion })
        .from(tb_especie).where(eq(tb_especie.idFamilia, id));
      const pendingSpecies = species.filter((s: any) => s.estado === 'pendiente');
      const specieIds = pendingSpecies.map((s: any) => s.id);
      const commons = specieIds.length
        ? await tx.select({ id: tb_pseudonimo.id_ps, name: tb_pseudonimo.nombre_comun, estado: tb_pseudonimo.estado_validacion })
            .from(tb_pseudonimo).where(inArray(tb_pseudonimo.idEspecie, specieIds))
        : [];
      const pendingCommons = commons.filter((c: any) => c.estado === 'pendiente');
      const commonIds = pendingCommons.map((c: any) => c.id);

      const inUse = await isTaxonomyInUseByTree(tx, {
        familyNames: [fam.name],
        specieNames: pendingSpecies.map((s: any) => s.name),
        commonNames: pendingCommons.map((c: any) => c.name),
      });
      if (inUse) return { deleted: false, reason: 'in_use' as const };

      if (commonIds.length) await tx.delete(tb_pseudonimo).where(inArray(tb_pseudonimo.id_ps, commonIds));
      if (specieIds.length) await tx.delete(tb_especie).where(inArray(tb_especie.id_e, specieIds));
      await tx.delete(tb_familia).where(eq(tb_familia.id_f, id));

      return { deleted: true, deletedFamilyId: id, deletedSpecieIds: specieIds, deletedCommonNameIds: commonIds };
    });
  } catch (e) {
    console.warn('deleteUnusedPendingLocalFamily error:', e);
    return { deleted: false, reason: 'not_found' };
  }
};

export const deleteUnusedPendingLocalSpecie = async ({ id }: { id: number }): Promise<DeletePendingResult> => {
  try {
    return await getDb().transaction(async (tx) => {
      const [sp] = await tx
        .select({ id: tb_especie.id_e, name: tb_especie.nombre_cientifico, estado: tb_especie.estado_validacion })
        .from(tb_especie).where(eq(tb_especie.id_e, id)).limit(1);
      if (!sp) return { deleted: false, reason: 'not_found' as const };
      if (sp.estado !== 'pendiente') return { deleted: false, reason: 'not_pending' as const };

      const commons = await tx
        .select({ id: tb_pseudonimo.id_ps, name: tb_pseudonimo.nombre_comun, estado: tb_pseudonimo.estado_validacion })
        .from(tb_pseudonimo).where(eq(tb_pseudonimo.idEspecie, id));
      const pendingCommons = commons.filter((c: any) => c.estado === 'pendiente');
      const commonIds = pendingCommons.map((c: any) => c.id);

      const inUse = await isTaxonomyInUseByTree(tx, {
        specieNames: [sp.name],
        commonNames: pendingCommons.map((c: any) => c.name),
      });
      if (inUse) return { deleted: false, reason: 'in_use' as const };

      if (commonIds.length) await tx.delete(tb_pseudonimo).where(inArray(tb_pseudonimo.id_ps, commonIds));
      await tx.delete(tb_especie).where(eq(tb_especie.id_e, id));

      return { deleted: true, deletedSpecieIds: [id], deletedCommonNameIds: commonIds };
    });
  } catch (e) {
    console.warn('deleteUnusedPendingLocalSpecie error:', e);
    return { deleted: false, reason: 'not_found' };
  }
};

export const deleteUnusedPendingLocalCommonName = async ({ id }: { id: number }): Promise<DeletePendingResult> => {
  try {
    return await getDb().transaction(async (tx) => {
      const [cn] = await tx
        .select({ id: tb_pseudonimo.id_ps, name: tb_pseudonimo.nombre_comun, estado: tb_pseudonimo.estado_validacion })
        .from(tb_pseudonimo).where(eq(tb_pseudonimo.id_ps, id)).limit(1);
      if (!cn) return { deleted: false, reason: 'not_found' as const };
      if (cn.estado !== 'pendiente') return { deleted: false, reason: 'not_pending' as const };

      const inUse = await isTaxonomyInUseByTree(tx, { commonNames: [cn.name] });
      if (inUse) return { deleted: false, reason: 'in_use' as const };

      await tx.delete(tb_pseudonimo).where(eq(tb_pseudonimo.id_ps, id));
      return { deleted: true, deletedCommonNameIds: [id] };
    });
  } catch (e) {
    console.warn('deleteUnusedPendingLocalCommonName error:', e);
    return { deleted: false, reason: 'not_found' };
  }
};

export const renamePendingLocalFamily = async ({ id, newName }: { id: number; newName: string }): Promise<RenamePendingResult> => {
  const trimmed = newName.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  try {
    return await getDb().transaction(async (tx) => {
      const [fam] = await tx.select({ name: tb_familia.nombre, estado: tb_familia.estado_validacion })
        .from(tb_familia).where(eq(tb_familia.id_f, id)).limit(1);
      if (!fam) return { ok: false, reason: 'not_found' as const };
      if (fam.estado !== 'pendiente') return { ok: false, reason: 'not_pending' as const };
      if (fam.name.trim().toLowerCase() === trimmed.toLowerCase()) return { ok: true };
      const dup = await tx.select({ id: tb_familia.id_f }).from(tb_familia)
        .where(and(eq(sql`lower(${tb_familia.nombre})`, trimmed.toLowerCase()), ne(tb_familia.id_f, id))).limit(1);
      if (dup.length) return { ok: false, reason: 'duplicate' as const };
      await tx.update(tb_familia).set({ nombre: trimmed }).where(eq(tb_familia.id_f, id));
      await tx.update(tb_arbol_local).set({ familia_nombre: trimmed })
        .where(eq(sql`lower(${tb_arbol_local.familia_nombre})`, fam.name.trim().toLowerCase()));
      return { ok: true };
    });
  } catch (e) {
    console.warn('renamePendingLocalFamily error:', e);
    return { ok: false, reason: 'not_found' };
  }
};

export const renamePendingLocalSpecie = async ({ id, newName }: { id: number; newName: string }): Promise<RenamePendingResult> => {
  const trimmed = newName.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  try {
    return await getDb().transaction(async (tx) => {
      const [sp] = await tx.select({ name: tb_especie.nombre_cientifico, estado: tb_especie.estado_validacion })
        .from(tb_especie).where(eq(tb_especie.id_e, id)).limit(1);
      if (!sp) return { ok: false, reason: 'not_found' as const };
      if (sp.estado !== 'pendiente') return { ok: false, reason: 'not_pending' as const };
      if (sp.name.trim().toLowerCase() === trimmed.toLowerCase()) return { ok: true };
      // nombre_cientifico es único GLOBAL.
      const dup = await tx.select({ id: tb_especie.id_e }).from(tb_especie)
        .where(and(eq(sql`lower(${tb_especie.nombre_cientifico})`, trimmed.toLowerCase()), ne(tb_especie.id_e, id))).limit(1);
      if (dup.length) return { ok: false, reason: 'duplicate' as const };
      await tx.update(tb_especie).set({ nombre_cientifico: trimmed }).where(eq(tb_especie.id_e, id));
      await tx.update(tb_arbol_local).set({ especie_nombre: trimmed })
        .where(eq(sql`lower(${tb_arbol_local.especie_nombre})`, sp.name.trim().toLowerCase()));
      return { ok: true };
    });
  } catch (e) {
    console.warn('renamePendingLocalSpecie error:', e);
    return { ok: false, reason: 'not_found' };
  }
};

export const renamePendingLocalCommonName = async ({ id, newName }: { id: number; newName: string }): Promise<RenamePendingResult> => {
  const trimmed = newName.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  try {
    return await getDb().transaction(async (tx) => {
      const [cn] = await tx.select({ name: tb_pseudonimo.nombre_comun, idEspecie: tb_pseudonimo.idEspecie, estado: tb_pseudonimo.estado_validacion })
        .from(tb_pseudonimo).where(eq(tb_pseudonimo.id_ps, id)).limit(1);
      if (!cn) return { ok: false, reason: 'not_found' as const };
      if (cn.estado !== 'pendiente') return { ok: false, reason: 'not_pending' as const };
      if (cn.name.trim().toLowerCase() === trimmed.toLowerCase()) return { ok: true };
      // nombre_comun es único por especie.
      const dup = await tx.select({ id: tb_pseudonimo.id_ps }).from(tb_pseudonimo)
        .where(and(
          eq(sql`lower(${tb_pseudonimo.nombre_comun})`, trimmed.toLowerCase()),
          eq(tb_pseudonimo.idEspecie, cn.idEspecie),
          ne(tb_pseudonimo.id_ps, id),
        )).limit(1);
      if (dup.length) return { ok: false, reason: 'duplicate' as const };
      await tx.update(tb_pseudonimo).set({ nombre_comun: trimmed }).where(eq(tb_pseudonimo.id_ps, id));
      await tx.update(tb_arbol_local).set({ nombre_comun: trimmed })
        .where(eq(sql`lower(${tb_arbol_local.nombre_comun})`, cn.name.trim().toLowerCase()));
      return { ok: true };
    });
  } catch (e) {
    console.warn('renamePendingLocalCommonName error:', e);
    return { ok: false, reason: 'not_found' };
  }
};

export const renamePendingLocalSite = async ({ id, newName }: { id: number; newName: string }): Promise<RenamePendingResult> => {
  const trimmed = newName.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  try {
    return await getDb().transaction(async (tx) => {
      const [site] = await tx.select({ name: tb_sitio.nombre, estado: tb_sitio.estado_validacion })
        .from(tb_sitio).where(eq(tb_sitio.id_s, id)).limit(1);
      if (!site) return { ok: false, reason: 'not_found' as const };
      if (site.estado !== 'pendiente') return { ok: false, reason: 'not_pending' as const };
      if (site.name.trim().toLowerCase() === trimmed.toLowerCase()) return { ok: true };
      const dup = await tx.select({ id: tb_sitio.id_s }).from(tb_sitio)
        .where(and(eq(sql`lower(${tb_sitio.nombre})`, trimmed.toLowerCase()), ne(tb_sitio.id_s, id))).limit(1);
      if (dup.length) return { ok: false, reason: 'duplicate' as const };
      await tx.update(tb_sitio).set({ nombre: trimmed }).where(eq(tb_sitio.id_s, id));
      await tx.update(tb_sitio_local).set({ nombre: trimmed })
        .where(eq(sql`lower(${tb_sitio_local.nombre})`, site.name.trim().toLowerCase()));
      return { ok: true };
    });
  } catch (e) {
    console.warn('renamePendingLocalSite error:', e);
    return { ok: false, reason: 'not_found' };
  }
};

export const getLocalAllSelectData = async (explicitTenantId?: number | null): Promise<SelectData> => {
  try {
    const [families, species, parishes, commonNames, sites, categories, metaFeatures] = await Promise.all([
      getLocalFamilies(),
      getLocalSpecies(),
      getLocalParishes(),
      getLocalCommonNames(),
      getLocalSites(explicitTenantId),
      getLocalCategories(),
      getLocalMetaFeatures(),
    ]);
    return { families, species, parishes, commonNames, sites, categories, metaFeatures };
  } catch (e) {
    console.error('Error fetching all local select data:', e);
    throw new Error('Error al cargar datos locales');
  }
};
