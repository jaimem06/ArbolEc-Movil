import { API_CONFIG } from '../../../../../../config/apiConfig';
import { getDb } from '../../../../../database/config';
import { 
  tb_arbol, tb_especie, tb_familia, tb_sitio, 
  tb_sitio_seccion, tb_sitio_tenant, tb_caracteristica, 
  tb_parroquia, tb_inconveniente, tb_tipo_categoria 
} from '../../../../../../db/schema';
import { 
  tb_arbol_local, tb_sitio_local, 
  tb_caracteristica_local, tb_inconveniente_local 
} from '../../../../../../db/schema/local_drafts';
import { eq, like, and, sql, inArray, desc, or } from 'drizzle-orm';
import { hasInternetConnection } from '../../../../../../utils/networkService';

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
  isLocal?: boolean;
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
  familia?: string;
  parroquia?: string;
  madurez?: string;
  riesgo?: string;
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
};

/**
 * Safely formats a date value to ISO string
 */
const formatDateLog = (dateValue: any): string => {
  try {
    if (!dateValue) return '';
    if (dateValue instanceof Date) {
      if (isNaN(dateValue.getTime())) return '';
      return dateValue.toISOString();
    }
    if (typeof dateValue === 'object' && dateValue !== null) {
      const timestamp = dateValue.getTime?.() || dateValue.valueOf?.();
      if (typeof timestamp === 'number' && !isNaN(timestamp)) {
        const date = new Date(timestamp);
        if (!isNaN(date.getTime())) return date.toISOString();
      }
    }
    if (typeof dateValue === 'string') {
      const parsed = new Date(dateValue);
      if (!isNaN(parsed.getTime())) return parsed.toISOString();
      return '';
    }
    if (typeof dateValue === 'number') {
      let timestamp = dateValue;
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

const fetchLocalTreeData = async (
  page: number,
  limit: number,
  filters?: TreeFilters
): Promise<PaginatedTreeResponse | null> => {
  try {
    const offset = (page - 1) * limit;

    // --- 1. Query para Árboles Sincronizados (tb_arbol) ---
    const syncedConditions = [eq(tb_arbol.habilitado, true)];
    if (filters?.codigo) syncedConditions.push(like(tb_arbol.codigo, `%${filters.codigo}%`));
    if (filters?.especie) syncedConditions.push(like(tb_especie.nombre_cientifico, `%${filters.especie}%`));
    if (filters?.sitio) syncedConditions.push(like(tb_sitio.nombre, `%${filters.sitio}%`));
    if (filters?.section) syncedConditions.push(like(tb_sitio_seccion.nombre, `%${filters.section}%`));
    if (filters?.familia) syncedConditions.push(like(tb_familia.nombre, `%${filters.familia}%`));
    if (filters?.parroquia) syncedConditions.push(like(tb_parroquia.nombre, `%${filters.parroquia}%`));
    if (filters?.madurez) {
      syncedConditions.push(sql`EXISTS (SELECT 1 FROM tb_caracteristica tc WHERE tc.idArbol = ${tb_arbol.id_a} AND tc.idMetaCaracteristica = ${META_IDS.MADUREZ} AND tc.valor = ${filters.madurez} AND tc.habilitado = 1)`);
    }
    if (filters?.riesgo) {
      syncedConditions.push(sql`EXISTS (SELECT 1 FROM tb_inconveniente ti JOIN tb_tipo_categoria ttc ON ti.idTipoCategoria = ttc.id_ctgT WHERE ti.idArbol = ${tb_arbol.id_a} AND ttc.key IN ('nivelRiesgoGeneral', 'generalRiskLevel') AND ti.inforExtra = ${filters.riesgo} AND ti.habilitado = 1)`);
    }

    const syncedTrees = await getDb()
      .select({
        id: tb_arbol.id_a,
        code: tb_arbol.codigo,
        specieName: tb_especie.nombre_cientifico,
        familyName: tb_familia.nombre,
        siteName: tb_sitio.nombre,
        siteType: tb_sitio_seccion.acronimoSeccion,
        siteSection: tb_sitio_seccion.nombre,
        siteParish: tb_parroquia.nombre,
        commit: tb_arbol.comentario,
        registeredByUserId: tb_arbol.idUsuarioHabilito,
        dateLog: sql<number>`${tb_arbol.fechaRegistro}`.as('dateLog'),
        isLocal: sql<boolean>`0`,
      })
      .from(tb_arbol)
      .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio_seccion, eq(tb_arbol.idSitioSeccion, tb_sitio_seccion.id_ss))
      .leftJoin(tb_sitio_tenant, eq(tb_sitio_seccion.idSitioTenant, tb_sitio_tenant.id_st))
      .leftJoin(tb_sitio, eq(tb_sitio_tenant.idSitio, tb_sitio.id_s))
      .leftJoin(tb_parroquia, eq(tb_arbol.idParroquia, tb_parroquia.id_pa))
      .where(and(...syncedConditions));

    // --- 2. Query para Árboles Locales / Borradores (tb_arbol_local) ---
    const localConditions = [eq(tb_arbol_local.habilitado, true)];
    if (filters?.codigo) localConditions.push(like(tb_arbol_local.codigo, `%${filters.codigo}%`));
    if (filters?.especie) localConditions.push(or(like(tb_especie.nombre_cientifico, `%${filters.especie}%`), like(tb_arbol_local.especie_nombre, `%${filters.especie}%`))!);
    if (filters?.sitio) localConditions.push(like(tb_sitio_local.nombre, `%${filters.sitio}%`));
    if (filters?.familia) localConditions.push(or(like(tb_familia.nombre, `%${filters.familia}%`), like(tb_arbol_local.familia_nombre, `%${filters.familia}%`))!);
    if (filters?.madurez) localConditions.push(like(tb_caracteristica_local.contenido, `%${filters.madurez}%`));
    if (filters?.riesgo) localConditions.push(like(tb_inconveniente_local.contenido, `%${filters.riesgo}%`));

    const localTrees = await getDb()
      .select({
        id: tb_arbol_local.id_a,
        code: tb_arbol_local.codigo,
        specieName: sql<string>`COALESCE(${tb_especie.nombre_cientifico}, ${tb_arbol_local.especie_nombre})`,
        familyName: sql<string>`COALESCE(${tb_familia.nombre}, ${tb_arbol_local.familia_nombre})`,
        siteName: tb_sitio_local.nombre,
        siteType: sql<string>`'LOCAL'`,
        siteSection: sql<string>`''`,
        siteParish: sql<string>`''`,
        commit: tb_arbol_local.comentario,
        registeredByUserId: tb_arbol_local.idUsuarioHabilito,
        dateLog: sql<number>`strftime('%s', ${tb_arbol_local.fechaRegistro})`.as('dateLog'),
        isLocal: sql<boolean>`1`,
      })
      .from(tb_arbol_local)
      .leftJoin(tb_especie, eq(tb_arbol_local.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_arbol_local.familia_nombre, tb_familia.nombre))
      .leftJoin(tb_sitio_local, eq(tb_arbol_local.id_a, tb_sitio_local.idArbol))
      .leftJoin(tb_caracteristica_local, eq(tb_arbol_local.id_a, tb_caracteristica_local.idArbol))
      .leftJoin(tb_inconveniente_local, eq(tb_arbol_local.id_a, tb_inconveniente_local.idArbol))
      .where(and(...localConditions));

    // --- 3. Combinar, Ordenar y Paginar ---
    const allResultsRaw = [...syncedTrees, ...localTrees]
      .sort((a, b) => (Number(b.dateLog) || 0) - (Number(a.dateLog) || 0));
    
    const total = allResultsRaw.length;
    const paginatedRaw = allResultsRaw.slice(offset, offset + limit);

    if (total === 0) return { resultALL: [], total, page, limit };

    const treeIds = paginatedRaw.map(t => t.id);

    // --- 4. Cargar Características e Inconvenientes para el Mapeo Final ---
    const characteristics = await getDb().select().from(tb_caracteristica).where(and(inArray(tb_caracteristica.idArbol, treeIds), eq(tb_caracteristica.habilitado, true)));
    const characteristicsLocal = await getDb().select().from(tb_caracteristica_local).where(and(inArray(tb_caracteristica_local.idArbol, treeIds), eq(tb_caracteristica_local.habilitado, true)));
    
    const inconveniences = await getDb().select({ idArbol: tb_inconveniente.idArbol, inforExtra: tb_inconveniente.inforExtra, categoryKey: tb_tipo_categoria.key, idCategoria: tb_tipo_categoria.idCategoria }).from(tb_inconveniente).leftJoin(tb_tipo_categoria, eq(tb_inconveniente.idTipoCategoria, tb_tipo_categoria.id_ctgT)).where(and(inArray(tb_inconveniente.idArbol, treeIds), eq(tb_inconveniente.habilitado, true)));
    const inconveniencesLocal = await getDb().select().from(tb_inconveniente_local).where(and(inArray(tb_inconveniente_local.idArbol, treeIds), eq(tb_inconveniente_local.habilitado, true)));

    // Mapeo final
    const resultALL: TreeDataItem[] = paginatedRaw.map(tree => {
      const familyName = tree.familyName || 'Desconocida';
      const specieName = tree.specieName || 'Desconocida';
      let madurezVal = '';
      let fusteVal = '';
      let espaciamientoVal = '';
      let riskVal = '';
      let dapVal = 0;
      let htVal = 0;
      let hcVal = 0;
      let nsVal = 0;
      let ewVal = 0;

      if (tree.isLocal) {
        const localChar = characteristicsLocal.find(c => c.idArbol === tree.id);
        const content = localChar ? JSON.parse(localChar.contenido) : {};
        madurezVal = content.madurez || '';
        fusteVal = content.fusteRectitud || '';
        espaciamientoVal = content.espaciamiento || '';
        dapVal = Number(content.dap) || 0;
        htVal = Number(content.ht) || 0;
        hcVal = Number(content.hc) || 0;
        nsVal = Number(content.copaNS) || 0;
        ewVal = Number(content.copaEW) || 0;

        const localInc = inconveniencesLocal.find(i => i.idArbol === tree.id);
        const incContent = localInc ? JSON.parse(localInc.contenido) : {};
        riskVal = incContent.nivelRiesgoGeneral || '';
      } else {
        const treeChars = characteristics.filter(c => c.idArbol === tree.id);
        const treeIncs = inconveniences.filter(i => i.idArbol === tree.id);
        
        const getChar = (id: number) => treeChars.find(c => c.idMetaCaracteristica === id)?.valor || '';
        madurezVal = getChar(META_IDS.MADUREZ);
        fusteVal = getChar(META_IDS.FUSTE);
        espaciamientoVal = getChar(META_IDS.ESPACIAMIENTO);
        dapVal = Number(getChar(META_IDS.DAP)) || 0;
        htVal = Number(getChar(META_IDS.HT)) || 0;
        hcVal = Number(getChar(META_IDS.HC)) || 0;
        nsVal = Number(getChar(META_IDS.COPA_NS)) || 0;
        ewVal = Number(getChar(META_IDS.COPA_EW)) || 0;
        
        riskVal = treeIncs.find(i => i.categoryKey === 'nivelRiesgoGeneral' || i.categoryKey === 'generalRiskLevel')?.inforExtra || '';
      }

      return {
        ...tree,
        specieName: tree.specieName || '',
        familyName: tree.familyName || '',
        siteName: tree.siteName || '',
        siteType: tree.siteType || '',
        siteSection: tree.siteSection || '',
        siteParish: tree.siteParish || '',
        commit: tree.commit || '',
        pseudonym: (tree as any).pseudonym || '',
        dap: dapVal, ht: htVal, hc: hcVal, copaNS: nsVal, copaEW: ewVal,
        madurez: madurezVal,
        fusteRectitud: fusteVal,
        espaciamiento: espaciamientoVal,
        diseaseIssues: 0, pestIssues: 0, physicalIssues: '', 
        riskIssues: riskVal,
        weighing: '',
        dateLog: formatDateLog(tree.dateLog),
      };
    });

    return { resultALL, total, page, limit };
  } catch (error) {
    console.error('Error fetching local tree data:', error);
    return null;
  }
};

export const fetchTreeData = async (
  page: number = 1,
  limit: number = 20,
  filters?: TreeFilters
): Promise<PaginatedTreeResponse> => {
  try {
    const isOnline = await hasInternetConnection();

    if (isOnline) {
      try {
        const params = new URLSearchParams();
        params.append('page', page.toString());
        params.append('limit', limit.toString());

        if (filters?.codigo) params.append('codigo', filters.codigo);
        if (filters?.especie) params.append('especie', filters.especie);
        if (filters?.sitio) params.append('sitio', filters.sitio);
        if (filters?.section) params.append('section', filters.section);
        if (filters?.familia) params.append('familia', filters.familia);
        if (filters?.parroquia) params.append('parroquia', filters.parroquia);
        if (filters?.madurez) params.append('madurez', filters.madurez);
        if (filters?.riesgo) params.append('riesgo', filters.riesgo);

        const url = `${API_CONFIG.REPORTS.DATA}?${params.toString()}`;
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
          },
        });

        if (response.ok) {
          const data: PaginatedTreeResponse = await response.json();
          if (data.resultALL && Array.isArray(data.resultALL)) {
             data.resultALL = data.resultALL.map(item => ({
               ...item,
               registeredByUserId: item.registeredByUserId ?? '',
             }));
             return data;
          }
        }
      } catch (srvError) {
        console.warn('Fallback to local due to server error:', srvError);
      }
    }

    const localData = await fetchLocalTreeData(page, limit, filters);
    if (localData) return localData;
    
    return { resultALL: [], total: 0, page, limit };

  } catch (error) {
    console.error('Error fetching tree data:', error);
    throw new Error('Error al cargar los datos de árboles. Verifica tu conexión.');
  }
};
