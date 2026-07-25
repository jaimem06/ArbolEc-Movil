import { getDb } from '../../../../../database/config';
import {
  tb_familia,
  tb_especie,
  tb_parroquia,
  tb_sitio,
  tb_categoria,
  tb_tipo_categoria,
  tb_pseudonimo,
  tb_meta_caracteristica,
  tb_tipo_zona,
  tb_tipo_sitio,
} from '../../../../../../db/schema';
import { eq, and, isNotNull, sql } from 'drizzle-orm';
import { Family, Specie, Parish, CommonName, Site, MetaFeature, Category, CategoryType, SelectData } from './selectService';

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

export const getLocalSites = async (): Promise<Site[]> => {
  try {
    const rows = await getDb().select().from(tb_sitio).where(eq(tb_sitio.habilitado, true));
    return rows.map(r => ({
      id: r.id_s,
      name: r.nombre,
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

export const insertLocalCommonName = async (
  name: string,
  specieId: number,
  estadoValidacion: 'pendiente' | 'verificado' = 'pendiente',
): Promise<void> => {
  try {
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
  } catch (e) {
    console.warn('insertLocalCommonName error:', e);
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

export const insertLocalSite = async (name: string): Promise<void> => {
  try {
    const existing = await getDb().select({ id: tb_sitio.id_s })
      .from(tb_sitio)
      .where(eq(tb_sitio.nombre, name.trim()));
    if (existing.length > 0) return;
    // Id reservado negativo: un sitio creado offline no debe colisionar con un id_s del servidor
    // en el proximo sync (SiteRepository hace upsert por id_s).
    const reservedId = await allocateReservedCatalogId(
      getDb() as any, sql<number | null>`MIN(${tb_sitio.id_s})`, tb_sitio,
    );
    await getDb().insert(tb_sitio).values({ id_s: reservedId, nombre: name.trim(), habilitado: true });
  } catch (e) {
    console.warn('insertLocalSite error:', e);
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
