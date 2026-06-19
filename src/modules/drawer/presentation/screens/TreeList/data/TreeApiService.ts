import { API_CONFIG } from '../../../../../../config/apiConfig';
import SecureStorage from '@modules/auth/data/secureStorage';
import { StorageService } from '@utils/storage';
import { hasInternetConnection } from '../../../../../../utils/networkService';
import { RegisterTreeForm } from '../../RegisterTree/types';
import {
  REGISTRATION_STATUS,
  labelToEnum,
  enumToLabel,
  parseObservaciones,
  cleanRevisionObservations,
} from '../../RegisterTree/utils/registrationStatus';
import { getLocalSiteTypes, getLocalZoneTypes, getLocalMetaFeatures } from '../../RegisterTree/data/localSelectService';
import { buildInconveniencesBody, fetchCategoryTypes, getAuthHeaders, reconcileTreePhotos, resolveServerTaxonomy, registerNewPseudonymIfNeeded } from '../../RegisterTree/data/registerService';



export interface TreeApiResponse {
  success: boolean;
  data?: any;
  message?: string;
  error?: string;
  /** Solo en getTreeById: true si /feature devolvió la forma COMPLETA (attributes + inconveniences + especie/sitio). */
  complete?: boolean;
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
    cap?: number;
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
  // Estado de revisión (3 estados) y observaciones, si el payload los incluye. Best-effort: la
  // fuente autoritativa al editar es el espejo tb_arbol (getServerTreeRegistrationById).
  estadoRegistro?: string | null;
  observacionesRevision?: unknown;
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

const getAuthToken = async (): Promise<string | null> => {
  try {
    return await SecureStorage.getToken();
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

export interface TreeStatusChangeResult {
  success: boolean;
  status?: number;
  message?: string;
}

/** Eliminado lógico (deshabilitar) de un árbol del servidor: PUT /tree/delete/:id. */
export const apiDisableTree = async (
  treeId: string,
  reason?: string | null,
): Promise<TreeStatusChangeResult> => {
  try {
    const headers = await buildHeaders();
    const response = await fetch(API_CONFIG.TREE.DISABLE(treeId), {
      method: 'PUT',
      headers,
      body: JSON.stringify({ reason: reason ?? null }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      return { success: false, status: response.status, message: data?.message };
    }
    return { success: true, status: response.status };
  } catch {
    return { success: false, message: 'Error de conexión' };
  }
};

/** Rehabilitar un árbol del servidor: PUT /tree/enable/:id. */
export const apiEnableTree = async (treeId: string): Promise<TreeStatusChangeResult> => {
  try {
    const headers = await buildHeaders();
    const response = await fetch(API_CONFIG.TREE.ENABLE(treeId), {
      method: 'PUT',
      headers,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      return { success: false, status: response.status, message: data?.message };
    }
    return { success: true, status: response.status };
  } catch {
    return { success: false, message: 'Error de conexión' };
  }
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

// Normaliza un nombre de catálogo para comparar por texto (trim + lowercase).
const normalizeCatalogName = (value?: string | null): string => (value ?? '').trim().toLowerCase();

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
    locationReference?: string;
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
    referencia_ubicacion: props.referencia_ubicacion || props.referenciaUbicacion || props.locationReference || '',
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
      cap: parseFloat(getAttrValue('cap')) || 0,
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
    sitioLabel: data.sitio?.nombre || '',
    sitioId: data.sitio?.id,

    estadoActual: data.estado || 'Vivo',
    // Best-effort desde el payload; si no trae estado, fallback al booleano. Los entry points de
    // edición sobreescriben con el espejo (getServerTreeRegistrationById) como fuente autoritativa.
    estadoRegistro: data.estadoRegistro
      ? enumToLabel(data.estadoRegistro)
      : (data.verificado ? 'Verificado' : 'No verificado'),
    observacionesRevision: parseObservaciones(data.observacionesRevision),
    colector: data.colector || '',
    comentario: data.comentario || '',
    photoUris: data.fotos || [],
    referencia_ubicacion: data.referencia_ubicacion || '',
    prioridadAtencion: data.prioridadAtencion || '',

    lat: data.ubicacion?.latitud ? String(data.ubicacion.latitud) : '',
    lng: data.ubicacion?.longitud ? String(data.ubicacion.longitud) : '',
    altitud: data.ubicacion?.altitud ? String(data.ubicacion.altitud) : '',

    circunferencia: data.caracteristicas?.cap ? String(data.caracteristicas.cap) : '',
    diametro: data.caracteristicas?.dap ? String(data.caracteristicas.dap) : '',
    alturaTotal: data.caracteristicas?.alturaTotal ? String(data.caracteristicas.alturaTotal) : '',
    alturaComercial: data.caracteristicas?.alturaComercial ? String(data.caracteristicas.alturaComercial) : '',
    // != null (no truthy): el servidor acepta 0 como valor válido en estos tres campos. Un
    // chequeo truthy descartaría el 0 y dejaría el campo vacío/forzado al editar. Default vacío.
    bifurcaciones: data.caracteristicas?.bifurcaciones != null ? String(data.caracteristicas.bifurcaciones) : '',
    inclArbol: data.caracteristicas?.inclArbol != null ? String(data.caracteristicas.inclArbol) : '',
    compInclArbol: data.caracteristicas?.compInclArbol != null ? String(data.caracteristicas.compInclArbol) : '',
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

// Completa la clasificación de sitio en ambas direcciones usando los catálogos locales:
// - id presente sin nombre  -> resuelve el nombre (label para mostrar en el Select)
// - nombre presente sin id   -> resuelve el id (necesario para guardar; el backend resuelve por id)
// El segundo caso es el habitual al editar un árbol synced, porque /feature/{id} devuelve
// eje verde/emplazamiento solo como nombre.
const hydrateSiteClassificationLabels = async (data: TreeServerData): Promise<TreeServerData> => {
  const sitio = data.sitio;
  const hasZoneName = Boolean(sitio?.tipoZona);
  const hasZoneId = sitio?.idTipoZona !== undefined && sitio?.idTipoZona !== null;
  const hasSiteName = Boolean(sitio?.tipoSitio);
  const hasSiteId = sitio?.idTipoSitio !== undefined && sitio?.idTipoSitio !== null;

  const needsZone = (hasZoneId && !hasZoneName) || (hasZoneName && !hasZoneId);
  const needsSite = (hasSiteId && !hasSiteName) || (hasSiteName && !hasSiteId);
  if (!needsZone && !needsSite) return data;

  const [zoneTypes, siteTypes] = await Promise.all([
    needsZone ? getLocalZoneTypes() : Promise.resolve([]),
    needsSite ? getLocalSiteTypes() : Promise.resolve([]),
  ]);

  return {
    ...data,
    sitio: {
      ...sitio,
      tipoZona: sitio.tipoZona || zoneTypes.find(z => z.id === sitio.idTipoZona)?.nombre || '',
      idTipoZona: sitio.idTipoZona ??
        zoneTypes.find(z => normalizeCatalogName(z.nombre) === normalizeCatalogName(sitio.tipoZona))?.id,
      tipoSitio: sitio.tipoSitio || siteTypes.find(s => s.id === sitio.idTipoSitio)?.nombre || '',
      idTipoSitio: sitio.idTipoSitio ??
        siteTypes.find(s => normalizeCatalogName(s.nombre) === normalizeCatalogName(sitio.tipoSitio))?.id,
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
      // El backend rechaza la confirmación de corrección cuando las observaciones cambiaron
      // (otro revisor las editó) o el árbol ya no está en revisión → se distingue del conflicto de versión.
      if (result?.error === 'correctionStale') {
        return {
          success: false,
          error: 'CORRECTION_STALE',
          message: result.message || 'El revisor cambió las observaciones; vuelve a corregir el árbol.',
        };
      }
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

// Extrae los mensajes de las acciones fallidas que devuelven los endpoints de
// feature/inconveniente, para no colapsar todo en un genérico "Error 400".
const extractFailedActionMessages = (result: any): string => {
  const failedTypes = ['notCreated', 'Not created', 'error', 'validation'];
  const actions: any[] =
    result?.response?.operationReport?.report?.features?.failed ||
    result?.response?.actions ||
    result?.res?.actions ||
    [];
  const messages = actions
    .filter(a => a?.message && (failedTypes.includes(a?.typeAction) || a?.ok === false))
    .map(a => a.message);
  return messages.length ? messages.join(' | ') : '';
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
      const detail = extractFailedActionMessages(result);
      return {
        success: false,
        error: 'API_ERROR',
        message: result.message || detail || `Error ${response.status} al actualizar características`,
      };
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
    // Se envía UN inconveniente por petición, en secuencia. El backend actual procesa
    // cada petición con un solo UPDATE (sin paralelismo) y así no entra en deadlock.
    // Tras desplegar la corrección del backend (transacción) se puede volver a 1 petición.
    const entries = Object.entries(data);
    for (const [key, value] of entries) {
      const response = await fetch(API_CONFIG.TREE.INCONVENIENCE_UPDATE(treeId), {
        method: 'POST',
        headers,
        body: JSON.stringify({ [key]: value }),
      });

      const result = await response.json();

      if (!response.ok) {
        const detail = extractFailedActionMessages(result);
        return {
          success: false,
          error: 'API_ERROR',
          message: result.message || detail || `Error ${response.status} al actualizar inconvenientes`,
        };
      }
    }

    return { success: true };
  } catch (error) {
    console.error('Error updating inconveniences:', error);
    return { success: false, error: 'NETWORK_ERROR', message: 'Error de conexión' };
  }
};

/**
 * Transform form to tree table format
 */
const transformFormToTreeTable = (
  form: RegisterTreeForm,
  options?: { preserveRegistrationStatus?: boolean }
): Record<string, any> => {
  const base: Record<string, any> = {
    especieId: form.especieId,
    alive: form.estadoActual === 'Vivo',
    commit: form.comentario,
    referencia_ubicacion: form.referencia_ubicacion || null,
    prioridadAtencion: form.prioridadAtencion || null,
  };
  // preserveRegistrationStatus (corrección técnica): NO enviar estado — el backend conserva
  // 'en_revision' hasta que el admin re-verifique. En cualquier otro caso enviamos estadoRegistro
  // (3 estados); el backend solo lo aplica si el usuario es admin (lo ignora para no-admins).
  if (!options?.preserveRegistrationStatus) {
    const estadoEnum = labelToEnum(form.estadoRegistro);
    base.estadoRegistro = estadoEnum;
    base.treeVerified = estadoEnum === REGISTRATION_STATUS.VERIFICADO;
    // El backend solo persiste observaciones en 'en_revision' (en otros estados las limpia).
    if (estadoEnum === REGISTRATION_STATUS.EN_REVISION) {
      base.observacionesRevision = cleanRevisionObservations(form.observacionesRevision);
    }
  }
  return base;
};

/**
 * Construye el payload de clasificación del sitio para POST /site/register-site (backend createSite).
 *
 * El backend EXIGE `sitio` y `acronimoSitio`: sin `acronimoSitio` responde 'warning' y NO actualiza
 * la clasificación (eje verde/emplazamiento). Ubica el siteTenant por (idSitio, tenantId), por eso
 * se envía `tenantId`. `acronimoSitio`/`seccion` usan los defaults del registro móvil ('GPS'/'S1');
 * todos los árboles registrados desde el móvil usan esa convención (Plus Code), así que no crea
 * secciones extra. Contrato espejo del web: { sitio, seccion, idTipoZona, idTipoSitio, acronimoSitio }.
 */
const transformFormToSite = (
  form: RegisterTreeForm,
  tenantId?: number | null,
): Record<string, any> => {
  const payload: Record<string, any> = {
    sitio: form.sitio,
    acronimoSitio: 'GPS',
    seccion: 'S1',
  };
  if (form.ejeVerdeId !== undefined && form.ejeVerdeId !== null) payload.idTipoZona = form.ejeVerdeId;
  if (form.emplazamientoId !== undefined && form.emplazamientoId !== null) payload.idTipoSitio = form.emplazamientoId;
  if (tenantId !== undefined && tenantId !== null) payload.tenantId = tenantId;
  return payload;
};

// IDs de metaCaracterística por clave (catálogo sembrado, idéntico a la web).
// Respaldo cuando el catálogo local no resuelve una clave.
const META_FEATURE_ID_BY_KEY: Record<string, number> = {
  altitud: 1, longX: 2, latY: 3, cap: 4, dap: 5, ht: 6, hc: 7,
  copaNS: 8, copaEW: 9, follaje: 10, madurez: 11, floracion: 12,
  fructificacion: 13, fusteRectitud: 14, espaciamiento: 15,
  bifurcaciones: 16, inclArbol: 17, compInclArbol: 18,
};

/**
 * Transform form to features format for update.
 * El endpoint /feature/update-feature exige el metaFeatureId (`id`) por cada característica;
 * se resuelve por clave desde el catálogo local y, si falta, desde META_FEATURE_ID_BY_KEY.
 * Las características sin id resuelto se omiten (enviarlas sin id provoca 400).
 */
const transformFormToFeatures = async (form: RegisterTreeForm): Promise<Record<string, any>> => {
  // Clave de metaCaracterística -> valor del formulario (solo no vacíos)
  const valueByKey: Record<string, string> = {};
  if (form.lat) valueByKey['latY'] = form.lat;
  if (form.lng) valueByKey['longX'] = form.lng;
  if (form.altitud) valueByKey['altitud'] = form.altitud;
  if (form.diametro) valueByKey['dap'] = form.diametro;
  if (form.circunferencia) valueByKey['cap'] = form.circunferencia;
  if (form.alturaTotal) valueByKey['ht'] = form.alturaTotal;
  if (form.alturaComercial) valueByKey['hc'] = form.alturaComercial;
  if (form.bifurcaciones) valueByKey['bifurcaciones'] = form.bifurcaciones;
  if (form.inclArbol) valueByKey['inclArbol'] = form.inclArbol;
  if (form.compInclArbol) valueByKey['compInclArbol'] = form.compInclArbol;
  if (form.copaNS) valueByKey['copaNS'] = form.copaNS;
  if (form.copaEO) valueByKey['copaEW'] = form.copaEO;
  if (form.madurez) valueByKey['madurez'] = form.madurez;
  if (form.follaje) valueByKey['follaje'] = form.follaje;
  if (form.floracion) valueByKey['floracion'] = form.floracion;
  if (form.fructificacion) valueByKey['fructificacion'] = form.fructificacion;
  if (form.rectitud) valueByKey['fusteRectitud'] = form.rectitud;
  if (form.espacioCrec) valueByKey['espaciamiento'] = form.espacioCrec;

  const localMetaFeatures = await getLocalMetaFeatures();
  const idByKey = new Map(localMetaFeatures.map(mf => [mf.key, mf.id]));

  const features: Record<string, { id: number; value: string }> = {};
  for (const [key, value] of Object.entries(valueByKey)) {
    const id = idByKey.get(key) ?? META_FEATURE_ID_BY_KEY[key];
    if (!id) continue; // sin id no se puede actualizar; se omite
    features[key] = { id, value };
  }
  return features;
};

// Devuelve solo las entradas de `current` cuyo value difiere (o no existe) en `original`.
// Sirve tanto para features ({key:{id,value}}) como para inconvenientes ({key:{categorytype,value}}),
// porque en ambos la key identifica la selección y el value el dato concreto.
const diffPayloadByKey = <T extends { value?: any }>(
  current: Record<string, T>,
  original: Record<string, T>,
): Record<string, T> => {
  const changed: Record<string, T> = {};
  for (const [key, item] of Object.entries(current)) {
    const prev = original[key];
    if (!prev || prev.value !== item.value) changed[key] = item;
  }
  return changed;
};

/**
 * Update an existing tree - sends to multiple endpoints like the web app
 * Endpoints: /tree/update-tree, /site/register-site, /feature/update-feature, /inconvenience/update-inconvenience
 */
export const updateTree = async (
  treeId: string,
  form: RegisterTreeForm,
  originalVersion?: number,
  reconcilePhotos = false,
  options?: {
    preserveRegistrationStatus?: boolean;
    // Solo correcciones desde "Por Corregir": confirma al backend que la corrección fue aplicada.
    markCorrectionApplied?: boolean;
    // Snapshot de las observaciones contra las que se corrigió (anti-stale en backend).
    correctionObservationSnapshot?: string | null;
  }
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

    // Estado actual en el servidor: se usa para enviar SOLO los campos modificados en
    // características e inconvenientes (evita entradas de historial falsas y reduce locks).
    // Si no se puede obtener, se hace fallback a enviar todo (comportamiento previo).
    let originalForm: RegisterTreeForm | null = null;
    // UUID del árbol en el servidor: requerido por los endpoints de fotos
    // (/tree-photos), que no aceptan el `code`.
    let serverTreeId: string | undefined;
    try {
      const original = await getTreeById(treeId);
      if (original.success && original.data) {
        originalForm = transformServerToForm(original.data);
        serverTreeId = (original.data as TreeServerData).id;
      }
    } catch {
      originalForm = null;
    }

    // 0. Resolver taxonomía nueva/pendiente a ids del servidor antes de actualizar: editar un árbol
    //    y asignarle familia/especie/nombre común nuevos debe crearlos (el backend no lo hace inline)
    //    y nunca enviar un id local. Cubre edición online y la sync de pending_update (ambas pasan
    //    por aquí). Para taxonomía ya existente (ids positivos) no hace llamadas de red.
    const authHeaders = await getAuthHeaders();
    const { specieId: resolvedSpecieId } = await resolveServerTaxonomy(form, authHeaders);
    const resolvedForm: RegisterTreeForm = { ...form, especieId: resolvedSpecieId };
    await registerNewPseudonymIfNeeded(resolvedForm, resolvedSpecieId, authHeaders);

    // 1. Update tree table (species, alive, verified)
    const treeData = {
      ...transformFormToTreeTable(resolvedForm, options),
      version: originalVersion,
      // Confirmación de corrección aplicada (solo "Por Corregir"): el snapshot deja que el backend
      // valide que la corrección corresponde a las observaciones vigentes.
      ...(options?.markCorrectionApplied
        ? {
            correctionApplied: true,
            correctionObservationSnapshot: options.correctionObservationSnapshot ?? null,
          }
        : {}),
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

    // La corrección quedó desactualizada (el revisor cambió las observaciones): no continuar el resto
    // de endpoints; el árbol seguirá pendiente y reaparecerá en "Por Corregir" con las observaciones nuevas.
    if (treeResult.error === 'CORRECTION_STALE') {
      return {
        success: false,
        error: 'CORRECTION_STALE',
        message: treeResult.message || 'El revisor cambió las observaciones; vuelve a corregir el árbol.',
      };
    }

    // 2. Update site classification (eje verde / emplazamiento) si hay clasificación seleccionada.
    // Se envía con el contrato del backend (sitio + acronimoSitio + tenantId), sin lo cual el
    // endpoint descartaba silenciosamente la clasificación.
    const tenantId = await StorageService.getSelectedTenantId();
    const siteData = transformFormToSite(form, tenantId);
    if (siteData.idTipoZona !== undefined || siteData.idTipoSitio !== undefined) {
      const siteResult = await updateSiteTable(siteData, headers);
      results.push(siteResult);
    }

    // 3. Update features/characteristics: solo las que cambiaron respecto al servidor.
    // (cada feature requiere su metaFeatureId, resuelto en transformFormToFeatures)
    const currentFeatures = await transformFormToFeatures(form);
    const featuresData = originalForm
      ? diffPayloadByKey(currentFeatures, await transformFormToFeatures(originalForm))
      : currentFeatures;
    if (Object.keys(featuresData).length > 0) {
      const featuresResult = await updateFeatures(treeId, featuresData, headers);
      results.push(featuresResult);
    }

    // 4. Update inconveniences (fitosanitario, enfermedades, riesgos): solo los que cambiaron.
    // buildInconveniencesBody resuelve el categorytype (id_ctgT) que exige el endpoint.
    const categoryTypes = (await fetchCategoryTypes(await getAuthHeaders())).res;
    const currentInconveniences = buildInconveniencesBody(form, categoryTypes);
    const inconveniencesData = originalForm
      ? diffPayloadByKey(currentInconveniences, buildInconveniencesBody(originalForm, categoryTypes))
      : currentInconveniences;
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

    // 5. Reconciliar fotos (borrar quitadas, subir nuevas) usando los endpoints
    // dedicados de /tree-photos. Se hace SOLO tras confirmar que los datos se
    // guardaron OK (evita modificar fotos en el servidor cuando el árbol terminará
    // marcado como pendiente local y se re-sincronizaría, duplicando subidas).
    // reconcilePhotos garantiza que el caller cargó el set actual del servidor.
    if (reconcilePhotos) {
      try {
        const photoUris = form.photoUris || [];
        const principalUri = photoUris.length > 0
          ? photoUris[Math.min(Math.max(form.principalPhotoIndex ?? 0, 0), photoUris.length - 1)]
          : undefined;
        await reconcileTreePhotos(serverTreeId, photoUris, principalUri);
      } catch (photoError) {
        console.error('Error reconciling tree photos:', photoError);
        return {
          success: false,
          error: 'PHOTO_SYNC_ERROR',
          message: 'Los datos se actualizaron, pero hubo un problema al guardar las fotos. Vuelve a intentarlo.',
        };
      }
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

    // Completitud estructural: /feature/:id (getFeatureByID) responde _dataType:'full' con arrays
    // de attributes/inconveniences; el popup trae attributes:null. Sin la forma completa NO se debe
    // marcar el árbol como "listo para editar" (abriría el formulario con bloques vacíos).
    const props = (responseData as any).properties ?? {};
    const complete =
      props._dataType === 'full' &&
      Array.isArray(props.attributes) &&
      Array.isArray(props.inconveniences) &&
      (serverData.especie?.id ?? 0) > 0 &&
      (serverData.sitio?.id ?? 0) > 0;

    return {
      success: true,
      data: serverData,
      complete,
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
