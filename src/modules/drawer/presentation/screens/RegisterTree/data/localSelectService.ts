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
import { eq, and, isNotNull, sql, inArray, or, ne } from 'drizzle-orm';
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
      .select({
        id_s: tb_sitio.id_s,
        nombre: tb_sitio.nombre,
        estadoValidacion: tb_sitio.estado_validacion,
      })
      .from(tb_sitio)
      .innerJoin(tb_sitio_tenant, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
      .where(and(
        eq(tb_sitio.habilitado, true),
        eq(tb_sitio_tenant.tenantId, tenantId),
        eq(tb_sitio_tenant.habilitado, true),
      ));

    // Deduplicar por nombre normalizado: el JOIN repite un sitio con varios acronimos, y pueden
    // coexistir id_s local (negativo, 'pendiente') y remoto ('verificado') con el mismo nombre.
    // Gana el VERIFICADO y, a igualdad, el id positivo: el id reservado negativo es siempre el
    // menor, asi que el criterio anterior (menor id) dejaba la fila fantasma local como canonica
    // para siempre y el catalogo nunca convergia a la fila del servidor.
    type SiteRow = { id: number; name: string; estadoValidacion: string | null };
    const isVerified = (r: SiteRow) => (r.estadoValidacion ?? 'verificado') === 'verificado';
    const byName = new Map<string, SiteRow>();
    for (const r of rows) {
      const candidate: SiteRow = { id: r.id_s, name: r.nombre, estadoValidacion: r.estadoValidacion };
      const key = r.nombre.trim().toLowerCase();
      const existing = byName.get(key);
      const wins =
        !existing ||
        (isVerified(candidate) && !isVerified(existing)) ||
        (isVerified(candidate) === isVerified(existing) &&
          ((candidate.id > 0 && existing.id < 0) ||
            (Math.sign(candidate.id) === Math.sign(existing.id) && candidate.id < existing.id)));
      if (wins) byName.set(key, candidate);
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

// --- Editar/eliminar catalogos LOCALES (ventana de correccion antes del push) ---
//
// Criterio de "local": id NEGATIVO, el mismo que usa `isUnconfirmedCatalogId`. No se usa
// `estado_validacion` porque un admin que crea taxonomia offline la marca 'verificado' y aun asi
// vive solo en el dispositivo (id reservado negativo); filtrar por estado la volveria ineditable.
// Todo lo que vino del servidor tiene id positivo y queda protegido.

export type DeletePendingResult = {
  deleted: boolean;
  reason?: 'not_found' | 'not_local' | 'in_use';
  deletedSpecieIds?: number[];
  deletedCommonNameIds?: number[];
};

export type RenamePendingResult = {
  ok: boolean;
  reason?: 'not_found' | 'not_local' | 'duplicate' | 'empty';
};

const isLocalCatalogId = (id: number): boolean => id < 0;

const lowerNameSet = (names: (string | null)[]): string[] =>
  Array.from(new Set(names.map(n => (n ?? '').trim().toLowerCase()).filter(Boolean)));

/**
 * ¿Algun arbol local (borrador o pendiente de envio) referencia estos nombres? Los borradores
 * guardan la taxonomia por TEXTO (familia_nombre / especie_nombre / nombre_comun), no por id, asi
 * que borrar el catalogo dejaria el borrador apuntando a un nombre inexistente.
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

/** Elimina una familia local y, en cascada, sus especies y nombres comunes locales. */
export const deleteLocalFamily = async ({ id }: { id: number }): Promise<DeletePendingResult> => {
  if (!isLocalCatalogId(id)) return { deleted: false, reason: 'not_local' };
  try {
    return await getDb().transaction(async (tx) => {
      const [fam] = await tx
        .select({ id: tb_familia.id_f, name: tb_familia.nombre })
        .from(tb_familia).where(eq(tb_familia.id_f, id)).limit(1);
      if (!fam) return { deleted: false, reason: 'not_found' as const };

      const species = await tx
        .select({ id: tb_especie.id_e, name: tb_especie.nombre_cientifico })
        .from(tb_especie).where(eq(tb_especie.idFamilia, id));
      const localSpecies = species.filter((s: any) => isLocalCatalogId(s.id));
      const specieIds = localSpecies.map((s: any) => s.id);

      const commons = specieIds.length
        ? await tx.select({ id: tb_pseudonimo.id_ps, name: tb_pseudonimo.nombre_comun })
            .from(tb_pseudonimo).where(inArray(tb_pseudonimo.idEspecie, specieIds))
        : [];
      const localCommons = commons.filter((c: any) => isLocalCatalogId(c.id));
      const commonIds = localCommons.map((c: any) => c.id);

      // Si quedan especies del servidor colgando de esta familia, borrarla romperia su FK.
      if (species.length !== localSpecies.length) return { deleted: false, reason: 'in_use' as const };

      const inUse = await isTaxonomyInUseByTree(tx, {
        familyNames: [fam.name],
        specieNames: localSpecies.map((s: any) => s.name),
        commonNames: localCommons.map((c: any) => c.name),
      });
      if (inUse) return { deleted: false, reason: 'in_use' as const };

      if (commonIds.length) await tx.delete(tb_pseudonimo).where(inArray(tb_pseudonimo.id_ps, commonIds));
      if (specieIds.length) await tx.delete(tb_especie).where(inArray(tb_especie.id_e, specieIds));
      await tx.delete(tb_familia).where(eq(tb_familia.id_f, id));

      return { deleted: true, deletedSpecieIds: specieIds, deletedCommonNameIds: commonIds };
    });
  } catch (e) {
    console.warn('deleteLocalFamily error:', e);
    return { deleted: false, reason: 'not_found' };
  }
};

/** Elimina una especie local y, en cascada, sus nombres comunes locales. */
export const deleteLocalSpecie = async ({ id }: { id: number }): Promise<DeletePendingResult> => {
  if (!isLocalCatalogId(id)) return { deleted: false, reason: 'not_local' };
  try {
    return await getDb().transaction(async (tx) => {
      const [sp] = await tx
        .select({ id: tb_especie.id_e, name: tb_especie.nombre_cientifico })
        .from(tb_especie).where(eq(tb_especie.id_e, id)).limit(1);
      if (!sp) return { deleted: false, reason: 'not_found' as const };

      const commons = await tx
        .select({ id: tb_pseudonimo.id_ps, name: tb_pseudonimo.nombre_comun })
        .from(tb_pseudonimo).where(eq(tb_pseudonimo.idEspecie, id));
      const localCommons = commons.filter((c: any) => isLocalCatalogId(c.id));
      if (commons.length !== localCommons.length) return { deleted: false, reason: 'in_use' as const };
      const commonIds = localCommons.map((c: any) => c.id);

      const inUse = await isTaxonomyInUseByTree(tx, {
        specieNames: [sp.name],
        commonNames: localCommons.map((c: any) => c.name),
      });
      if (inUse) return { deleted: false, reason: 'in_use' as const };

      if (commonIds.length) await tx.delete(tb_pseudonimo).where(inArray(tb_pseudonimo.id_ps, commonIds));
      await tx.delete(tb_especie).where(eq(tb_especie.id_e, id));

      return { deleted: true, deletedSpecieIds: [id], deletedCommonNameIds: commonIds };
    });
  } catch (e) {
    console.warn('deleteLocalSpecie error:', e);
    return { deleted: false, reason: 'not_found' };
  }
};

export const deleteLocalCommonName = async ({ id }: { id: number }): Promise<DeletePendingResult> => {
  if (!isLocalCatalogId(id)) return { deleted: false, reason: 'not_local' };
  try {
    return await getDb().transaction(async (tx) => {
      const [cn] = await tx
        .select({ id: tb_pseudonimo.id_ps, name: tb_pseudonimo.nombre_comun })
        .from(tb_pseudonimo).where(eq(tb_pseudonimo.id_ps, id)).limit(1);
      if (!cn) return { deleted: false, reason: 'not_found' as const };

      const inUse = await isTaxonomyInUseByTree(tx, { commonNames: [cn.name] });
      if (inUse) return { deleted: false, reason: 'in_use' as const };

      await tx.delete(tb_pseudonimo).where(eq(tb_pseudonimo.id_ps, id));
      return { deleted: true, deletedCommonNameIds: [id] };
    });
  } catch (e) {
    console.warn('deleteLocalCommonName error:', e);
    return { deleted: false, reason: 'not_found' };
  }
};

/** Elimina un sitio local y su vinculo con el tenant. Los borradores lo referencian por idSitio. */
export const deleteLocalSite = async ({ id }: { id: number }): Promise<DeletePendingResult> => {
  if (!isLocalCatalogId(id)) return { deleted: false, reason: 'not_local' };
  try {
    return await getDb().transaction(async (tx) => {
      const [site] = await tx.select({ id: tb_sitio.id_s, name: tb_sitio.nombre })
        .from(tb_sitio).where(eq(tb_sitio.id_s, id)).limit(1);
      if (!site) return { deleted: false, reason: 'not_found' as const };

      // Guard "en uso" en el espacio de ids CORRECTO: tb_arbol_local.idSitio guarda ids de
      // tb_sitio_local (el snapshot por árbol), NO de tb_sitio — comparar contra `id` directamente
      // cruzaba dos espacios de ids y el guard no disparaba jamás. Se resuelve por NOMBRE: los
      // snapshots de borrador llevan el nombre del sitio.
      const usedByName = await tx.select({ id: tb_arbol_local.idInterno })
        .from(tb_arbol_local)
        .innerJoin(tb_sitio_local, eq(tb_arbol_local.idSitio, tb_sitio_local.id_s))
        .where(eq(sql`lower(${tb_sitio_local.nombre})`, site.name.trim().toLowerCase()))
        .limit(1);
      if (usedByName.length) return { deleted: false, reason: 'in_use' as const };
      // Conservar además el check directo, por si algún flujo llegara a escribir ids de tb_sitio.
      const used = await tx.select({ id: tb_arbol_local.idInterno })
        .from(tb_arbol_local).where(eq(tb_arbol_local.idSitio, id)).limit(1);
      if (used.length) return { deleted: false, reason: 'in_use' as const };

      // El vinculo primero: tb_sitio_tenant.idSitio referencia tb_sitio.id_s.
      await tx.delete(tb_sitio_tenant).where(eq(tb_sitio_tenant.idSitio, id));
      await tx.delete(tb_sitio).where(eq(tb_sitio.id_s, id));
      return { deleted: true };
    });
  } catch (e) {
    console.warn('deleteLocalSite error:', e);
    return { deleted: false, reason: 'not_found' };
  }
};

export const renameLocalFamily = async ({ id, newName }: { id: number; newName: string }): Promise<RenamePendingResult> => {
  const trimmed = newName.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  if (!isLocalCatalogId(id)) return { ok: false, reason: 'not_local' };
  try {
    return await getDb().transaction(async (tx) => {
      const [fam] = await tx.select({ name: tb_familia.nombre })
        .from(tb_familia).where(eq(tb_familia.id_f, id)).limit(1);
      if (!fam) return { ok: false, reason: 'not_found' as const };
      if (fam.name.trim().toLowerCase() === trimmed.toLowerCase()) return { ok: true };

      const dup = await tx.select({ id: tb_familia.id_f }).from(tb_familia)
        .where(and(eq(sql`lower(${tb_familia.nombre})`, trimmed.toLowerCase()), ne(tb_familia.id_f, id))).limit(1);
      if (dup.length) return { ok: false, reason: 'duplicate' as const };

      await tx.update(tb_familia).set({ nombre: trimmed }).where(eq(tb_familia.id_f, id));
      // El snapshot del borrador guarda el nombre, no el id: sin esto el borrador seguiria
      // mostrando (y enviando) el nombre viejo.
      await tx.update(tb_arbol_local).set({ familia_nombre: trimmed })
        .where(eq(sql`lower(${tb_arbol_local.familia_nombre})`, fam.name.trim().toLowerCase()));
      return { ok: true };
    });
  } catch (e) {
    console.warn('renameLocalFamily error:', e);
    return { ok: false, reason: 'not_found' };
  }
};

export const renameLocalSpecie = async ({ id, newName }: { id: number; newName: string }): Promise<RenamePendingResult> => {
  const trimmed = newName.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  if (!isLocalCatalogId(id)) return { ok: false, reason: 'not_local' };
  try {
    return await getDb().transaction(async (tx) => {
      const [sp] = await tx.select({ name: tb_especie.nombre_cientifico })
        .from(tb_especie).where(eq(tb_especie.id_e, id)).limit(1);
      if (!sp) return { ok: false, reason: 'not_found' as const };
      if (sp.name.trim().toLowerCase() === trimmed.toLowerCase()) return { ok: true };

      // nombre_cientifico es unico GLOBAL (indice unico en el servidor y en el espejo local).
      const dup = await tx.select({ id: tb_especie.id_e }).from(tb_especie)
        .where(and(eq(sql`lower(${tb_especie.nombre_cientifico})`, trimmed.toLowerCase()), ne(tb_especie.id_e, id))).limit(1);
      if (dup.length) return { ok: false, reason: 'duplicate' as const };

      await tx.update(tb_especie).set({ nombre_cientifico: trimmed }).where(eq(tb_especie.id_e, id));
      await tx.update(tb_arbol_local).set({ especie_nombre: trimmed })
        .where(eq(sql`lower(${tb_arbol_local.especie_nombre})`, sp.name.trim().toLowerCase()));
      return { ok: true };
    });
  } catch (e) {
    console.warn('renameLocalSpecie error:', e);
    return { ok: false, reason: 'not_found' };
  }
};

export const renameLocalCommonName = async ({ id, newName }: { id: number; newName: string }): Promise<RenamePendingResult> => {
  const trimmed = newName.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  if (!isLocalCatalogId(id)) return { ok: false, reason: 'not_local' };
  try {
    return await getDb().transaction(async (tx) => {
      const [cn] = await tx.select({ name: tb_pseudonimo.nombre_comun, idEspecie: tb_pseudonimo.idEspecie })
        .from(tb_pseudonimo).where(eq(tb_pseudonimo.id_ps, id)).limit(1);
      if (!cn) return { ok: false, reason: 'not_found' as const };
      if (cn.name.trim().toLowerCase() === trimmed.toLowerCase()) return { ok: true };

      // nombre_comun es unico POR ESPECIE (un mismo nombre puede repetirse en otras especies).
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
    console.warn('renameLocalCommonName error:', e);
    return { ok: false, reason: 'not_found' };
  }
};

export const renameLocalSite = async ({ id, newName }: { id: number; newName: string }): Promise<RenamePendingResult> => {
  const trimmed = newName.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  if (!isLocalCatalogId(id)) return { ok: false, reason: 'not_local' };
  try {
    return await getDb().transaction(async (tx) => {
      const [site] = await tx.select({ name: tb_sitio.nombre })
        .from(tb_sitio).where(eq(tb_sitio.id_s, id)).limit(1);
      if (!site) return { ok: false, reason: 'not_found' as const };
      if (site.name.trim().toLowerCase() === trimmed.toLowerCase()) return { ok: true };

      const dup = await tx.select({ id: tb_sitio.id_s }).from(tb_sitio)
        .where(and(eq(sql`lower(${tb_sitio.nombre})`, trimmed.toLowerCase()), ne(tb_sitio.id_s, id))).limit(1);
      if (dup.length) return { ok: false, reason: 'duplicate' as const };

      await tx.update(tb_sitio).set({ nombre: trimmed }).where(eq(tb_sitio.id_s, id));
      // Espejo del sitio en el borrador (tb_sitio_local guarda el nombre por arbol).
      await tx.update(tb_sitio_local).set({ nombre: trimmed })
        .where(eq(sql`lower(${tb_sitio_local.nombre})`, site.name.trim().toLowerCase()));
      return { ok: true };
    });
  } catch (e) {
    console.warn('renameLocalSite error:', e);
    return { ok: false, reason: 'not_found' };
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
  opts?: { remoteSiteId?: number; acronimoSitio?: string; estadoValidacion?: 'pendiente' | 'verificado' },
): Promise<number | undefined> => {
  const trimmed = name.trim();
  const acronimoSitio = opts?.acronimoSitio ?? DEFAULT_SITE_ACRONYM;
  // Un sitio sembrado con id remoto YA existe en el servidor → 'verificado'. Uno local-only
  // nace 'pendiente' (salvo override admin): sin esto el default del schema ('verificado')
  // volvía indistinguible un sitio sin pushear de uno sincronizado.
  const estadoValidacion = opts?.estadoValidacion ?? (opts?.remoteSiteId != null ? 'verificado' : 'pendiente');
  try {
    return await getDb().transaction(async (tx) => {
      let siteId: number;

      if (opts?.remoteSiteId != null) {
        // Con red: sembrar tb_sitio con el id remoto, que manda sobre cualquier id local.
        siteId = opts.remoteSiteId;
        await tx.insert(tb_sitio)
          .values({ id_s: siteId, nombre: trimmed, habilitado: true, estado_validacion: 'verificado' })
          .onConflictDoUpdate({
            target: tb_sitio.id_s,
            set: { nombre: trimmed, habilitado: true, estado_validacion: 'verificado' },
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
          await tx.insert(tb_sitio).values({ id_s: siteId, nombre: trimmed, habilitado: true, estado_validacion: estadoValidacion });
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
 * Promueve el sitio local a 'verificado' tras un push exitoso: el servidor ya lo creó (via
 * register-complete), asi que la fila local deja de ser "pendiente". El proximo full sync ancla
 * el id remoto; mientras tanto el badge "Nuevo" desaparece y el dedupe del selector converge.
 */
export const markLocalSiteVerifiedByName = async (name: string): Promise<void> => {
  const trimmed = (name ?? '').trim();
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
