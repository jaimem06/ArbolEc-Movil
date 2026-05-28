import { API_CONFIG } from '../../../../../../config/apiConfig';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { hasInternetConnection } from '../../../../../../utils/networkService';
import { RegisterTreeForm } from '../../RegisterTree/types';
import { getLocalSiteTypes, getLocalZoneTypes } from '../../RegisterTree/data/localSelectService';



export interface TreeApiResponse {
  success: boolean;
  data?: any;
  message?: string;
  error?: string;
}

export interface TreeServerData {
  id: string;
  codigo: string;
  referencia_ubicacion?: string;
  prioridadAtencion?: string;
  nivelRiesgoGeneral?: string;
  especie: {
    id: number;
    nombre_cientifico: string;
    nombre_comun: string;
    familia: {
      id: number;
      nombre: string;
    };
  };
  sitio: {
    id: number;
    nombre: string;
    tipo: string;
    seccion: string;
    parroquia: string;
    idTipoZona?: number;
    tipoZona?: string;
    idTipoSitio?: number;
    tipoSitio?: string;
  };
  ubicacion: {
    latitud: number;
    longitud: number;
    altitud?: number;
  };
  caracteristicas: {
    dap: number;
    alturaTotal: number;
    alturaComercial: number;
    bifurcaciones?: number | string;
    inclArbol?: number | string;
    compInclArbol?: number | string;
    copaNS: number;
    copaEW: number;
    madurez: string;
    follaje: string;
    floracion: string;
    fructificacion: string;
    rectitud: string;
    espaciamiento: string;
  };
  fitosanitario?: {
    raiz: string;
    fuste: string;
    corteza: string;
    ramas: string;
    hojas: string;
    cima: string;
    copa: string;
    tipoEnfermedad?: string;
    enfermedades: string;
    ubicEnfermedades: string;
    plagas: string;
    ubicPlagas: string;
    problemasFisicos: string;
    acciones: string;
  };
  riesgos?: {
    caida: string;
    construcciones: string;
    circulacion: string;
    redesAereas: string;
    danoRaices: string;
    otros: string;
  };
  colector: string;
  comentario: string;
  fotos: string[];
  estado: string;
  verificado: boolean;
  fechaRegistro: string;
  fechaActualizacion: string;
  version: number; // For conflict detection
}

export interface ConflictData {
  hasConflict: boolean;
  localData: RegisterTreeForm;
  serverData: TreeServerData;
  differences: FieldDifference[];
}

export interface FieldDifference {
  field: string;
  label: string;
  localValue: any;
  serverValue: any;
}

/**
 * Get auth token from storage
 */
const getAuthToken = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem('accessToken');
  } catch (error) {
    console.error('Error getting auth token:', error);
    return null;
  }
};

/**
 * Build headers with auth token
 */
const buildHeaders = async (): Promise<HeadersInit> => {
  const token = await getAuthToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
};

const toOptionalNumber = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'object') {
    const candidate = (value as any).id ?? (value as any).id_tz ?? (value as any).id_ts ?? (value as any).value;
    return toOptionalNumber(candidate);
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : undefined;
};

const toOptionalLabel = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  if (typeof value === 'object') {
    return toOptionalLabel(
      (value as any).nombre ??
      (value as any).name ??
      (value as any).label ??
      (value as any).descripcion ??
      (value as any).description
    );
  }
  return undefined;
};

const buildSiteClassificationPayload = (form: RegisterTreeForm): Record<string, any> => {
  const payload: Record<string, any> = {};
  if (form.ejeVerdeId !== undefined && form.ejeVerdeId !== null) payload.idTipoZona = form.ejeVerdeId;
  if (form.emplazamientoId !== undefined && form.emplazamientoId !== null) payload.idTipoSitio = form.emplazamientoId;
  if (form.ejeVerde) payload.tipoZona = form.ejeVerde;
  if (form.emplazamiento) payload.tipoSitio = form.emplazamiento;
  return payload;
};

/**
 * Transform form data to API format
 */
const transformFormToApi = (form: RegisterTreeForm): Record<string, any> => {
  const siteClassification = buildSiteClassificationPayload(form);

  return {
    codigo: `ARB-${Date.now()}`,
    especieId: form.especieId,
    sitioId: undefined,
    referencia_ubicacion: form.referencia_ubicacion || undefined,
    prioridadAtencion: form.prioridadAtencion || undefined,
    ...siteClassification,
    sitio: {
      nombre: form.sitio,
      ...siteClassification,
    },
    ubicacion: {
      latitud: parseFloat(form.lat) || 0,
      longitud: parseFloat(form.lng) || 0,
      altitud: form.altitud ? parseFloat(form.altitud) : undefined,
    },
    caracteristicas: {
      cap: parseFloat(form.circunferencia) || 0,
      diametro: parseFloat(form.diametro) || 0,
      alturaTotal: parseFloat(form.alturaTotal) || 0,
      alturaComercial: parseFloat(form.alturaComercial) || 0,
      bifurcaciones: parseInt(form.bifurcaciones, 10) || 1,
      inclArbol: parseFloat(form.inclArbol) || 0,
      compInclArbol: parseFloat(form.compInclArbol) || 0,
      copaNS: parseFloat(form.copaNS) || 0,
      copaEW: parseFloat(form.copaEO) || 0,
      madurez: form.madurez,
      follaje: form.follaje,
      floracion: form.floracion,
      fructificacion: form.fructificacion,
      rectitud: form.rectitud,
      espaciamiento: form.espacioCrec,
    },
    fitosanitario: {
      raiz: form.fitosanitario.raiz,
      fuste: form.fitosanitario.fuste,
      corteza: form.fitosanitario.corteza,
      ramas: form.fitosanitario.ramas,
      hojas: form.fitosanitario.hojas,
      cima: form.fitosanitario.cima,
      copa: form.fitosanitario.copa,
      tipoEnfermedad: form.tipoEnfermedad,
      enfermedades: form.enfermedades,
      ubicEnfermedades: form.ubicEnfermedades,
      plagas: form.plagas,
      ubicPlagas: form.ubicPlagas,
      problemasFisicos: form.problemasFisicos,
    },
    riesgos: {
      caida: form.riesgos.caida,
      construcciones: form.riesgos.construcciones,
      circulacion: form.riesgos.circulacion,
      redesAereas: form.riesgos.redesAereas,
      danoRaices: form.riesgos.danoRaices,
      otros: form.riesgos.otros,
      nivelRiesgoGeneral: form.nivelRiesgoGeneral || '',
    },
    acciones: form.acciones,
    colector: form.colector,
    comentario: form.comentario,
    estado: form.estadoActual,
    fotos: form.photoUris || [],
  };
};

/**
 * Interface for the raw /feature/{id} API response
 * This matches the actual backend response structure
 */
interface FeatureApiResponse {
  properties: {
    id: string;
    code: string;
    recorded: string;
    tooltip?: {
      specie: string;
      pseudonym: string;
    };
    ht?: string;
    dap?: string;
    specie: {
      id: number;
      name: string;
      family: {
        id: number;
        name: string;
      };
      pseudonym: Array<{
        id: number;
        name: string;
      }>;
      classifier?: string;
    };
    site: {
      id: number;
      name: string;
      type: string;
      siteAcronym: string;
      section: string;
      idTipoZona?: number | string | null;
      idTipoSitio?: number | string | null;
      tipoZona?: string | { id?: number | string; nombre?: string; name?: string; label?: string } | null;
      tipoSitio?: string | { id?: number | string; nombre?: string; name?: string; label?: string } | null;
      zoneType?: string | { id?: number | string; nombre?: string; name?: string; label?: string } | null;
      siteType?: string | { id?: number | string; nombre?: string; name?: string; label?: string } | null;
      ejeVerde?: string | { id?: number | string; nombre?: string; name?: string; label?: string } | null;
      emplazamiento?: string | { id?: number | string; nombre?: string; name?: string; label?: string } | null;
      parish?: {
        id: number;
        name: string;
        canton?: {
          id: number;
          name: string;
          province?: {
            id: number;
            name: string;
          };
        };
      };
    };
    dateLog: string;
    referencia_ubicacion?: string;
    referenciaUbicacion?: string;
    prioridadAtencion?: string;
    treeVerified: boolean | 'Y' | 'N';
    alive: boolean;
    commit: string;
    photo?: string[] | string | null;
    attributes: Array<{
      metaFid: number;
      value: string;
      verified: any;
      metaFeature: {
        key: string;
        nombre: string;
        tipo_dato: string;
        u_medida: string;
      };
    }>;
    inconveniences: Array<{
      id: number;
      name: string;
      type: {
        id: number;
        key: string;
        description: string;
        value: string | null;
      };
      dateLog?: string;
    }>;
  };
}

// Transform /feature/{id} response to TreeServerData format
const transformFeatureResponseToServerData = (response: FeatureApiResponse): TreeServerData => {
  const props = response.properties;

  const getAttrValue = (...keys: string[]): string => {
    for (const key of keys) {
      const attr = props.attributes?.find(a => a.metaFeature?.key === key);
      if (attr?.value) return attr.value;
    }
    return '';
  };

  const getInconvenienceValue = (categoryName: string, typeKey: string): string => {
    const inc = props.inconveniences?.find(
      i => i.name === categoryName && i.type?.key === typeKey
    );
    return inc?.type?.value || '';
  };

  const getFirstInconvenienceValue = (categoryName: string, typeKeys: string[]): string => {
    for (const typeKey of typeKeys) {
      const value = getInconvenienceValue(categoryName, typeKey);
      if (value) return value;
    }
    return '';
  };

  const getInconveniencesByCategory = (categoryName: string): string => {
    const incs = props.inconveniences?.filter(i => i.name === categoryName) || [];
    return incs.map(i => i.type?.description || i.type?.key).filter(Boolean).join(', ');
  };

  const isVerified = props.treeVerified === true || props.treeVerified === 'Y';
  const site = props.site as any;
  const zoneType = site?.tipoZona ?? site?.zoneType ?? site?.ejeVerde;
  const siteType = site?.tipoSitio ?? site?.siteType ?? site?.emplazamiento;
  const idTipoZona = toOptionalNumber(site?.idTipoZona ?? zoneType);
  const idTipoSitio = toOptionalNumber(site?.idTipoSitio ?? siteType);

  return {
    id: props.id,
    codigo: props.code,
    referencia_ubicacion: props.referencia_ubicacion || props.referenciaUbicacion || '',
    prioridadAtencion: props.prioridadAtencion || '',
    nivelRiesgoGeneral: getFirstInconvenienceValue('Riesgos potenciales', [
      'nivelRiesgoGeneral',
      'generalRiskLevel',
      'nivel_riesgo_general',
      'disabled_generalRiskLevel',
    ]),
    especie: {
      id: props.specie?.id || 0,
      nombre_cientifico: props.specie?.name ? `${props.specie.name} ${props.specie.classifier || ''}`.trim() : '',
      nombre_comun: props.specie?.pseudonym?.[0]?.name || props.tooltip?.pseudonym || '',
      familia: {
        id: props.specie?.family?.id || 0,
        nombre: props.specie?.family?.name || '',
      },
    },
    sitio: {
      id: props.site?.id || 0,
      nombre: props.site?.name || '',
      tipo: props.site?.type || '',
      seccion: props.site?.section || '',
      parroquia: props.site?.parish?.name || '',
      idTipoZona,
      tipoZona: toOptionalLabel(zoneType),
      idTipoSitio,
      tipoSitio: toOptionalLabel(siteType),
    },
    ubicacion: {
      latitud: parseFloat(getAttrValue('latY', 'latitud', 'lat')) || 0,
      longitud: parseFloat(getAttrValue('longX', 'longitud', 'lng')) || 0,
      altitud: parseFloat(getAttrValue('altitud')) || undefined,
    },
    caracteristicas: {
      dap: parseFloat(props.dap || getAttrValue('dap')) || 0,
      alturaTotal: parseFloat(props.ht || getAttrValue('ht')) || 0,
      alturaComercial: parseFloat(getAttrValue('hc')) || 0,
      bifurcaciones: parseFloat(getAttrValue('bifurcaciones')) || 0,
      inclArbol: parseFloat(getAttrValue('inclArbol')) || 0,
      compInclArbol: parseFloat(getAttrValue('compInclArbol')) || 0,
      copaNS: parseFloat(getAttrValue('copaNS', 'copa_ns')) || 0,
      copaEW: parseFloat(getAttrValue('copaEW', 'copa_ew', 'copaEO')) || 0,
      madurez: getAttrValue('madurez'),
      follaje: getAttrValue('follaje'),
      floracion: getAttrValue('floracion'),
      fructificacion: getAttrValue('fructificacion'),
      rectitud: getAttrValue('fusteRectitud', 'rectitud'),
      espaciamiento: getAttrValue('espaciamiento', 'espacio_crec'),
    },
    fitosanitario: {
      raiz: getInconvenienceValue('Estado fitosanitario', 'calidadRaiz'),
      fuste: getInconvenienceValue('Estado fitosanitario', 'calidadFuste'),
      corteza: getInconvenienceValue('Estado fitosanitario', 'calidadCorteza'),
      ramas: getInconvenienceValue('Estado fitosanitario', 'calidadRamas'),
      hojas: getInconvenienceValue('Estado fitosanitario', 'calidadHojas'),
      cima: getInconvenienceValue('Estado fitosanitario', 'calidadCima'),
      copa: getInconvenienceValue('Estado fitosanitario', 'calidadCopa'),
      enfermedades: getInconveniencesByCategory('Presencia de enfermedades'),
      ubicEnfermedades: getInconveniencesByCategory('Ubicación de las enfermedades'),
      plagas: getInconveniencesByCategory('Presencia de plagas'),
      ubicPlagas: getInconveniencesByCategory('Ubicación de las plagas'),
      problemasFisicos: getInconveniencesByCategory('Problemas físicos'),
      acciones: getInconveniencesByCategory('Acciones recomendadas'),
    },
    riesgos: {
      caida: getInconvenienceValue('Riesgos potenciales', 'rsgoCaida'),
      construcciones: getInconvenienceValue('Riesgos potenciales', 'rsgoAfeccionConstr'),
      circulacion: getInconvenienceValue('Riesgos potenciales', 'rsgoInterfCirculacion'),
      redesAereas: getInconvenienceValue('Riesgos potenciales', 'rsgoRedesElectricas'),
      danoRaices: getInconvenienceValue('Riesgos potenciales', 'rsgoInfraestructura'),
      otros: '',
    },
    colector: props.recorded || '',
    comentario: props.commit || '',
    fotos: Array.isArray(props.photo) ? props.photo : (props.photo ? [props.photo] : []),
    estado: props.alive ? 'Vivo' : 'Muerto',
    verificado: isVerified,
    fechaRegistro: props.dateLog || '',
    fechaActualizacion: props.dateLog || '',
    version: 1,
  };
};

// Transform server data to form format
export const transformServerToForm = (data: TreeServerData): RegisterTreeForm => {
  return {
    familia: data.especie?.familia?.nombre || '',
    especie: data.especie?.nombre_cientifico || '',
    nombreComun: data.especie?.nombre_comun || '',

    familiaId: data.especie?.familia?.id,
    especieId: data.especie?.id,
    nombreComunId: undefined,
    sitio: data.sitio?.nombre || '',

    estadoActual: data.estado || 'Vivo',
    estadoRegistro: data.verificado ? 'Verificado' : 'No verificado',
    colector: data.colector || '',
    comentario: data.comentario || '',
    photoUris: data.fotos || [],
    referencia_ubicacion: data.referencia_ubicacion || '',
    prioridadAtencion: data.prioridadAtencion || '',

    lat: data.ubicacion?.latitud ? String(data.ubicacion.latitud) : '',
    lng: data.ubicacion?.longitud ? String(data.ubicacion.longitud) : '',
    altitud: data.ubicacion?.altitud ? String(data.ubicacion.altitud) : '',

    circunferencia: '',
    diametro: data.caracteristicas?.dap ? String(data.caracteristicas.dap) : '',
    alturaTotal: data.caracteristicas?.alturaTotal ? String(data.caracteristicas.alturaTotal) : '',
    alturaComercial: data.caracteristicas?.alturaComercial ? String(data.caracteristicas.alturaComercial) : '',
    bifurcaciones: data.caracteristicas?.bifurcaciones ? String(data.caracteristicas.bifurcaciones) : '1',
    inclArbol: data.caracteristicas?.inclArbol ? String(data.caracteristicas.inclArbol) : '',
    compInclArbol: data.caracteristicas?.compInclArbol ? String(data.caracteristicas.compInclArbol) : '',
    copaNS: data.caracteristicas?.copaNS ? String(data.caracteristicas.copaNS) : '',
    copaEO: data.caracteristicas?.copaEW ? String(data.caracteristicas.copaEW) : '',

    follaje: data.caracteristicas?.follaje || '',
    madurez: data.caracteristicas?.madurez || '',
    floracion: data.caracteristicas?.floracion || '',
    fructificacion: data.caracteristicas?.fructificacion || '',
    rectitud: data.caracteristicas?.rectitud || '',
    espacioCrec: data.caracteristicas?.espaciamiento || '',

    fitosanitario: {
      raiz: data.fitosanitario?.raiz || '',
      fuste: data.fitosanitario?.fuste || '',
      corteza: data.fitosanitario?.corteza || '',
      ramas: data.fitosanitario?.ramas || '',
      hojas: data.fitosanitario?.hojas || '',
      cima: data.fitosanitario?.cima || '',
      copa: data.fitosanitario?.copa || '',
    },
    tipoEnfermedad: data.fitosanitario?.tipoEnfermedad || '',
    enfermedades: data.fitosanitario?.enfermedades || '',
    ubicEnfermedades: data.fitosanitario?.ubicEnfermedades || '',
    plagas: data.fitosanitario?.plagas || '',
    ubicPlagas: data.fitosanitario?.ubicPlagas || '',
    problemasFisicos: data.fitosanitario?.problemasFisicos || '',
    nivelRiesgoGeneral: data.nivelRiesgoGeneral || '',
    ejeVerde: data.sitio?.tipoZona || '',
    ejeVerdeId: data.sitio?.idTipoZona,
    emplazamiento: data.sitio?.tipoSitio || '',
    emplazamientoId: data.sitio?.idTipoSitio,

    // Riesgos
    riesgos: {
      caida: data.riesgos?.caida || '',
      construcciones: data.riesgos?.construcciones || '',
      circulacion: data.riesgos?.circulacion || '',
      redesAereas: data.riesgos?.redesAereas || '',
      danoRaices: data.riesgos?.danoRaices || '',
      otros: data.riesgos?.otros || '',
    },
    acciones: data.fitosanitario?.acciones || '',
  };
};

const hydrateSiteClassificationLabels = async (data: TreeServerData): Promise<TreeServerData> => {
  const needsZoneLabel = Boolean(data.sitio?.idTipoZona && !data.sitio?.tipoZona);
  const needsSiteTypeLabel = Boolean(data.sitio?.idTipoSitio && !data.sitio?.tipoSitio);
  if (!needsZoneLabel && !needsSiteTypeLabel) return data;

  const [zoneTypes, siteTypes] = await Promise.all([
    needsZoneLabel ? getLocalZoneTypes() : Promise.resolve([]),
    needsSiteTypeLabel ? getLocalSiteTypes() : Promise.resolve([]),
  ]);

  return {
    ...data,
    sitio: {
      ...data.sitio,
      tipoZona: data.sitio.tipoZona || zoneTypes.find(z => z.id === data.sitio.idTipoZona)?.nombre || '',
      tipoSitio: data.sitio.tipoSitio || siteTypes.find(s => s.id === data.sitio.idTipoSitio)?.nombre || '',
    },
  };
};

// Register a new tree
export const registerTree = async (form: RegisterTreeForm): Promise<TreeApiResponse> => {
  try {
    const isOnline = await hasInternetConnection();

    if (!isOnline) {
      return {
        success: false,
        error: 'NO_CONNECTION',
        message: 'Sin conexión a internet. El árbol se guardará localmente.',
      };
    }

    const headers = await buildHeaders();
    const body = transformFormToApi(form);

    const response = await fetch(API_CONFIG.TREE.REGISTER, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        error: data.error || 'API_ERROR',
        message: data.message || `Error ${response.status}: ${response.statusText}`,
      };
    }

    return {
      success: true,
      data: data.data,
      message: 'Árbol registrado exitosamente',
    };
  } catch (error) {
    console.error('Error registering tree:', error);
    return {
      success: false,
      error: 'NETWORK_ERROR',
      message: 'Error de conexión. Intenta de nuevo.',
    };
  }
};

/**
 * Update tree table - PUT /tree/update-tree/:id
 * Updates basic tree info: species, alive status, verified status
 */
const updateTreeTable = async (
  treeId: string,
  data: Record<string, any>,
  headers: HeadersInit
): Promise<TreeApiResponse> => {
  try {
    const response = await fetch(API_CONFIG.TREE.UPDATE(treeId), {
      method: 'PUT',
      headers,
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (response.status === 409) {
      return { success: false, error: 'CONFLICT', data: result.data, message: 'Conflicto de versión' };
    }

    if (!response.ok) {
      return { success: false, error: 'API_ERROR', message: result.message || `Error ${response.status}` };
    }

    return { success: true, data: result.data };
  } catch (error) {
    console.error('Error updating tree table:', error);
    return { success: false, error: 'NETWORK_ERROR', message: 'Error de conexión' };
  }
};

/**
 * Update site table - POST /site/register-site
 * Updates or creates site info
 */
const updateSiteTable = async (
  data: Record<string, any>,
  headers: HeadersInit
): Promise<TreeApiResponse> => {
  try {
    const response = await fetch(API_CONFIG.GEO.SITE_REGISTER, {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (!response.ok) {
      return { success: false, error: 'API_ERROR', message: result.message || `Error ${response.status}` };
    }

    return { success: true, data: result.data };
  } catch (error) {
    console.error('Error updating site:', error);
    return { success: false, error: 'NETWORK_ERROR', message: 'Error de conexión' };
  }
};

/**
 * Update features/characteristics - POST /feature/update-feature/:id
 * Updates phenotypic characteristics
 */
const updateFeatures = async (
  treeId: string,
  data: Record<string, any>,
  headers: HeadersInit
): Promise<TreeApiResponse> => {
  try {
    const response = await fetch(API_CONFIG.TREE.FEATURE_UPDATE(treeId), {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (!response.ok) {
      return { success: false, error: 'API_ERROR', message: result.message || `Error ${response.status}` };
    }

    return { success: true, data: result.data };
  } catch (error) {
    console.error('Error updating features:', error);
    return { success: false, error: 'NETWORK_ERROR', message: 'Error de conexión' };
  }
};

/**
 * Update inconveniences - POST /inconvenience/update-inconvenience/:id
 * Updates phytosanitary state, problems, and risks
 */
const updateInconveniences = async (
  treeId: string,
  data: Record<string, any>,
  headers: HeadersInit
): Promise<TreeApiResponse> => {
  try {
    const response = await fetch(API_CONFIG.TREE.INCONVENIENCE_UPDATE(treeId), {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (!response.ok) {
      return { success: false, error: 'API_ERROR', message: result.message || `Error ${response.status}` };
    }

    return { success: true, data: result.data };
  } catch (error) {
    console.error('Error updating inconveniences:', error);
    return { success: false, error: 'NETWORK_ERROR', message: 'Error de conexión' };
  }
};

/**
 * Transform form to tree table format
 */
const transformFormToTreeTable = (form: RegisterTreeForm): Record<string, any> => {
  return {
    especieId: form.especieId,
    alive: form.estadoActual === 'Vivo',
    treeVerified: form.estadoRegistro === 'Verificado' ? 'Y' : 'N',
    commit: form.comentario,
    referencia_ubicacion: form.referencia_ubicacion || null,
    prioridadAtencion: form.prioridadAtencion || null,
  };
};

/**
 * Transform form to site format
 */
const transformFormToSite = (form: RegisterTreeForm): Record<string, any> => {
  const siteClassification = buildSiteClassificationPayload(form);

  return {
    nombre: form.sitio,
    sitio: form.sitio,
    ...siteClassification,
  };
};

/**
 * Transform form to features format for update
 * Uses the correct metaFeature keys from the backend
 */
const transformFormToFeatures = (form: RegisterTreeForm): Record<string, any> => {
  const features: Record<string, any> = {};

  // Map form fields to metaFeature keys (using actual backend keys)
  if (form.lat) features['latY'] = { value: form.lat };
  if (form.lng) features['longX'] = { value: form.lng };
  if (form.altitud) features['altitud'] = { value: form.altitud };
  if (form.diametro) features['dap'] = { value: form.diametro };
  if (form.circunferencia) features['cap'] = { value: form.circunferencia };
  if (form.alturaTotal) features['ht'] = { value: form.alturaTotal };
  if (form.alturaComercial) features['hc'] = { value: form.alturaComercial };
  if (form.bifurcaciones) features['bifurcaciones'] = { value: form.bifurcaciones };
  if (form.inclArbol) features['inclArbol'] = { value: form.inclArbol };
  if (form.compInclArbol) features['compInclArbol'] = { value: form.compInclArbol };
  if (form.copaNS) features['copaNS'] = { value: form.copaNS };
  if (form.copaEO) features['copaEW'] = { value: form.copaEO };
  if (form.madurez) features['madurez'] = { value: form.madurez };
  if (form.follaje) features['follaje'] = { value: form.follaje };
  if (form.floracion) features['floracion'] = { value: form.floracion };
  if (form.fructificacion) features['fructificacion'] = { value: form.fructificacion };
  if (form.rectitud) features['fusteRectitud'] = { value: form.rectitud };
  if (form.espacioCrec) features['espaciamiento'] = { value: form.espacioCrec };

  return features;
};

/**
 * Transform form to inconveniences format for update
 * Uses the correct type keys from the backend
 */
const transformFormToInconveniences = (form: RegisterTreeForm): Record<string, any> => {
  const inconveniences: Record<string, any> = {};

  // Estado Fitosanitario (Category 1)
  if (form.fitosanitario) {
    if (form.fitosanitario.raiz) inconveniences['calidadRaiz'] = { value: form.fitosanitario.raiz, category: 1 };
    if (form.fitosanitario.fuste) inconveniences['calidadFuste'] = { value: form.fitosanitario.fuste, category: 1 };
    if (form.fitosanitario.corteza) inconveniences['calidadCorteza'] = { value: form.fitosanitario.corteza, category: 1 };
    if (form.fitosanitario.ramas) inconveniences['calidadRamas'] = { value: form.fitosanitario.ramas, category: 1 };
    if (form.fitosanitario.hojas) inconveniences['calidadHojas'] = { value: form.fitosanitario.hojas, category: 1 };
    if (form.fitosanitario.cima) inconveniences['calidadCima'] = { value: form.fitosanitario.cima, category: 1 };
    if (form.fitosanitario.copa) inconveniences['calidadCopa'] = { value: form.fitosanitario.copa, category: 1 };
  }

  // Enfermedades (Category 2) - these are chip/multi-select type
  if (form.enfermedades) inconveniences['enfermedades'] = { value: form.enfermedades, category: 2 };
  if (form.ubicEnfermedades) inconveniences['ubicEnfermedades'] = { value: form.ubicEnfermedades, category: 3 };

  // Plagas (Category 4)
  if (form.plagas) inconveniences['plagas'] = { value: form.plagas, category: 4 };
  if (form.ubicPlagas) inconveniences['ubicPlagas'] = { value: form.ubicPlagas, category: 5 };

  // Problemas físicos (Category 6)
  if (form.problemasFisicos) inconveniences['problemasFisicos'] = { value: form.problemasFisicos, category: 6 };

  // Riesgos potenciales (Category 7) - using actual backend keys with rsgo prefix
  if (form.riesgos) {
    if (form.riesgos.caida) inconveniences['rsgoCaida'] = { value: form.riesgos.caida, category: 7 };
    if (form.riesgos.construcciones) inconveniences['rsgoAfeccionConstr'] = { value: form.riesgos.construcciones, category: 7 };
    if (form.riesgos.circulacion) inconveniences['rsgoInterfCirculacion'] = { value: form.riesgos.circulacion, category: 7 };
    if (form.riesgos.redesAereas) inconveniences['rsgoRedesElectricas'] = { value: form.riesgos.redesAereas, category: 7 };
    if (form.riesgos.danoRaices) inconveniences['rsgoInfraestructura'] = { value: form.riesgos.danoRaices, category: 7 };
    if (form.riesgos.otros) inconveniences['rsgoOtros'] = { value: form.riesgos.otros, category: 7 };
  }
  if (form.nivelRiesgoGeneral) inconveniences['nivelRiesgoGeneral'] = { value: form.nivelRiesgoGeneral, category: 7 };

  // Acciones recomendadas (Category 8)
  if (form.acciones) inconveniences['acciones'] = { value: form.acciones, category: 8 };

  return inconveniences;
};

/**
 * Update an existing tree - sends to multiple endpoints like the web app
 * Endpoints: /tree/update-tree, /site/register-site, /feature/update-feature, /inconvenience/update-inconvenience
 */
export const updateTree = async (
  treeId: string,
  form: RegisterTreeForm,
  originalVersion?: number
): Promise<TreeApiResponse> => {
  try {
    const isOnline = await hasInternetConnection();

    if (!isOnline) {
      return {
        success: false,
        error: 'NO_CONNECTION',
        message: 'Sin conexión a internet. Los cambios se guardarán localmente.',
      };
    }

    const headers = await buildHeaders();
    const results: TreeApiResponse[] = [];

    // 1. Update tree table (species, alive, verified)
    const treeData = {
      ...transformFormToTreeTable(form),
      version: originalVersion,
    };
    const treeResult = await updateTreeTable(treeId, treeData, headers);
    results.push(treeResult);

    // Check for conflict from tree update
    if (treeResult.error === 'CONFLICT') {
      return {
        success: false,
        error: 'CONFLICT',
        data: treeResult.data,
        message: 'Los datos han sido modificados por otro usuario.',
      };
    }

    // 2. Update site (if site data changed)
    const siteData = transformFormToSite(form);
    if (Object.keys(siteData).some(k => siteData[k])) {
      const siteResult = await updateSiteTable(siteData, headers);
      results.push(siteResult);
    }

    // 3. Update features/characteristics
    const featuresData = transformFormToFeatures(form);
    if (Object.keys(featuresData).length > 0) {
      const featuresResult = await updateFeatures(treeId, featuresData, headers);
      results.push(featuresResult);
    }

    // 4. Update inconveniences (fitosanitario, enfermedades, riesgos)
    const inconveniencesData = transformFormToInconveniences(form);
    if (Object.keys(inconveniencesData).length > 0) {
      const inconveniencesResult = await updateInconveniences(treeId, inconveniencesData, headers);
      results.push(inconveniencesResult);
    }

    // Check if any request failed
    const failedResult = results.find(r => !r.success && r.error !== 'NO_CHANGES');
    if (failedResult) {
      return {
        success: false,
        error: failedResult.error || 'API_ERROR',
        message: failedResult.message || 'Error al actualizar algunos datos.',
      };
    }

    // Check if all were no-changes (nothing to update)
    const allNoChanges = results.every(r => r.error === 'NO_CHANGES' || r.success);
    if (results.length === 0 || (allNoChanges && results.every(r => r.error === 'NO_CHANGES'))) {
      return {
        success: true,
        message: 'No se detectaron cambios para guardar.',
      };
    }

    return {
      success: true,
      message: 'Árbol actualizado exitosamente',
    };
  } catch (error) {
    console.error('Error updating tree:', error);
    return {
      success: false,
      error: 'NETWORK_ERROR',
      message: 'Error de conexión. Intenta de nuevo.',
    };
  }
};

/**
 * Get tree by ID - GET /feature/:id
 * Uses the same endpoint as the web app for consistency
 */
export const getTreeById = async (treeId: string): Promise<TreeApiResponse> => {
  try {
    const isOnline = await hasInternetConnection();

    if (!isOnline) {
      return {
        success: false,
        error: 'NO_CONNECTION',
        message: 'Sin conexión a internet. No se pueden cargar los datos del árbol para edición.',
      };
    }

    const headers = await buildHeaders();

    // Use /feature/{id} endpoint (same as web app)
    const response = await fetch(API_CONFIG.TREE.FEATURE_GET(treeId), {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return {
        success: false,
        error: errorData.error || 'API_ERROR',
        message: errorData.message || `Error ${response.status}: No se encontró el árbol`,
      };
    }

    const data = await response.json();

    const responseData = data.properties ? data : { properties: data };
    const serverData = await hydrateSiteClassificationLabels(
      transformFeatureResponseToServerData(responseData)
    );

    return {
      success: true,
      data: serverData,
    };
  } catch (error) {
    console.error('Error fetching tree:', error);
    return {
      success: false,
      error: 'NETWORK_ERROR',
      message: 'Error de conexión.',
    };
  }
};

/**
 * Check for conflicts between local and server data
 */
export const checkForConflicts = async (
  treeId: string,
  localForm: RegisterTreeForm,
  originalVersion: number
): Promise<ConflictData | null> => {
  try {
    const response = await getTreeById(treeId);

    if (!response.success || !response.data) {
      return null;
    }

    const serverData = response.data as TreeServerData;

    // No conflict if versions match
    if (serverData.version === originalVersion) {
      return null;
    }

    // Find differences
    const differences: FieldDifference[] = [];
    const serverForm = transformServerToForm(serverData);

    const fieldsToCompare: { key: keyof RegisterTreeForm; label: string }[] = [
      { key: 'especie', label: 'Especie' },
      { key: 'familia', label: 'Familia' },
      { key: 'sitio', label: 'Sitio' },
      { key: 'lat', label: 'Latitud' },
      { key: 'lng', label: 'Longitud' },
      { key: 'diametro', label: 'Diámetro (DAP)' },
      { key: 'alturaTotal', label: 'Altura Total' },
      { key: 'alturaComercial', label: 'Altura Comercial' },
      { key: 'bifurcaciones', label: 'Bifurcaciones raíz' },
      { key: 'inclArbol', label: 'Inclinación Fuste' },
      { key: 'compInclArbol', label: 'Compensación Inclinación' },
      { key: 'madurez', label: 'Madurez' },
      { key: 'estadoActual', label: 'Estado' },
      { key: 'comentario', label: 'Comentario' },
    ];

    for (const field of fieldsToCompare) {
      const localValue = localForm[field.key];
      const serverValue = serverForm[field.key];

      if (localValue !== serverValue) {
        differences.push({
          field: field.key,
          label: field.label,
          localValue,
          serverValue,
        });
      }
    }

    if (differences.length === 0) {
      return null;
    }

    return {
      hasConflict: true,
      localData: localForm,
      serverData,
      differences,
    };
  } catch (error) {
    console.error('Error checking conflicts:', error);
    return null;
  }
};

/**
 * Validate tree code - GET /tree/is-valid/:id
 * Checks if the tree ID is valid before loading edit screen
 * Response format: { valid: true, enable: true, verifiedTree: false }
 */
export const validateTreeCode = async (treeId: string): Promise<{ valid: boolean; enabled: boolean; verified: boolean }> => {
  try {
    const isOnline = await hasInternetConnection();
    if (!isOnline) {
      return { valid: true, enabled: true, verified: false };
    }

    const url = API_CONFIG.TREE.IS_VALID(treeId);

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (response.status === 404) {
      return { valid: true, enabled: true, verified: false };
    }

    if (!response.ok) {
      return { valid: false, enabled: false, verified: false };
    }

    const data = await response.json();

    return {
      valid: data.valid === true,
      enabled: data.enable === true,
      verified: data.verifiedTree === true,
    };
  } catch (error) {
    console.error('Error validating tree:', error);
    return { valid: true, enabled: true, verified: false };
  }
};
