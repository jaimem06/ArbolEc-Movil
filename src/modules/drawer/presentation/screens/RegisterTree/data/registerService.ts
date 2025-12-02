import { BASE_URL } from '@env';
import SecureStorage from '@modules/auth/data/secureStorage';
import { RegisterTreeForm } from '../types';

export interface MetaFeature {
  id_mc: number;
  key: string;
  nombre: string;
  tipo_dato: string;
  u_medida: string | null;
}

/**
 * Metadatos para endpoints de /inconvenience/
 */
export interface CategoryType {
  id_ctgT: number;
  key: string;
  descripcion: string;
  enum: { id: number; value: string;[key: string]: any }[] | null;
}

// IDs de category-type que el backend trata como texto libre (inforExtra)
// Según tu documentación: [86, 87, 88, 89, 90, 91, 92]
const idOthersfield = [86, 87, 88, 89, 90, 91, 92];

// --- Interfaces de Respuesta API ---

interface ApiHeaders {
  'Content-Type': 'application/json';
  Authorization: string;
  [key: string]: string;
}

interface SiteApiResponse {
  id_s: number;
  typeAction: 'creation' | 'warning';
  [key: string]: any;
}

interface TreeApiResponse {
  action: 'created';
  tree: string; // uuid del árbol creado
}

interface FeatureApiResponse {
  actions: {
    typeAction: 'creation' | 'warning' | 'error';
    [key: string]: any;
  }[];
}

interface InconvenienceApiResponse {
  actions: {
    state: 'created' | 'updated' | 'error';
    [key: string]: any;
  }[];
}

// --- Helper de Autenticación y Fetch ---

/**
 * Obtiene los headers de autenticación.
 */
const getAuthHeaders = async (): Promise<ApiHeaders> => {
  const token = await SecureStorage.getToken();
  if (!token) {
    throw new Error('Token de autenticación no encontrado.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
};

/**
 * Wrapper genérico para fetch con autenticación.
 */
const apiFetch = async <T>(
  endpoint: string,
  options: RequestInit = {},
  headers: ApiHeaders
): Promise<T> => {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error(
      `Error en ${options.method || 'GET'} ${endpoint}:`,
      response.status,
      errorBody
    );
    throw new Error(
      `Error de API (${response.status}): ${errorBody || response.statusText
      }`
    );
  }

  return (await response.json()) as T;
};

// --- Funciones de Metadatos (Requeridas antes de Pasos 4 y 5) ---

/**
 * (Paso 6) Obtiene las meta-características (para Paso 4)
 */
export const fetchMetaFeatures = (
  headers: ApiHeaders
): Promise<{ res: MetaFeature[] }> => {
  return apiFetch<{ res: MetaFeature[] }>(
    '/meta-feature',
    { method: 'GET' },
    headers
  );
};

/**
 * (Paso 6) Obtiene los tipos de categoría (para Paso 5)
 */
export const fetchCategoryTypes = (
  headers: ApiHeaders
): Promise<{ res: CategoryType[] }> => {
  return apiFetch<{ res: CategoryType[] }>(
    '/category-type',
    { method: 'GET' },
    headers
  );
};

// --- Funciones de Registro (Pasos 1-5) ---

/**
 * (Paso 1) Crea o verifica el Sitio.
 */
export const registerSite = (
  formData: RegisterTreeForm,
  headers: ApiHeaders
): Promise<SiteApiResponse> => {
  const body = {
    sitio: formData.sitio,
    seccion: formData.seccion,
    tipoSitio: formData.tipoSitio,
    idParroquia: formData.parroquiaId,
    acronimoSitio: formData.acronimo,
  };

  return apiFetch<SiteApiResponse>(
    '/site/register-site',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    headers
  );
};

/**
 * (Paso 2) Crea el Árbol.
 */
export const registerTree = (
  formData: RegisterTreeForm,
  siteId: number,
  headers: ApiHeaders
): Promise<TreeApiResponse> => {
  const body = {
    acronym: formData.acronimo,
    recorded: formData.colector,
    specield: formData.especieId,
    siteld: siteId,
    commit: formData.comentario,
    photo: null, // TODO: Implementar subida de fotos si es necesario
    treeVerified: formData.estadoRegistro === 'Verificado', // Convertir a booleano
    alive: formData.estadoActual === 'Vivo', // Convertir a booleano
  };

  return apiFetch<TreeApiResponse>(
    '/tree/register-tree',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    headers
  );
};

/**
 * (Paso 3) Registra nuevos pseudónimos (nombres comunes).
 */
export const registerPseudonyms = (
  pseudonyms: { nombreComun: string; nombreCientifico: string }[],
  headers: ApiHeaders
): Promise<any> => {
  const body = {
    data: pseudonyms,
  };

  return apiFetch(
    '/pseudonym/register-pseudonym-batch',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    headers
  );
};

/**
 * (Paso 4) Añade las Features (mediciones) al árbol.
 */
export const registerFeatures = (
  treeId: string,
  formData: RegisterTreeForm,
  metaFeatures: MetaFeature[],
  headers: ApiHeaders
): Promise<FeatureApiResponse> => {
  // Mapeo de claves del formulario (types.ts) a claves de la API ()
  const featureMap: { [key: string]: string | undefined } = {
    altitud: formData.altitud,
    longX: formData.lng, // usa longX
    lat: formData.lat, // usa lat (no latY)
    cap: formData.circunferencia, // usa cap
    dap: formData.diametro, // usa dap
    ht: formData.alturaTotal, // usa ht
    hc: formData.alturaComercial, // usa hc
    copaNS: formData.copaNS,
    copaEW: formData.copaEO, // usa copaEW
    follaje: formData.follaje,
    madurez: formData.madurez,
    floracion: formData.floracion,
    fructificacion: formData.fructificacion,
    fusteRectitud: formData.rectitud, // usa fusteRectitud
    espaciamiento: formData.espacioCrec, // usa espaciamiento
  };

  const body: {
    [key: string]: { id: number; value: string; verified: null };
  } = {};

  metaFeatures.forEach((mf) => {
    const formValue = featureMap[mf.key];
    // Añadir solo si tenemos un valor en el formulario y existe en los metadatos
    if (formValue && formValue.trim() !== '') {
      body[mf.key] = {
        id: mf.id_mc,
        value: formValue,
        verified: null,
      };
    }
  });

  return apiFetch<FeatureApiResponse>(
    `/feature/update-feature/${treeId}`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    headers
  );
};

/**
 * (Paso 5) Añade Inconvenientes (estado fitosanitario, riesgos y texto libre).
 */
export const registerInconveniences = (
  treeId: string,
  formData: RegisterTreeForm,
  categoryTypes: CategoryType[],
  headers: ApiHeaders
): Promise<InconvenienceApiResponse> => {
  // Mapeo de claves del formulario (types.ts) a claves de la API (backend keys)
  const inconvenienceMap: { [key: string]: string } = {
    // Fitosanitario (P5 Enums)
    calidadRaiz: formData.fitosanitario.raiz,
    calidadFuste: formData.fitosanitario.fuste,
    calidadCorteza: formData.fitosanitario.corteza,
    calidadRamas: formData.fitosanitario.ramas,
    calidadHojas: formData.fitosanitario.hojas,
    calidadCima: formData.fitosanitario.cima,
    calidadCopa: formData.fitosanitario.copa,

    // Riesgos Enums (P5)
    rsgoCaida: formData.riesgos.caida,
    rsgoAfeccionConstr: formData.riesgos.construcciones,
    rsgoInterfCirculacion: formData.riesgos.circulacion, // Corregido del "rsgolnterfCirculacion"
    rsgoRedesElectricas: formData.riesgos.redesAereas, // Mapeado desde 'redesAereas'
    rsgoInfraestructura: formData.riesgos.danoRaices, // Mapeado desde 'danoRaices' (P5)

    // Campos de Texto Libre (mapeados a las keys "otros" del backend)
    enfermOtra: formData.enfermedades,
    plgOtras: formData.plagas,
    probFisicosOtros: formData.problemasFisicos,
    riesgoOtros: formData.riesgos.otros,
    recomOtros: formData.acciones,

    // NOTA: ubicEnfermedades y ubicPlagas (de StepHealthRisks) no tienen
    // claves "otros" mapeadas en tu documentación. Si existen, deben añadirse aquí.
  };

  const body: {
    [key: string]: { categorytype: number; value: string };
  } = {};

  categoryTypes.forEach((ct) => {
    const formValueString = inconvenienceMap[ct.key];

    // Omitir si no hay valor en el formulario
    if (!formValueString || formValueString.trim() === '') {
      return;
    }

    // Verificar si es un campo de texto libre ("otros")
    const isFreeTextField = idOthersfield.includes(ct.id_ctgT);

    if (isFreeTextField) {
      // Caso 1: Es texto libre. Enviar el string directamente.
      body[ct.key] = {
        categorytype: ct.id_ctgT,
        value: formValueString,
      };
    } else if (ct.enum) {
      // Caso 2: Es un enum. Buscar el ID del enum.
      const enumEntry = ct.enum.find(
        (e) => e.value.toLowerCase() === formValueString.toLowerCase()
      );

      if (enumEntry) {
        body[ct.key] = {
          categorytype: ct.id_ctgT,
          value: String(enumEntry.id), // Enviar el ID del enum como string
        };
      }
    }
  });

  return apiFetch<InconvenienceApiResponse>(
    `/inconvenience/update-inconvenience/${treeId}`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    headers
  );
};

// --- Orquestador Principal ---

/**
 * Ejecuta el flujo de registro completo en el orden requerido por el .
 */
export const submitFullRegistration = async (
  formData: RegisterTreeForm
): Promise<string> => {
  try {
    const headers = await getAuthHeaders();

    // 1. Obtener metadatos necesarios
    const [metaFeaturesRes, categoryTypesRes] = await Promise.all([
      fetchMetaFeatures(headers),
      fetchCategoryTypes(headers),
    ]);
    const metaFeatures = metaFeaturesRes.res;
    const categoryTypes = categoryTypesRes.res;

    // 2. (Paso 1 ) Registrar Sitio
    const siteResponse = await registerSite(formData, headers);
    const siteId = siteResponse.id_s;

    // 3. (Paso 2 ) Registrar Árbol
    const treeResponse = await registerTree(formData, siteId, headers);
    const treeId = treeResponse.tree;

    // 4. (Paso 3 ) Registrar Pseudónimo si es nuevo
    // (Asumiendo que nombreComunId no existe si el nombre común es nuevo)
    if (!formData.nombreComunId && formData.nombreComun && formData.especie) {
      await registerPseudonyms(
        [
          {
            nombreComun: formData.nombreComun,
            nombreCientifico: formData.especie,
          },
        ],
        headers
      );
    }
    // TODO: Manejar el caso de 'acronimo' nuevo si es necesario,
    // el no especifica un endpoint para registrar acrónimos.

    // 5. (Pasos 4 y 5 ) Registrar Features e Inconveniences en paralelo
    await Promise.all([
      registerFeatures(treeId, formData, metaFeatures, headers),
      registerInconveniences(treeId, formData, categoryTypes, headers),
    ]);

    return `Árbol ${treeId} registrado exitosamente.`;
  } catch (error: any) {
    console.error('Error en el registro completo:', error);
    throw new Error(error.message || 'Ocurrió un error durante el registro.');
  }
};