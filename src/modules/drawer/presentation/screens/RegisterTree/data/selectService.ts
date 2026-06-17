import { API_CONFIG } from '../../../../../../config/apiConfig';
import { StorageService } from '@utils/storage';

// --- API responses (campos reales de la API)
interface FamilyResponse { id_f: number; nombre: string; habilitado?: any; estado_validacion?: string; }
interface SpecieResponse { id_e: number; nombre_cientifico: string; idFamilia: number; habilitado?: any; estado_validacion?: string; }
interface PseudonymApiItem { id_ps: number; nombre_comun: string; idEspecie: number; habilitado?: { type?: string; data?: number[] } | number | boolean | null; estado_validacion?: string; }
interface SiteResponse { id_s: number; nombre: string; tipo: string; acronimoSitio: string; seccion: string; idParroquia: number; estado_validacion?: string; }
interface CategoryResponse { id_ctg: number; nombre: string; habilitado?: any; }
interface CategoryTypeResponse { id_ctgT: number; key: string; descripcion: string; enum: string; habilitado?: any; }
interface MetaFeatureResponse { id_mc: number; key: string; nombre: string; tipo_dato: string; u_medida: string; habilitado?: any; }
// --- App models
export interface Family { id: number; name: string; estadoValidacion?: string; }
export interface Specie { id: number; scientificName: string; familyId: number; estadoValidacion?: string; }
export interface Parish { id: number; name: string; }
export interface CommonName { id: number; name: string; specieId: number; estadoValidacion?: string; }

export interface Category {
  id: number;
  name: string;
}

export interface CategoryType {
  id: number;
  key: string;
  description: string;
  enumValue: string;
}

export interface Site {
  id: number;
  name: string;
  type: string;
  acronym: string;
  section: string;
  parishId: number;
  estadoValidacion?: string;
}

export interface MetaFeature {
  id: number;
  key: string;
  name: string;
  dataType: string;
  measurementUnit: string;
  options: string[];
}

export interface SelectData {
  families: Family[];
  species: Specie[];
  parishes: Parish[];
  commonNames: CommonName[];
  sites: Site[];
  categories: Category[];
  metaFeatures: MetaFeature[];
}

const handleFetchError = (endpoint: string) => (error: any) => {
  console.error(`Error fetching ${endpoint}:`, error);
  throw new Error(`Error al cargar datos de ${endpoint}. Verifique su conexión.`);
};

const validateResponse = async (response: Response, endpoint: string) => {
  if (!response.ok) throw new Error(`Error ${response.status}: No se pudieron obtener los datos de ${endpoint}`);
  const data = await response.json();
  // Consola útil solo durante integración
  // console.log(`[${endpoint}]`, JSON.stringify(data).slice(0, 500));
  return data;
};

// Normaliza distintos tipos de "habilitado"
const isEnabled = (raw: PseudonymApiItem['habilitado']): boolean => {
  if (raw == null) return true;               // si no viene, asumimos habilitado
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw === 1;
  if (typeof raw === 'object' && Array.isArray(raw.data)) return raw.data[0] === 1;
  return true;
};

// ───────── Fetchers ─────────

export const fetchFamilies = async (): Promise<Family[]> => {
  try {
    const data = await validateResponse(await fetch(API_CONFIG.TAXONOMY.FAMILY), 'familias');
    if (!data.res || !Array.isArray(data.res)) throw new Error('Formato de respuesta inválido para familias');
    return data.res.map((f: FamilyResponse) => ({
      id: f.id_f,
      name: f.nombre,
      estadoValidacion: f.estado_validacion ?? 'verificado',
    }));
  } catch (e) { return handleFetchError('familias')(e); }
};

export const fetchSpecies = async (): Promise<Specie[]> => {
  try {
    const data = await validateResponse(await fetch(API_CONFIG.TAXONOMY.SPECIE), 'especies');
    if (!data.res || !Array.isArray(data.res)) throw new Error('Formato de respuesta inválido para especies');
    return data.res.map((s: SpecieResponse) => ({
      id: s.id_e,
      scientificName: s.nombre_cientifico,
      familyId: s.idFamilia,
      estadoValidacion: s.estado_validacion ?? 'verificado',
    }));
  } catch (e) { return handleFetchError('especies')(e); }
};

export const fetchCommonNames = async (): Promise<CommonName[]> => {
  try {
    const response = await fetch(API_CONFIG.TAXONOMY.PSEUDONYM, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });

    const data = await validateResponse(response, 'nombres comunes');

    // Puede venir en data.res (versión vieja) o data.pseudonym (actual)
    const raw: any[] = Array.isArray((data as any).res)
      ? (data as any).res
      : Array.isArray((data as any).pseudonym)
        ? (data as any).pseudonym
        : [];

    if (!Array.isArray(raw)) {
      throw new Error(`Formato de respuesta inválido para nombres comunes. Estructura recibida: ${JSON.stringify(data)}`);
    }

    // normaliza campos y filtra habilitado === 1
    const normalized = raw
      .map((x: any) => ({
        id: x.id_sn ?? x.id_ps,
        name: x.nombreComun ?? x.nombre_comun,
        specieId: x.id_especie ?? x.idEspecie,
        enabled: Array.isArray(x?.habilitado?.data) ? x.habilitado.data[0] : 1, // fallback si no viene
        estadoValidacion: (x.estado_validacion as string) ?? 'verificado',
      }))
      .filter((x) => x.enabled === 1 && x.id != null && x.name && x.specieId != null);

    return normalized.map(({ id, name, specieId, estadoValidacion }) => ({ id, name, specieId, estadoValidacion: estadoValidacion ?? 'verificado' }));
  } catch (e) {
    console.error('Full error in fetchCommonNames:', e);
    return handleFetchError('nombres comunes')(e);
  }
};

export const fetchSites = async (): Promise<Site[]> => {
  try {
    const tenantId = await StorageService.getSelectedTenantId();
    // Sin tenant activo no se piden sitios: /site sin filtro devolveria todos los tenants.
    if (tenantId == null) return [];

    const url = `${API_CONFIG.GEO.SITE}?tenantId=${tenantId}`;
    const data = await validateResponse(await fetch(url), 'sitios');
    if (!data.res || !Array.isArray(data.res)) throw new Error('Formato de respuesta inválido para sitios');
    return data.res.map((s: SiteResponse) => ({
      id: s.id_s,
      name: s.nombre,
      type: s.tipo,
      acronym: s.acronimoSitio,
      section: s.seccion,
      parishId: s.idParroquia,
      estadoValidacion: s.estado_validacion ?? 'verificado',
    }));
  } catch (e) { return handleFetchError('sitios')(e); }
};

export const fetchMetaFeatures = async (): Promise<MetaFeature[]> => {
  try {
    const data = await validateResponse(await fetch(API_CONFIG.METADATA.FEATURES), 'meta-features');
    if (!data.res || !Array.isArray(data.res)) throw new Error('Formato de respuesta inválido para meta-features');

    return data.res
      .filter((mf: MetaFeatureResponse) => isEnabled(mf.habilitado))
      .map((mf: MetaFeatureResponse) => ({
        id: mf.id_mc,
        key: mf.key,
        name: mf.nombre,
        dataType: mf.tipo_dato,
        measurementUnit: mf.u_medida,
        options: mf.u_medida ? mf.u_medida.split(',').map(opt => opt.trim()) : [],
      }));
  } catch (e) { return handleFetchError('meta-features')(e); }
};

export const fetchCategories = async (): Promise<Category[]> => {
  try {
    const data = await validateResponse(await fetch(API_CONFIG.METADATA.CATEGORIES), 'categorías');
    if (!data.res || !Array.isArray(data.res)) throw new Error('Formato de respuesta inválido para categorías');
    return data.res
      .filter((c: CategoryResponse) => isEnabled(c.habilitado))
      .map((c: CategoryResponse) => ({
        id: c.id_ctg,
        name: c.nombre,
      }));
  } catch (e) { return handleFetchError('categorías')(e); }
};

export const fetchCategoryTypes = async (categoryId: number): Promise<CategoryType[]> => {
  try {
    const data = await validateResponse(
      await fetch(API_CONFIG.METADATA.CATEGORY_TYPES_BY_CAT(categoryId)),
      `tipos de categoría ${categoryId}`
    );
    if (!data.res || !Array.isArray(data.res)) throw new Error('Formato de respuesta inválido para tipos de categoría');
    return data.res
      .filter((ct: CategoryTypeResponse) => isEnabled(ct.habilitado))
      .map((ct: CategoryTypeResponse) => ({
        id: ct.id_ctgT,
        key: ct.key,
        description: ct.descripcion,
        enumValue: ct.enum,
      }));
  } catch (e) { return handleFetchError(`tipos de categoría ${categoryId}`)(e); }
};

// Helper para agrupar opciones por key
export const groupCategoryTypesByKey = (types: CategoryType[]): Record<string, { description: string; options: string[] }> => {
  const grouped: Record<string, { description: string; options: string[] }> = {};

  types.forEach(type => {
    if (!grouped[type.key]) {
      grouped[type.key] = {
        description: type.description,
        options: []
      };
    }
    if (type.enumValue) {
      grouped[type.key].options.push(type.enumValue);
    }
  });

  return grouped;
};

// Helper para obtener opciones cuando enum es null (la descripción es la opción)
export const getCategoryOptionsFromDescriptions = (types: CategoryType[]): string[] => {
  return types
    .filter(type => !type.enumValue) // Solo los que tienen enum null
    .map(type => type.description);
};

// Helper para determinar si una categoría usa el patrón de múltiples campos o un solo select
export const hasMultipleFields = (types: CategoryType[]): boolean => {
  // Si alguno tiene enum, significa que usa el patrón de múltiples campos
  return types.some(type => type.enumValue !== null && type.enumValue !== '');
};

export interface CategoryData {
  isMultiField: boolean;
  data: Record<string, { description: string; options: string[] }> | string[];
}

/**
 * Construye la estructura que consumen StepPhytosanitary/StepRisks a partir de los tipos
 * de una categoría: agrupado por key (multi-campo) o lista de descripciones (select simple).
 */
export const buildCategoryData = (types: CategoryType[]): CategoryData => {
  const isMultiField = hasMultipleFields(types);
  return {
    isMultiField,
    data: isMultiField ? groupCategoryTypesByKey(types) : getCategoryOptionsFromDescriptions(types),
  };
};

// ───────── Helpers (cascadas) ─────────

export const getSpeciesByFamily = (species: Specie[], familyId?: number) =>
  !familyId ? [] : species.filter(sp => sp.familyId === familyId);

export const getCommonNamesBySpecie = (commons: CommonName[], specieId?: number) =>
  !specieId ? [] : commons.filter(cn => cn.specieId === specieId);

// ───────── Helpers (lookup inverso) ─────────

/**
 * Obtiene la familia a la que pertenece una especie
 * @param families - Lista de todas las familias
 * @param species - Lista de todas las especies
 * @param specieId - ID de la especie
 * @returns La familia correspondiente o undefined
 */
export const getFamilyBySpecie = (
  families: Family[],
  species: Specie[],
  specieId?: number
): Family | undefined => {
  if (!specieId) return undefined;
  const specie = species.find(s => s.id === specieId);
  if (!specie) return undefined;
  return families.find(f => f.id === specie.familyId);
};

/**
 * Obtiene la especie a la que pertenece un nombre común
 * @param species - Lista de todas las especies
 * @param commons - Lista de todos los nombres comunes
 * @param commonNameId - ID del nombre común
 * @returns La especie correspondiente o undefined
 */
export const getSpecieByCommonName = (
  species: Specie[],
  commons: CommonName[],
  commonNameId?: number
): Specie | undefined => {
  if (!commonNameId) return undefined;
  const commonName = commons.find(c => c.id === commonNameId);
  if (!commonName) return undefined;
  return species.find(s => s.id === commonName.specieId);
};

/**
 * Un id de catálogo "no confirmado por el servidor": no existe (aún no seleccionado) o es un
 * id reservado negativo (creado offline, sin sincronizar). Define cuándo el push debe
 * crear-o-encontrar por nombre en vez de confiar en el id local. [[Parte C]]
 */
export const isUnconfirmedCatalogId = (id?: number | null): boolean =>
  id == null || id < 0;

const normalizeName = (value?: string | null): string =>
  (value ?? '').trim().toLowerCase();

/**
 * Todas las especies asociadas a un nombre común (por TEXTO), porque un mismo nombre común
 * puede pertenecer a varias especies (varias filas de pseudónimo con distinto idEspecie).
 * Base de la desambiguación por chips cuando hay más de una candidata.
 */
export const getSpeciesByCommonNameText = (
  species: Specie[],
  commons: CommonName[],
  name?: string
): Specie[] => {
  const target = normalizeName(name);
  if (!target) return [];
  const specieIds = new Set(
    commons.filter(c => normalizeName(c.name) === target).map(c => c.specieId)
  );
  return species.filter(s => specieIds.has(s.id));
};

/**
 * Resuelve el id_ps exacto para un (nombre común, especie) ya elegidos, para fijar
 * nombreComunId tras desambiguar/autoseleccionar la especie.
 */
export const getCommonNameId = (
  commons: CommonName[],
  name?: string,
  specieId?: number
): number | undefined => {
  const target = normalizeName(name);
  if (!target || specieId == null) return undefined;
  return commons.find(c => c.specieId === specieId && normalizeName(c.name) === target)?.id;
};

/**
 * Obtiene todas las especies con su información de familia incluida
 * Útil para permitir selección de especie y autocompletar familia
 * @param species - Lista de todas las especies
 * @param families - Lista de todas las familias
 * @returns Lista de especies con familyName incluido
 */
export const getAllSpeciesWithFamilies = (
  species: Specie[],
  families: Family[]
): (Specie & { familyName: string })[] => {
  return species.map(s => ({
    ...s,
    familyName: families.find(f => f.id === s.familyId)?.name || ''
  }));
};

export const getSitesByParish = (sites: Site[], parishId?: number) =>
  !parishId ? [] : sites.filter(s => s.parishId === parishId);

export const getSitesByType = (sites: Site[], siteType?: string) =>
  !siteType ? [] : sites.filter(s => s.type === siteType);

export const getSitesByParishAndType = (sites: Site[], parishId?: number, siteType?: string) => {
  let filtered = sites;
  if (parishId) filtered = filtered.filter(s => s.parishId === parishId);
  if (siteType) filtered = filtered.filter(s => s.type === siteType);
  return filtered;
};

// Opciones únicas para la UI
export const uniqueSiteTypes = (sites: Site[]) =>
  Array.from(new Set(sites.map(s => s.type).filter(Boolean)));

export const uniqueSiteNames = (sites: Site[]) => Array.from(new Set(sites.map(s => s.name)));
export const uniqueSectionsBySites = (sites: Site[]) => Array.from(new Set(sites.map(s => s.section).filter(Boolean)));
export const uniqueAcronymsBySites = (sites: Site[]) => Array.from(new Set(sites.map(s => s.acronym).filter(Boolean)));

export const fetchAllSelectData = async (): Promise<SelectData> => {
  try {
    const [families, species, commonNames, sites, categories, metaFeatures] = await Promise.all([
      fetchFamilies(), fetchSpecies(), fetchCommonNames(), fetchSites(), fetchCategories(), fetchMetaFeatures(),
    ]);
    return { families, species, parishes: [], commonNames, sites, categories, metaFeatures };
  } catch (e) {
    console.error('Error fetching all select data:', e);
    throw new Error('Error al cargar los datos del formulario');
  }
};

// ───────── Create functions (Admin only) ─────────

interface CreateResponse {
  success: boolean;
  id?: number;
  message?: string;
}

/**
 * Crea una nueva familia en el servidor
 * @param name - Nombre de la familia
 * @param token - Token de autenticación del administrador
 * @returns Objeto con el resultado de la operación
 */
export const createFamily = async (name: string, token: string): Promise<CreateResponse> => {
  try {
    const response = await fetch(API_CONFIG.TAXONOMY.FAMILY_REGISTER, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ nombre: name }),
    });

    const textData = await response.text();
    let data;
    try {
      data = JSON.parse(textData);
    } catch (e) {
      if (!response.ok) {
        return { success: false, message: `Error ${response.status}: ${textData.slice(0, 100)}` };
      }
      throw new Error('Respuesta inválida del servidor (no es JSON)');
    }

    if (!response.ok) {
      return {
        success: false,
        message: data.message || 'Error al crear la familia',
      };
    }

    return {
      success: true,
      id: data.res?.id_f || data.id_f || data.id,
      message: 'Familia creada exitosamente',
    };
  } catch (error) {
    console.error('Error creating family:', error);
    return {
      success: false,
      message: 'Error de conexión al crear la familia',
    };
  }
};

/**
 * Crea una nueva especie en el servidor
 * @param scientificName - Nombre científico de la especie
 * @param familyId - ID de la familia a la que pertenece
 * @param token - Token de autenticación del administrador
 * @returns Objeto con el resultado de la operación
 */
export const createSpecie = async (scientificName: string, familyId: number, token: string): Promise<CreateResponse> => {
  try {
    const response = await fetch(API_CONFIG.TAXONOMY.SPECIE_REGISTER, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        nombreCientifico: scientificName,
        idFamilia: familyId,
      }),
    });

    const textData = await response.text();
    let data;
    try {
      data = JSON.parse(textData);
    } catch (e) {
      if (!response.ok) {
        return { success: false, message: `Error ${response.status}: ${textData.slice(0, 100)}` };
      }
      throw new Error('Respuesta inválida del servidor (no es JSON)');
    }

    if (!response.ok) {
      return {
        success: false,
        message: data.message || 'Error al crear la especie',
      };
    }

    return {
      success: true,
      id: data.res?.id_e || data.id_e || data.id,
      message: 'Especie creada exitosamente',
    };
  } catch (error) {
    console.error('Error creating specie:', error);
    return {
      success: false,
      message: 'Error de conexión al crear la especie',
    };
  }
};

/**
 * Crea un nuevo nombre común (pseudónimo) en el servidor
 * @param commonName - Nombre común
 * @param scientificName - Nombre científico de la especie (requerido por el backend para lookup)
 * @param token - Token de autenticación
 * @returns Objeto con el resultado de la operación
 */
export const createCommonName = async (commonName: string, scientificName: string, token: string): Promise<CreateResponse> => {
  try {
    const response = await fetch(API_CONFIG.TAXONOMY.PSEUDONYM_REGISTER, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        nombreComun: commonName,
        nombreCientifico: scientificName,
      }),
    });

    const textData = await response.text();
    let data;
    try {
      data = JSON.parse(textData);
    } catch (e) {
      if (!response.ok) {
        return { success: false, message: `Error ${response.status}: ${textData.slice(0, 100)}` };
      }
      throw new Error('Respuesta inválida del servidor (no es JSON)');
    }

    if (!response.ok) {
      return {
        success: false,
        message: data.message || 'Error al crear el nombre común',
      };
    }

    return {
      success: true,
      id: data.action?.id || data.res?.id_ps || data.id_ps || data.id,
      message: data.action?.message || 'Nombre común creado exitosamente',
    };
  } catch (error) {
    console.error('Error creating common name:', error);
    return {
      success: false,
      message: 'Error de conexión al crear el nombre común',
    };
  }
};

/**
 * Crea un nuevo sitio en el servidor
 * @param name - Nombre del sitio
 * @param acronym - Acrónimo del sitio (e.g. "GPS", "PQ.S1")
 * @param section - Código de sección (e.g. "S1")
 * @param token - Token de autenticación del usuario
 * @returns Objeto con el resultado de la operación
 */
export const createSite = async (
  name: string,
  acronym: string = 'GPS',
  section: string = 'S1',
  token: string,
  tenantId?: number,
  idTipoZona: number = 1,
  idTipoSitio: number = 5,
): Promise<CreateResponse> => {
  try {
    const resolvedTenantId =
      typeof tenantId === 'number' && Number.isFinite(tenantId) && tenantId > 0
        ? tenantId
        : undefined;

    const response = await fetch(API_CONFIG.GEO.SITE_REGISTER, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        sitio: name,
        acronimoSitio: acronym,
        seccion: section,
        ...(resolvedTenantId ? { tenantId: resolvedTenantId } : {}),
        idTipoZona,
        idTipoSitio,
      }),
    });

    const textData = await response.text();
    let data;
    try {
      data = JSON.parse(textData);
    } catch (e) {
      if (!response.ok) {
        return { success: false, message: `Error ${response.status}: ${textData.slice(0, 100)}` };
      }
      throw new Error('Respuesta inválida del servidor (no es JSON)');
    }

    if (!response.ok) {
      return {
        success: false,
        message: data.message || 'Error al crear el sitio',
      };
    }

    return {
      success: true,
      id: data.action?.idSitio || data.res?.id_s || data.id_s || data.id,
      message: data.action?.message || 'Sitio creado exitosamente',
    };
  } catch (error) {
    console.error('Error creating site:', error);
    return {
      success: false,
      message: 'Error de conexión al crear el sitio',
    };
  }
};

/**
 * Actualiza un sitio existente para agregar/modificar la sección
 * @param siteId - ID del sitio a actualizar
 * @param section - Nueva sección
 * @param token - Token de autenticación del usuario
 * @returns Objeto con el resultado de la operación
 */
export const updateSiteSection = async (siteId: number, section: string, token: string): Promise<CreateResponse> => {
  try {
    const response = await fetch(API_CONFIG.GEO.SITE_UPDATE(siteId), {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ seccion: section }),
    });

    const textData = await response.text();
    let data;
    try {
      data = JSON.parse(textData);
    } catch (e) {
      if (!response.ok) {
        return { success: false, message: `Error ${response.status}: ${textData.slice(0, 100)}` };
      }
      throw new Error('Respuesta inválida del servidor (no es JSON)');
    }

    if (!response.ok) {
      return {
        success: false,
        message: data.message || 'Error al actualizar la sección',
      };
    }

    return {
      success: true,
      message: 'Sección actualizada exitosamente',
    };
  } catch (error) {
    console.error('Error updating site section:', error);
    return {
      success: false,
      message: 'Error de conexión al actualizar la sección',
    };
  }
};
