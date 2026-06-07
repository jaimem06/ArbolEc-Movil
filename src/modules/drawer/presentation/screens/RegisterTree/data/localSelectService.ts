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
import { eq, and, isNotNull } from 'drizzle-orm';
import { StorageService } from '@utils/storage';
import { Family, Specie, Parish, CommonName, Site, MetaFeature, Category, CategoryType, SelectData } from './selectService';

// Defaults para el vínculo sitio↔tenant creado offline (alineados con createSite)
const DEFAULT_SITE_ACRONYM = 'GPS';
const DEFAULT_SITE_ZONE_TYPE = 1;
const DEFAULT_SITE_PLACE_TYPE = 5;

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
    const tenantId = await StorageService.getSelectedTenantId();
    // Sin tenant activo no se opera con sitios: evita fuga de otros tenants.
    if (tenantId == null) return [];

    // Solo sitios vinculados al tenant activo via tb_sitio_tenant.
    const rows = await getDb()
      .select({ id_s: tb_sitio.id_s, nombre: tb_sitio.nombre })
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

export const insertLocalFamily = async (
  name: string,
  estadoValidacion: 'pendiente' | 'verificado' = 'pendiente',
): Promise<number | undefined> => {
  try {
    const existing = await getDb().select({ id: tb_familia.id_f })
      .from(tb_familia)
      .where(eq(tb_familia.nombre, name.trim()));
    if (existing.length > 0) return existing[0].id;
    const result = await getDb().insert(tb_familia).values({
      nombre: name.trim(),
      habilitado: true,
      estado_validacion: estadoValidacion,
    });
    return result.lastInsertRowId as number | undefined;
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
    const result = await getDb().insert(tb_especie).values({
      nombre_cientifico: name.trim(),
      idFamilia: familyId,
      habilitado: true,
      estado_validacion: estadoValidacion,
    });
    return result.lastInsertRowId as number | undefined;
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
    await getDb().insert(tb_pseudonimo).values({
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
  opts?: { remoteSiteId?: number; acronimoSitio?: string },
): Promise<number | undefined> => {
  const trimmed = name.trim();
  const acronimoSitio = opts?.acronimoSitio ?? DEFAULT_SITE_ACRONYM;
  try {
    return await getDb().transaction(async (tx) => {
      let siteId: number;

      if (opts?.remoteSiteId != null) {
        // Sembrar tb_sitio con el id remoto (fuente de verdad).
        siteId = opts.remoteSiteId;
        await tx.insert(tb_sitio)
          .values({ id_s: siteId, nombre: trimmed, habilitado: true })
          .onConflictDoUpdate({
            target: tb_sitio.id_s,
            set: { nombre: trimmed, habilitado: true },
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
        } else {
          const result = await tx.insert(tb_sitio).values({ nombre: trimmed, habilitado: true });
          siteId = result.lastInsertRowId as number;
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
