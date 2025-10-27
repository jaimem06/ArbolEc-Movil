import { BASE_URL } from '@env';

// --- API responses (campos reales de la API)
interface FamilyResponse { id_f: number; nombre: string; habilitado?: any; }
interface SpecieResponse { id_e: number; nombre_cientifico: string; idFamilia: number; habilitado?: any; }
interface ParishResponse { id_pa: number; nombre: string; idCanton?: number; tipo?: string; habilitado?: any; }
interface CategoryResponse {
  id_ctg: number;
  nombre: string;
  habilitado?: any;
}
interface CategoryTypeResponse {
  id_ctgT: number;
  key: string;
  descripcion: string;
  enum: string;
  habilitado?: any;
}

interface PseudonymApiItem {
  id_ps: number;
  nombre_comun: string;
  idEspecie: number;
  habilitado?: { type?: string; data?: number[] } | number | boolean | null;
}

interface SiteResponse {
  id_s: number;
  nombre: string;
  tipo: string;
  acronimoSitio: string;
  seccion: string;
  idParroquia: number;
}

interface MetaFeatureResponse {
  id_mc: number;
  key: string;
  nombre: string;
  tipo_dato: string;
  u_medida: string;
  habilitado?: { type?: string; data?: number[] } | number | boolean | null;
}

// --- App models
export interface Family { id: number; name: string; }
export interface Specie { id: number; scientificName: string; familyId: number; }
export interface Parish { id: number; name: string; }
export interface CommonName { id: number; name: string; specieId: number; }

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
}

export interface MetaFeature {
  id: number;
  key: string;
  name: string;
  dataType: string;
  measurementUnit: string;
  options: string[];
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
    const data = await validateResponse(await fetch(`${BASE_URL}/family`), 'familias');
    if (!data.res || !Array.isArray(data.res)) throw new Error('Formato de respuesta inválido para familias');
    return data.res.map((f: FamilyResponse) => ({ id: f.id_f, name: f.nombre }));
  } catch (e) { return handleFetchError('familias')(e); }
};

export const fetchSpecies = async (): Promise<Specie[]> => {
  try {
    const data = await validateResponse(await fetch(`${BASE_URL}/specie`), 'especies');
    if (!data.res || !Array.isArray(data.res)) throw new Error('Formato de respuesta inválido para especies');
    return data.res.map((s: SpecieResponse) => ({
      id: s.id_e,
      scientificName: s.nombre_cientifico,
      familyId: s.idFamilia,
    }));
  } catch (e) { return handleFetchError('especies')(e); }
};

export const fetchParishes = async (): Promise<Parish[]> => {
  try {
    const data = await validateResponse(await fetch(`${BASE_URL}/parish`), 'parroquias');
    if (!data.res || !Array.isArray(data.res)) throw new Error('Formato de respuesta inválido para parroquias');
    return data.res.map((p: ParishResponse) => ({ id: p.id_pa, name: p.nombre }));
  } catch (e) { return handleFetchError('parroquias')(e); }
};

export const fetchCommonNames = async (): Promise<CommonName[]> => {
  try {
    const response = await fetch(`${BASE_URL}/pseudonym`, {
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
      }))
      .filter((x) => x.enabled === 1 && x.id != null && x.name && x.specieId != null);

    return normalized.map(({ id, name, specieId }) => ({ id, name, specieId }));
  } catch (e) {
    console.error('Full error in fetchCommonNames:', e);
    return handleFetchError('nombres comunes')(e);
  }
};

export const fetchSites = async (): Promise<Site[]> => {
  try {
    const data = await validateResponse(await fetch(`${BASE_URL}/site`), 'sitios');
    if (!data.res || !Array.isArray(data.res)) throw new Error('Formato de respuesta inválido para sitios');
    return data.res.map((s: SiteResponse) => ({
      id: s.id_s,
      name: s.nombre,
      type: s.tipo,
      acronym: s.acronimoSitio,
      section: s.seccion,
      parishId: s.idParroquia,
    }));
  } catch (e) { return handleFetchError('sitios')(e); }
};

export const fetchMetaFeatures = async (): Promise<MetaFeature[]> => {
  try {
    const data = await validateResponse(await fetch(`${BASE_URL}/meta-feature`), 'meta-features');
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
    const data = await validateResponse(await fetch(`${BASE_URL}/category`), 'categorías');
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
      await fetch(`${BASE_URL}/category-type/category/${categoryId}`),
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

// ───────── Helpers (cascadas) ─────────

export const getSpeciesByFamily = (species: Specie[], familyId?: number) =>
  !familyId ? [] : species.filter(sp => sp.familyId === familyId);

export const getCommonNamesBySpecie = (commons: CommonName[], specieId?: number) =>
  !specieId ? [] : commons.filter(cn => cn.specieId === specieId);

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

export const fetchAllSelectData = async () => {
  try {
    const [families, species, parishes, commonNames, sites, categories, metaFeatures] = await Promise.all([
      fetchFamilies(), fetchSpecies(), fetchParishes(), fetchCommonNames(), fetchSites(), fetchCategories(), fetchMetaFeatures(),
    ]);
    return { families, species, parishes, commonNames, sites, categories, metaFeatures };
  } catch (e) {
    console.error('Error fetching all select data:', e);
    throw new Error('Error al cargar los datos del formulario');
  }
};
