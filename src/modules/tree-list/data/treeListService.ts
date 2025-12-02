import { BASE_URL } from '@env';

export interface TreeDataItem {
  code: string;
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

export const fetchTreeData = async (
  page: number = 1,
  limit: number = 20,
  filters?: TreeFilters
): Promise<PaginatedTreeResponse> => {
  try {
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

    const url = `${BASE_URL}/public-reports/data?${params.toString()}`;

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

    return data;
  } catch (error) {
    console.error('Error fetching tree data:', error);
    throw new Error('Error al cargar los datos de árboles. Verifica tu conexión.');
  }
};
