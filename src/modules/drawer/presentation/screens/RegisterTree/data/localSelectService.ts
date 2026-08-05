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
} from '../../../../../../db/schema';
import { eq, and, isNotNull, sql } from 'drizzle-orm';
import { StorageService } from '@utils/storage';
import { Family, Specie, Parish, CommonName, Site, MetaFeature, Category, CategoryType, SelectData } from './selectService';
import { DEFAULT_ZONE_TYPE_ID, DEFAULT_SITE_TYPE_ID, DEFAULT_SITE_ACRONYM } from './registerService';

/**
 * Sonda de salud de la DB local: lee 1 fila de tb_familia. Lanza si SQLite/schema es ilegible.
 * El RegisterCatalogsProvider la usa para distinguir "DB rota" de "sin datos" (gate de tenant).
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

/**
 * Sitios del tenant ACTIVO. El vinculo vive en tb_sitio_tenant (lo puebla el sync via
 * SiteTenantRepository, dependencia transitiva de `trees`). Sin tenant activo devuelve vacio:
 * listar tb_sitio entero filtraria sitios de otros tenants hacia el formulario.
 */
export const getLocalSites = async (): Promise<Site[]> => {
  try {
    const tenantId = await StorageService.getSelectedTenantId();
    if (tenantId == null) return [];

    const rows = await getDb()
      .select({ id_s: tb_sitio.id_s, nombre: tb_sitio.nombre })
      .from(tb_sitio)
      .innerJoin(tb_sitio_tenant, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
      .where(and(
        eq(tb_sitio.habilitado, true),
        eq(tb_sitio_tenant.tenantId, tenantId),
        eq(tb_sitio_tenant.habilitado, true),
      ));

    // Deduplicar por nombre normalizado: el JOIN repite un sitio con varios acronimos, y pueden
    // coexistir id_s local (negativo) y remoto con el mismo nombre. El formulario resuelve el
    // sitio por nombre, asi que se conserva la fila estable (menor id_s).
    const byName = new Map<string, { id: number; name: string }>();
    for (const r of rows) {
      const key = r.nombre.trim().toLowerCase();
      const existing = byName.get(key);
      if (!existing || r.id_s < existing.id) {
        byName.set(key, { id: r.id_s, name: r.nombre });
      }
    }

    return Array.from(byName.values()).map(r => ({
      id: r.id,
      name: r.name,
      type: '',
      acronym: '',
      section: '',
      parishId: 0,
    }));
  } catch (e) {
    console.error('Error fetching local sites:', e);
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
 * Reserva un id negativo unico para una fila de catalogo creada offline.
 * Los ids del servidor son positivos, asi que un id negativo nunca colisiona con el
 * `onConflictDoUpdate(target: id)` de los repos de sync (no se sobrescriben entre si).
 * Monotonicamente decreciente: min(existente, 0) - 1.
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

/** Normaliza para comparar nombres ignorando tildes y mayusculas (NFD). */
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

    // Anti-duplicado por especie ignorando tildes/mayusculas: sin esto, "Guayacan" y "Guayacán"
    // conviven como dos pseudonimos y el push crea dos filas en el servidor. Devuelve el existente.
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
  } catch (e: any) {
    if (!String(e).includes('java.lang.NullPointerException')) {
      console.error('Error fetching local zone types:', e);
    }
    return [];
  }
};

export const getLocalSiteTypes = async (): Promise<{ id: number; nombre: string }[]> => {
  try {
    const rows = await getDb().select().from(tb_tipo_sitio).where(eq(tb_tipo_sitio.habilitado, true));
    return rows.map(r => ({ id: r.id_ts, nombre: r.nombre }));
  } catch (e: any) {
    if (!String(e).includes('java.lang.NullPointerException')) {
      console.error('Error fetching local site types:', e);
    }
    return [];
  }
};

/**
 * Inserta/asegura un sitio local y su vinculo con el tenant activo, para que un sitio creado en
 * campo aparezca de inmediato en el selector (que ahora filtra por tb_sitio_tenant).
 * @param name Nombre del sitio
 * @param tenantId Tenant activo al que se vincula
 * @param opts.remoteSiteId id_s devuelto por createSite cuando hubo red (fuente de verdad)
 * @param opts.acronimoSitio acronimo del vinculo (default el mismo que usa createSite)
 * @returns id_s resuelto, o undefined si fallo
 */
export const insertLocalSite = async (
  name: string,
  tenantId: number,
  opts?: { remoteSiteId?: number; acronimoSitio?: string },
): Promise<number | undefined> => {
  const trimmed = name.trim();
  const acronimoSitio = opts?.acronimoSitio ?? DEFAULT_SITE_ACRONYM;
  try {
    return await getDb().transaction(async (tx) => {
      let siteId: number;

      if (opts?.remoteSiteId != null) {
        // Con red: sembrar tb_sitio con el id remoto, que manda sobre cualquier id local.
        siteId = opts.remoteSiteId;
        await tx.insert(tb_sitio)
          .values({ id_s: siteId, nombre: trimmed, habilitado: true })
          .onConflictDoUpdate({
            target: tb_sitio.id_s,
            set: { nombre: trimmed, habilitado: true },
          });

        // Repuntar al id remoto los vinculos de una fila local previa del mismo nombre, para no
        // dejar el sitio duplicado (uno con id reservado negativo y otro con el id del servidor).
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
        // Offline total: reusar la fila por nombre o crear una con id reservado negativo, que
        // nunca colisiona con el `onConflictDoUpdate(target: id_s)` del SiteRepository al sincronizar.
        const existing = await tx.select({ id: tb_sitio.id_s })
          .from(tb_sitio)
          .where(eq(tb_sitio.nombre, trimmed));
        if (existing.length > 0) {
          siteId = existing[0].id;
        } else {
          siteId = await allocateReservedCatalogId(
            tx as any, sql<number | null>`MIN(${tb_sitio.id_s})`, tb_sitio,
          );
          await tx.insert(tb_sitio).values({ id_s: siteId, nombre: trimmed, habilitado: true });
        }
      }

      // Asegurar vinculo activo (idSitio, tenantId). El schema local no tiene unique en ese par,
      // asi que se comprueba antes de insertar.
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
          idTipoZona: DEFAULT_ZONE_TYPE_ID,
          idTipoSitio: DEFAULT_SITE_TYPE_ID,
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
 * servidor (válido); 'pendiente' ⇒ id local, hay que crear por nombre.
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

export const getLocalAllSelectData = async (): Promise<SelectData> => {
  try {
    const [families, species, parishes, commonNames, sites, categories, metaFeatures] = await Promise.all([
      getLocalFamilies(),
      getLocalSpecies(),
      getLocalParishes(),
      getLocalCommonNames(),
      getLocalSites(),
      getLocalCategories(),
      getLocalMetaFeatures(),
    ]);
    return { families, species, parishes, commonNames, sites, categories, metaFeatures };
  } catch (e) {
    console.error('Error fetching all local select data:', e);
    throw new Error('Error al cargar datos locales');
  }
};
