import { API_CONFIG } from '../../../../../../config/apiConfig';
import { StorageService } from '@utils/storage';
import { getDb } from '../../../../../database/config';
import { tb_arbol, tb_especie, tb_familia, tb_sitio, tb_sitio_seccion, tb_sitio_tenant, tb_caracteristica, tb_parroquia } from '../../../../../../db/schema';
import { eq, like, and, sql, inArray, desc } from 'drizzle-orm';

export interface TreeDataItem {
  id: string; // UUID (id_a)
  code: string | null;
  specieName: string;
  familyName: string;
  pseudonym: string;
  siteName: string;
  siteType: string;
  siteSection: string;
  siteParish: string;
  dap: number;
  ht: number;
  hc: number;
  bifurcaciones: number;
  inclArbol: number;
  compInclArbol: number;
  copaNS: number;
  copaEW: number;
  madurez: string;
  fusteRectitud: string;
  espaciamiento: string;
  diseaseIssues: number;
  pestIssues: number;
  physicalIssues: string;
  riskIssues: string;
  weighing: string;
  commit: string;
  dateLog: string;
  registeredByUserId: string; // idUsuarioHabilito — UUID of the user who registered the tree
}

export interface PaginatedTreeResponse {
  resultALL: TreeDataItem[];
  total?: number;
  page?: number;
  limit?: number;
}

export interface TreeFilters {
  codigo?: string;
  especie?: string;
  sitio?: string;
  section?: string;
}

const META_IDS = {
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
};

const fetchLocalTreeData = async (
  page: number,
  limit: number,
  filters?: TreeFilters
): Promise<PaginatedTreeResponse | null> => {
  try {
    const offset = (page - 1) * limit;

    // Scope por tenant activo: tb_arbol acumula árboles de tenants sincronizados previamente y el
    // reconcile solo desactiva los del tenant activo. Sin este filtro, "Árboles" mostraba árboles
    // de otros tenants; al editarlos, el backend rechaza la subida de fotos con 403
    // ("Árbol no pertenece al tenant activo"). Sin tenant activo no hay árboles que listar.
    const selectedTenantId = await StorageService.getSelectedTenantId();
    if (!selectedTenantId) {
      return { resultALL: [], total: 0, page, limit };
    }

    // Build where clause
    const whereConditions = [
      eq(tb_arbol.habilitado, true),
      eq(tb_arbol.tenantId, selectedTenantId),
    ];

    if (filters?.codigo) {
      whereConditions.push(like(tb_arbol.codigo, `%${filters.codigo}%`));
    }
    if (filters?.especie) {
      whereConditions.push(like(tb_especie.nombre_cientifico, `%${filters.especie}%`));
    }
    if (filters?.sitio) {
      whereConditions.push(like(tb_sitio.nombre, `%${filters.sitio}%`));
    }
    if (filters?.section) {
      whereConditions.push(like(tb_sitio_seccion.nombre, `%${filters.section}%`));
    }

    // Count total
    const totalResult = await getDb()
      .select({ count: sql<number>`count(*)` })
      .from(tb_arbol)
      .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
      .leftJoin(tb_sitio_seccion, eq(tb_arbol.idSitioSeccion, tb_sitio_seccion.id_ss))
      .leftJoin(tb_sitio_tenant, eq(tb_sitio_seccion.idSitioTenant, tb_sitio_tenant.id_st))
      .leftJoin(tb_sitio, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
      .where(and(...whereConditions));

    const total = totalResult[0]?.count || 0;

    if (total === 0) return { resultALL: [], total, page, limit };

    // Fetch trees - using sql raw for fechaRegistro to get the actual integer value
    const trees = await getDb()
      .select({
        id_a: tb_arbol.id_a,
        code: tb_arbol.codigo,
        specieName: tb_especie.nombre_cientifico,
        familyName: tb_familia.nombre,
        pseudonym: tb_especie.nombre_cientifico, // Fallback or fetch pseudonym
        siteName: tb_sitio.nombre,
        siteType: tb_sitio_seccion.acronimoSeccion,
        siteSection: tb_sitio_seccion.nombre,
        siteParish: tb_parroquia.nombre,
        commit: tb_arbol.comentario,
        registeredByUserId: tb_arbol.idUsuarioHabilito,
        // Get raw integer value instead of Drizzle's auto-conversion
        dateLog: sql<number>`${tb_arbol.fechaRegistro}`.as('dateLog'),
      })
      .from(tb_arbol)
      .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio_seccion, eq(tb_arbol.idSitioSeccion, tb_sitio_seccion.id_ss))
      .leftJoin(tb_sitio_tenant, eq(tb_sitio_seccion.idSitioTenant, tb_sitio_tenant.id_st))
      .leftJoin(tb_sitio, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
      .leftJoin(tb_parroquia, eq(tb_arbol.idParroquia, tb_parroquia.id_pa))
      .where(and(...whereConditions))
      .limit(limit)
      .offset(offset)
      .orderBy(desc(tb_arbol.fechaRegistro));

    const treeIds = trees.map(t => t.id_a);

    // Fetch characteristics
    const characteristics = await getDb()
      .select()
      .from(tb_caracteristica)
      .where(and(
        inArray(tb_caracteristica.idArbol, treeIds),
        eq(tb_caracteristica.habilitado, true)
      ));

    // Map characteristics to trees
    const resultALL: TreeDataItem[] = trees.map(tree => {
      const treeChars = characteristics.filter(c => c.idArbol === tree.id_a);

      const getCharValue = (metaId: number, isNumber: boolean = false) => {
        const char = treeChars.find(c => c.idMetaCaracteristica === metaId);
        if (!char) return isNumber ? 0 : '';
        return isNumber ? Number(char.valor) || 0 : char.valor;
      };

      return {
        id: tree.id_a,
        code: tree.code,
        specieName: tree.specieName || '',
        familyName: tree.familyName || '',
        pseudonym: tree.pseudonym || '', // TODO: Fetch real pseudonym if available
        siteName: tree.siteName || '',
        siteType: tree.siteType || '',
        siteSection: tree.siteSection || '',
        siteParish: tree.siteParish || '',
        dap: getCharValue(META_IDS.DAP, true) as number,
        ht: getCharValue(META_IDS.HT, true) as number,
        hc: getCharValue(META_IDS.HC, true) as number,
        bifurcaciones: getCharValue(META_IDS.BIFURCACIONES, true) as number,
        inclArbol: getCharValue(META_IDS.INCL_ARBOL, true) as number,
        compInclArbol: getCharValue(META_IDS.COMP_INCL_ARBOL, true) as number,
        copaNS: getCharValue(META_IDS.COPA_NS, true) as number,
        copaEW: getCharValue(META_IDS.COPA_EW, true) as number,
        madurez: getCharValue(META_IDS.MADUREZ) as string,
        fusteRectitud: getCharValue(META_IDS.FUSTE) as string,
        espaciamiento: getCharValue(META_IDS.ESPACIAMIENTO) as string,
        diseaseIssues: 0, // Placeholder
        pestIssues: 0, // Placeholder
        physicalIssues: '', // Placeholder
        riskIssues: '', // Placeholder
        weighing: '', // Placeholder
        commit: tree.commit || '',
        dateLog: formatDateLog(tree.dateLog),
        registeredByUserId: tree.registeredByUserId || '',
      };
    });

    return {
      resultALL,
      total,
      page,
      limit
    };

  } catch (error) {
    console.error('Error fetching local tree data:', error);
    return null;
  }
};

/**
 * Safely formats a date value to ISO string
 * Handles various input types: Date objects, timestamps (seconds or ms), strings
 */
const formatDateLog = (dateValue: any): string => {
  try {
    if (!dateValue) return '';

    // Already a Date object from Drizzle
    if (dateValue instanceof Date) {
      if (isNaN(dateValue.getTime())) return '';
      return dateValue.toISOString();
    }

    // Object with getTime (Drizzle sometimes wraps dates)
    if (typeof dateValue === 'object' && dateValue !== null) {
      // Try to extract timestamp
      const timestamp = dateValue.getTime?.() || dateValue.valueOf?.();
      if (typeof timestamp === 'number' && !isNaN(timestamp)) {
        const date = new Date(timestamp);
        if (!isNaN(date.getTime())) return date.toISOString();
      }
    }

    // String - try to parse
    if (typeof dateValue === 'string') {
      const parsed = new Date(dateValue);
      if (!isNaN(parsed.getTime())) return parsed.toISOString();
      return '';
    }

    // Number - could be seconds or milliseconds
    if (typeof dateValue === 'number') {
      // Timestamps in seconds are typically 10 digits (before year 2286)
      // Timestamps in milliseconds are typically 13 digits
      let timestamp = dateValue;

      // If it's 10 digits or less, assume seconds and convert to ms
      if (dateValue > 0 && dateValue < 10000000000) {
        timestamp = dateValue * 1000;
      }

      const date = new Date(timestamp);
      if (!isNaN(date.getTime()) && date.getFullYear() > 1970 && date.getFullYear() < 2100) {
        return date.toISOString();
      }
    }

    return '';
  } catch {
    return '';
  }
};

export const fetchTreeData = async (
  page: number = 1,
  limit: number = 20,
  filters?: TreeFilters
): Promise<PaginatedTreeResponse> => {
  try {
    const localData = await fetchLocalTreeData(page, limit, filters);

    if (localData && localData.resultALL.length > 0) {
      return localData;
    }

    // 2. Fallback to Server
    // Build query parameters
    const params = new URLSearchParams();
    params.append('page', page.toString());
    params.append('limit', limit.toString());

    if (filters?.codigo) {
      params.append('codigo', filters.codigo);
    }
    if (filters?.especie) {
      params.append('especie', filters.especie);
    }
    if (filters?.sitio) {
      params.append('sitio', filters.sitio);
    }
    if (filters?.section) {
      params.append('section', filters.section);
    }

    const url = `${API_CONFIG.REPORTS.DATA}?${params.toString()}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Error ${response.status}: ${response.statusText}`);
    }

    const data: PaginatedTreeResponse = await response.json();

    if (!data.resultALL || !Array.isArray(data.resultALL)) {
      throw new Error('Formato de respuesta inválido');
    }

    // Ensure every item from the server has registeredByUserId (API may not return it)
    data.resultALL = data.resultALL.map(item => ({
      ...item,
      bifurcaciones: item.bifurcaciones ?? 0,
      inclArbol: item.inclArbol ?? 0,
      compInclArbol: item.compInclArbol ?? 0,
      registeredByUserId: item.registeredByUserId ?? '',
    }));

    return data;
  } catch (error) {
    console.error('Error fetching tree data:', error);
    throw new Error('Error al cargar los datos de árboles. Verifica tu conexión.');
  }
};
