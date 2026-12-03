import { API_CONFIG } from '../../../../../../config/apiConfig';
import SecureStorage from '@modules/auth/data/secureStorage';
import { hasInternetConnection } from '../../../../../../utils/networkService';
import { StorageService } from '@utils/storage';
import { RegisterTreeForm } from '../../RegisterTree/types';
import { labelToEnum, cleanRevisionObservations, REGISTRATION_STATUS } from '../../RegisterTree/utils/registrationStatus';

import { reconcileTreePhotos, resolveServerTaxonomy, registerNewPseudonymIfNeeded, getAuthHeaders } from '../../RegisterTree/data/registerService';
import { getApiErrorCode, getApiUserMessage } from '@utils/apiErrorCodes';
import { handleAccountDisabledResponse } from '@services/sessionGuard';

export interface TreeApiResponse {
  success: boolean;
  data?: any;
  message?: string;
  error?: string;
  complete?: boolean;
  /** HTTP status del rechazo del backend (solo cuando `success` es false por respuesta del servidor). */
  status?: number;
  /** Body JSON del rechazo, para que el sync lo clasifique (`error`, `userMessage`, `retryable`). */
  body?: any;
  /** Avisos no bloqueantes del servidor (p. ej. zona/emplazamiento no guardados por sitio ambiguo). */
  warnings?: string[];
  /** Clasificación del sitio resuelta por el servidor en register-site (puede diferir de la pedida). */
  siteConfig?: { idTipoZona: number | null; idTipoSitio: number | null };
}

/**
 * Rechazo del backend como TreeApiResponse. Conserva status y body para que `syncLocalTree` lo
 * convierta en ApiError y `classifySyncError` decida por `body.error` (p. ej. 403 updateNotAllowed =
 * rechazo definitivo por permiso, no "tenant equivocado"). Dispara el cierre de sesión ante 401
 * accountDisabled.
 */
const rejectedResponse = (status: number, body: any, fallbackMessage: string): TreeApiResponse => {
  handleAccountDisabledResponse(status, body);
  return {
    success: false,
    error: getApiErrorCode(body) || 'API_ERROR',
    message: getApiUserMessage(body) || body?.message || fallbackMessage,
    status,
    body: body ?? null,
  };
};

export interface TreeServerData {
  // Campos de la ficha que no representa el resumen anidado de TreeServerData.
  formData?: Partial<RegisterTreeForm>;
  id: string;
  codigo: string;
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
 * Build headers with auth token
 */
const buildHeaders = async (): Promise<HeadersInit> => {
  const token = await SecureStorage.getToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  // Sin `x-tenant-id`: ninguna ruta de la API la lee ya. Editar, borrar o subir fotos se decide por
  // el tenant del árbol guardado en la BD, y registrar por el tenant activo del JWT.

  return headers;
};

interface FeatureApiResponse {
  properties: {
    _dataType?: string;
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
      zoneType?: string;
      siteType?: string;
      section: string;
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
    estadoRegistro?: string;
    observacionesRevision?: RegisterTreeForm['observacionesRevision'];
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
      if (attr?.value != null) return String(attr.value);
    }
    return '';
  };

  const getInconvenienceValue = (categoryName: string, typeKey: string): string => {
    const inc = props.inconveniences?.find(
      i => i.name === categoryName && i.type?.key === typeKey
    );
    return inc?.type?.value || '';
  };

  const getInconveniencesByCategory = (categoryName: string): string => {
    const incs = props.inconveniences?.filter(i => i.name === categoryName) || [];
    return incs.map(i => i.type?.description || i.type?.key).filter(Boolean).join(', ');
  };

  const isVerified = props.treeVerified === true || props.treeVerified === 'Y';

  return {
    id: props.id,
    codigo: props.code,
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
    formData: {
      // Mantener cadenas y valores cero; no sustituir mediciones ausentes por ceros.
      lat: getAttrValue('latY', 'latitud', 'lat'),
      lng: getAttrValue('longX', 'longitud', 'lng'),
      altitud: getAttrValue('altitud'),
      diametro: props.dap != null ? String(props.dap) : getAttrValue('dap'),
      alturaTotal: props.ht != null ? String(props.ht) : getAttrValue('ht'),
      alturaComercial: getAttrValue('hc'),
      copaNS: getAttrValue('copaNS', 'copa_ns'),
      copaEO: getAttrValue('copaEW', 'copa_ew', 'copaEO'),
      circunferencia: getAttrValue('cap'),
      bifurcaciones: getAttrValue('bifurcaciones') || '1',
      inclArbol: getAttrValue('inclArbol'),
      compInclArbol: getAttrValue('compInclArbol'),
      ejeVerde: props.site?.zoneType || '',
      emplazamiento: props.site?.siteType || '',
      referencia_ubicacion: props.locationReference || '',
      prioridadAtencion: props.prioridadAtencion || '',
      estadoRegistro: props.estadoRegistro || (isVerified ? 'verificado' : 'no_verificado'),
      observacionesRevision: props.observacionesRevision,
      tipoEnfermedad: getInconvenienceValue('Estado fitosanitario', 'tipoEnfermedad'),
      nivelRiesgoGeneral: ['nivelRiesgoGeneral', 'generalRiskLevel', 'nivel_riesgo_general', 'disabled_generalRiskLevel']
        .map(key => getInconvenienceValue('Riesgos potenciales', key)).find(Boolean) || '',
    },
  };
};

// Transform server data to form format
const extractStringValue = (val: any): string => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    return val.nombre_cientifico || val.nombre_comun || val.familia || val.nombre || val.descripcion || val.label || '';
  }
  return String(val);
};

export const transformServerToForm = (item: any): RegisterTreeForm => {
  // /feature se normaliza a TreeServerData anidado; otros callers usan campos planos.
  // Hidratar ambas formas evita guardar una ficha descargada con mediciones vacías.
  if (item.ubicacion && item.caracteristicas) {
    const tree: TreeServerData = item;
    const text = (value: unknown): string => value == null ? '' : String(value);
    item = {
      ...item,
      familia: tree.especie?.familia?.nombre,
      familiaId: tree.especie?.familia?.id,
      especie: tree.especie?.nombre_cientifico,
      especieId: tree.especie?.id,
      nombreComun: tree.especie?.nombre_comun,
      sitio: tree.sitio?.nombre,
      sitioId: tree.sitio?.id,
      estadoActual: tree.estado,
      photoUris: tree.fotos,
      lat: text(tree.ubicacion.latitud),
      lng: text(tree.ubicacion.longitud),
      altitud: text(tree.ubicacion.altitud),
      diametro: text(tree.caracteristicas.dap),
      alturaTotal: text(tree.caracteristicas.alturaTotal),
      alturaComercial: text(tree.caracteristicas.alturaComercial),
      copaNS: text(tree.caracteristicas.copaNS),
      copaEO: text(tree.caracteristicas.copaEW),
      madurez: tree.caracteristicas.madurez,
      follaje: tree.caracteristicas.follaje,
      floracion: tree.caracteristicas.floracion,
      fructificacion: tree.caracteristicas.fructificacion,
      rectitud: tree.caracteristicas.rectitud,
      espacioCrec: tree.caracteristicas.espaciamiento,
      tipoEnfermedad: tree.fitosanitario?.tipoEnfermedad,
      enfermedades: tree.fitosanitario?.enfermedades,
      ubicEnfermedades: tree.fitosanitario?.ubicEnfermedades,
      plagas: tree.fitosanitario?.plagas,
      ubicPlagas: tree.fitosanitario?.ubicPlagas,
      problemasFisicos: tree.fitosanitario?.problemasFisicos,
      acciones: tree.fitosanitario?.acciones,
      ...tree.formData,
    };
  }
  return {
    familia: extractStringValue(item.familia),
    especie: extractStringValue(item.especie),
    nombreComun: extractStringValue(item.nombreComun),
    familiaId: item.familiaId,
    especieId: item.especieId,
    nombreComunId: item.nombreComunId,
    sitio: extractStringValue(item.sitio),
    sitioId: item.sitioId,
    ejeVerde: extractStringValue(item.ejeVerde),
    ejeVerdeId: item.ejeVerdeId,
    emplazamiento: extractStringValue(item.emplazamiento),
    emplazamientoId: item.emplazamientoId,
    estadoActual: extractStringValue(item.estadoActual) || 'Vivo',
    estadoRegistro: extractStringValue(item.estadoRegistro) || 'No verificado',
    colector: extractStringValue(item.colector),
    comentario: extractStringValue(item.comentario),
    referencia_ubicacion: item.referencia_ubicacion || '',
    prioridadAtencion: item.prioridadAtencion || '',
    observacionesRevision: item.observacionesRevision,
    photoUris: item.photoUris || [],

    lat: item.lat || '',
    lng: item.lng || '',
    altitud: item.altitud || '',

    circunferencia: item.circunferencia || '',
    diametro: item.diametro || '',
    alturaTotal: item.alturaTotal || '',
    alturaComercial: item.alturaComercial || '',
    copaNS: item.copaNS || '',
    copaEO: item.copaEO || '',
    bifurcaciones: item.bifurcaciones || '1',
    inclArbol: item.inclArbol || '',
    compInclArbol: item.compInclArbol || '',
    follaje: item.follaje || '',
    madurez: item.madurez || '',
    floracion: item.floracion || '',
    fructificacion: item.fructificacion || '',
    rectitud: item.rectitud || '',
    espacioCrec: item.espacioCrec || '',

    fitosanitario: {
      raiz: item.fitosanitario?.raiz || '',
      fuste: item.fitosanitario?.fuste || '',
      corteza: item.fitosanitario?.corteza || '',
      ramas: item.fitosanitario?.ramas || '',
      hojas: item.fitosanitario?.hojas || '',
      cima: item.fitosanitario?.cima || '',
      copa: item.fitosanitario?.copa || '',
    },
    tipoEnfermedad: item.tipoEnfermedad || '',
    enfermedades: item.enfermedades || '',
    ubicEnfermedades: item.ubicEnfermedades || '',
    plagas: item.plagas || '',
    ubicPlagas: item.ubicPlagas || '',
    problemasFisicos: item.problemasFisicos || '',

    // Riesgos
    riesgos: {
      caida: item.riesgos?.caida || '',
      construcciones: item.riesgos?.construcciones || '',
      circulacion: item.riesgos?.circulacion || '',
      redesAereas: item.riesgos?.redesAereas || '',
      danoRaices: item.riesgos?.danoRaices || '',
      otros: item.riesgos?.otros || '',
    },
    nivelRiesgoGeneral: item.nivelRiesgoGeneral || '',
    acciones: item.acciones || '',
    codigoTemporal: item.codigoTemporal || '',
    codigoFinal: item.codigoFinal || '',
    googleCode: item.googleCode || '',
    googleCodeSuffix: item.googleCodeSuffix || '',
    codeMode: item.codeMode || 'PLUS_CODE',
  };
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
      return rejectedResponse(response.status, result, `Error ${response.status}`);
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
    // register-site responde { message, action: { typeAction, message, idTipoZona, idTipoSitio,
    // skippedFields? } }. En un 400 el motivo real está en action.message (message es genérico).
    const action = result && typeof result.action === 'object' && result.action ? result.action : null;

    if (!response.ok) {
      const rejected = rejectedResponse(response.status, result, `Error ${response.status}`);
      if (typeof action?.message === 'string' && action.message.trim() && !getApiUserMessage(result)) {
        rejected.message = action.message;
      }
      return rejected;
    }

    if (action?.typeAction === 'error') {
      // Rechazo con 200 (formato antiguo): tratarlo igual que un 400 para no dar por guardado el sitio.
      return { success: false, error: 'SITE_ERROR', message: action.message || 'No se pudo guardar el sitio.', body: result };
    }

    const toId = (value: unknown): number | null => {
      const num = Number(value);
      return Number.isFinite(num) && num > 0 ? num : null;
    };
    const warnings: string[] = [];
    if (Array.isArray(action?.skippedFields) && action.skippedFields.length > 0) {
      // Caso "sitio ambiguo": varias configuraciones y ninguna con el acrónimo GPS. El servidor usó
      // la de acrónimo menor y NO escribió zona ni emplazamiento; avisar y guardar los suyos.
      warnings.push(
        typeof action.message === 'string' && action.message.trim()
          ? action.message
          : 'El servidor no guardó la zona ni el emplazamiento del sitio porque tiene varias configuraciones.',
      );
    }

    return {
      success: true,
      data: result.data ?? action,
      warnings: warnings.length > 0 ? warnings : undefined,
      siteConfig: action
        ? { idTipoZona: toId(action.idTipoZona), idTipoSitio: toId(action.idTipoSitio) }
        : undefined,
    };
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
      return rejectedResponse(response.status, result, `Error ${response.status}`);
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
      return rejectedResponse(response.status, result, `Error ${response.status}`);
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
const transformFormToTreeTable = (
  form: RegisterTreeForm,
  options?: { preserveRegistrationStatus?: boolean }
): Record<string, any> => {
  const base: Record<string, any> = {
    // El backend PUT /tree/update-tree desestructura `specieId` (no `especieId`). Con el nombre
    // equivocado el campo llegaba undefined y Sequelize lo omitia -> la especie nunca se actualizaba
    // en el servidor aunque cambiara localmente (portado de source 99f3ac6).
    specieId: form.especieId,
    alive: form.estadoActual === 'Vivo',
    commit: form.comentario,
  };
  // En correcciones NO enviamos estado: el backend preserva estadoRegistro='en_revision' hasta que el
  // admin re-verifique. En cualquier otro caso enviamos estadoRegistro (3 estados); el backend le da
  // precedencia sobre treeVerified y solo lo aplica si el usuario es admin (lo ignora para no-admins).
  if (!options?.preserveRegistrationStatus) {
    const estadoEnum = labelToEnum(form.estadoRegistro);
    base.estadoRegistro = estadoEnum;
    base.treeVerified = estadoEnum === REGISTRATION_STATUS.VERIFICADO ? 'Y' : 'N';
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
 * El backend EXIGE `sitio` y `acronimoSitio`: sin `acronimoSitio` responde 'warning' con HTTP 200
 * y NO crea ni actualiza nada (era el bug: se mandaba `{ nombre }` y el éxito era fantasma).
 * Ubica el siteTenant por (idSitio, tenantId), por eso se envía `tenantId`. `acronimoSitio`/
 * `seccion` usan los defaults del registro móvil ('GPS'/'S1'). Contrato espejo del web.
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
    if (form.tipoEnfermedad) inconveniences['tipoEnfermedad'] = { value: form.tipoEnfermedad, category: 1 };
  }

  // Enfermedades (Category 2) - these are chip/multi-select type
  if (form.enfermedades) inconveniences['enfermedades'] = { value: form.enfermedades, category: 2 };

  // Plagas (Category 4)
  if (form.plagas) inconveniences['plagas'] = { value: form.plagas, category: 4 };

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

  return inconveniences;
};

/**
 * Update an existing tree - sends to multiple endpoints like the web app
 * Endpoints: /tree/update-tree, /site/register-site, /feature/update-feature, /inconvenience/update-inconvenience
 */
/**
 * Devuelve solo las entradas de `current` cuyo value difiere (o no existe) en `original`.
 * Sirve para features ({key:{id,value}}) e inconvenientes ({key:{categorytype,value}}): en ambos
 * la key identifica la seleccion y el value el dato concreto.
 */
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

    // 0. Resolver taxonomia nueva/pendiente a ids del servidor antes de actualizar: editar un arbol
    //    y asignarle familia/especie/nombre comun nuevos debe crearlos (el backend no lo hace inline)
    //    y nunca enviar un id local. Cubre edicion online y la sync de pending_update (ambas pasan
    //    por aqui). Para taxonomia ya existente (ids positivos) no hace llamadas de red.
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

    // Estado actual en el servidor: base del diff de caracteristicas e inconvenientes. Si no se
    // puede leer (red intermitente, 404), se hace fallback a enviar todo, que es el comportamiento
    // previo: perder el diff es aceptable, perder la edicion no.
    let originalForm: RegisterTreeForm | null = null;
    try {
      const original = await getTreeById(treeId);
      if (original.success && original.data) {
        originalForm = transformServerToForm(original.data);
      }
    } catch {
      originalForm = null;
    }

    // 2. Update site (if site data changed). Solo con nombre de sitio: el payload ahora siempre
    //    lleva acronimoSitio/seccion, así que el guard anterior (algún valor truthy) dispararía
    //    el POST aunque el formulario no tenga sitio.
    if (form.sitio && form.sitio.trim()) {
      const activeTenantId = await StorageService.getSelectedTenantId();
      const siteData = transformFormToSite(form, activeTenantId);
      const siteResult = await updateSiteTable(siteData, headers);
      results.push(siteResult);
    }

    // 3. Update features/characteristics: solo las que cambiaron respecto al servidor. Mandar
    //    todo generaba una entrada de historial en tb_caracteristica por cada campo en cada
    //    edicion, aunque no se hubiera tocado.
    const currentFeatures = transformFormToFeatures(form);
    const featuresData = originalForm
      ? diffPayloadByKey(currentFeatures, transformFormToFeatures(originalForm))
      : currentFeatures;
    if (Object.keys(featuresData).length > 0) {
      const featuresResult = await updateFeatures(treeId, featuresData, headers);
      results.push(featuresResult);
    }

    // 4. Update inconveniences (fitosanitario, enfermedades, riesgos): solo los que cambiaron.
    const currentInconveniences = transformFormToInconveniences(form);
    const inconveniencesData = originalForm
      ? diffPayloadByKey(currentInconveniences, transformFormToInconveniences(originalForm))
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
        // status/body: el sync los convierte en ApiError para clasificar 403 updateNotAllowed como
        // rechazo definitivo (sin reintentos) en vez de error transitorio.
        status: failedResult.status,
        body: failedResult.body,
      };
    }

    const warnings = results.flatMap(r => r.warnings ?? []);
    const siteConfig = results.find(r => r.siteConfig)?.siteConfig;

    // 5. Reconciliar fotos (borrar quitadas, subir nuevas) usando los endpoints
    // dedicados de /tree-photos. Se hace SOLO tras confirmar que los datos se
    // guardaron OK (evita modificar fotos en el servidor cuando el árbol terminará
    // marcado como pendiente local y se re-sincronizaría, duplicando subidas).
    // reconcilePhotos garantiza que el caller cargó el set actual del servidor.
    if (reconcilePhotos) {
      try {
        // URI de la principal (marcada o, por defecto, la primera) para que el reconcile la fije
        // en el server: si es foto nueva va como principalIndex al subir; si es remota, vía PATCH.
        const photoUris = form.photoUris || [];
        const principalUri = photoUris.length > 0
          ? photoUris[Math.min(Math.max(form.principalPhotoIndex ?? 0, 0), photoUris.length - 1)]
          : undefined;
        await reconcileTreePhotos(treeId, photoUris, principalUri);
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
      warnings: warnings.length > 0 ? warnings : undefined,
      siteConfig,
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
      // 403 detailNotAllowed: ficha completa sin asignación activa al tenant del árbol. El userMessage
      // del backend explica el motivo; la pantalla no debe tratarlo como "árbol no encontrado".
      return rejectedResponse(response.status, errorData, `Error ${response.status}: No se encontró el árbol`);
    }

    const data = await response.json();

    const responseData = data?.properties ? data : { properties: data };
    const props = responseData.properties;
    // /feature devuelve arrays vacíos cuando no hay características o inconvenientes.
    // Un árbol inexistente devuelve HTTP 200 con ambos en null; un popup es parcial.
    const complete = props != null
      && props.id === treeId
      && (props._dataType == null || props._dataType === 'full')
      && Array.isArray(props.attributes)
      && Array.isArray(props.inconveniences);
    if (!complete) {
      return {
        success: false,
        complete: false,
        error: 'DETAIL_INCOMPLETE',
        message: 'El servidor no devolvió el detalle completo de este árbol. Vuelve a intentarlo.',
      };
    }
    const serverData = transformFeatureResponseToServerData(responseData);

    return {
      success: true,
      data: serverData,
      complete: true,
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
