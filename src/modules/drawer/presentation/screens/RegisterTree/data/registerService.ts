import { API_CONFIG } from '../../../../../../config/apiConfig';
import SecureStorage from '@modules/auth/data/secureStorage';
import { RegisterTreeForm } from '../types';

export interface MetaFeature {
  id_mc: number;
  key: string;
  nombre: string;
  tipo_dato: string;
  u_medida: string | null;
}

// Metadata for inconvenience endpoints
export interface CategoryType {
  id_ctgT: number;
  key: string;
  descripcion: string;
  enum: { id: number; value: string;[key: string]: any }[] | null;
}

// Category IDs processed as free text (inforExtra) by backend
const idOthersfield = [86, 87, 88, 89, 90, 91, 92];

// --- API Response Interfaces ---

interface ApiHeaders {
  'Content-Type': 'application/json';
  Authorization: string;
  [key: string]: string;
}

interface SiteApiResponse {
  message: string;
  action: {
    typeAction: 'creation' | 'warning';
    message: string;
    id: number;
  };
}

interface TreeApiResponse {
  action: 'created';
  tree: string;
}

interface FamilyApiResponse {
  message?: string;
  action?: {
    typeAction: string;
    message: string;
    id: number;
  };
}

interface SpecieApiResponse {
  message?: string;
  action?: {
    typeAction: string;
    message: string;
    id: number;
  };
}

interface InconvenienceApiResponse {
  actions: {
    state: 'created' | 'updated' | 'error';
    [key: string]: any;
  }[];
}

interface UploadedPhoto {
  id_tp: number;
  idArbol: string;
  filename: string;
  url: string;
  originalName: string;
  size: number;
  order: number;
  createdAt: string;
}

interface TreePhotosUploadResponse {
  saved: boolean;
  message: string;
  photos: UploadedPhoto[];
}

const DEFAULT_TENANT_ID = 'loja';
const MAX_PHOTOS_PER_REQUEST = 6;

const getMimeTypeFromUri = (uri: string): string => {
  const normalized = uri.toLowerCase();
  if (normalized.endsWith('.png')) return 'image/png';
  if (normalized.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
};

const getFileNameFromUri = (uri: string, index: number): string => {
  const bySlash = uri.split('/').pop() || '';
  const byQuery = bySlash.split('?')[0];
  if (byQuery) return byQuery;

  const mime = getMimeTypeFromUri(uri);
  const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  return `photo_${index + 1}.${extension}`;
};

const compressPhotoForUpload = async (uri: string) => {
  return {
    uri,
    mimeType: getMimeTypeFromUri(uri),
  };
  // Compresión desactivada temporalmente hasta próximo build nativo.
  // Plan para reactivar:
  // 1) Instalar expo-image-manipulator
  // 2) Redimensionar a 1920px máx.
  // 3) Comprimir con calidad alta (ej. 0.82)
};

// --- Auth & Fetch Helper ---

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

const apiFetch = async <T>(
  endpoint: string,
  options: RequestInit = {},
  headers: ApiHeaders
): Promise<T> => {
  const fullUrl = endpoint.startsWith('http') ? endpoint : `${API_CONFIG.BASE_URL}${endpoint}`;
  console.log(`[API Request] Method: ${options.method || 'GET'} URL: ${fullUrl}`);

  const response = await fetch(fullUrl, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error(`[API Error] Status: ${response.status} URL: ${fullUrl} Body: ${errorBody}`);
    throw new Error(
      `Error de API (${response.status}): ${errorBody || response.statusText}`
    );
  }

  return (await response.json()) as T;
};

// --- Metadata Functions ---

export const fetchMetaFeatures = async (
  headers: ApiHeaders
): Promise<{ res: MetaFeature[] }> => {
  try {
    return await apiFetch<{ res: MetaFeature[] }>(
      API_CONFIG.METADATA.FEATURES,
      { method: 'GET' },
      headers
    );
  } catch (error) {
    console.warn('Warning: Failed to fetch meta-features:', error);
    return { res: [] };
  }
};

export const fetchCategoryTypes = async (
  headers: ApiHeaders
): Promise<{ res: CategoryType[] }> => {
  try {
    return await apiFetch<{ res: CategoryType[] }>(
      API_CONFIG.METADATA.CATEGORY_TYPES,
      { method: 'GET' },
      headers
    );
  } catch (error) {
    console.warn('Warning: Failed to fetch category types:', error);
    return { res: [] };
  }
};

// --- Taxonomy Registration ---

export const registerFamily = async (
  familyName: string,
  headers: ApiHeaders
): Promise<FamilyApiResponse> => {
  const body = { nombre: familyName };
  const fullUrl = API_CONFIG.TAXONOMY.FAMILY_REGISTER;
  console.log(`[API Request] Method: POST URL: ${fullUrl}`);

  const response = await fetch(fullUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const responseText = await response.text();

  if (response.ok) {
    const data = JSON.parse(responseText);
    let id = data?.action?.id || data?.res?.id_f || data?.id_f || data?.id;

    if (!id && (data?.action === 'created' || data?.message?.includes('creado'))) {
      const familiesResponse = await fetch(API_CONFIG.TAXONOMY.FAMILY, { headers });
      if (familiesResponse.ok) {
        const familiesData = await familiesResponse.json();
        const families = familiesData.res || familiesData;
        const createdFamily = families.find(
          (f: any) => f.nombre?.toLowerCase() === familyName.toLowerCase()
        );
        if (createdFamily) id = createdFamily.id_f;
      }
    }
    return {
      message: data?.message,
      action: id ? { typeAction: 'creation', message: 'Created', id } : undefined,
    };
  }

  if (response.status === 400) {
    try {
      const errorData = JSON.parse(responseText);
      if (errorData.message?.includes('ya registrada') || errorData.action === 'notCreated') {
        const familiesResponse = await fetch(API_CONFIG.TAXONOMY.FAMILY, { headers });
        if (familiesResponse.ok) {
          const familiesData = await familiesResponse.json();
          const families = familiesData.res || familiesData;
          const existingFamily = families.find(
            (f: any) => f.nombre?.toLowerCase() === familyName.toLowerCase()
          );

          if (existingFamily) {
            return {
              message: 'Familia encontrada',
              action: { typeAction: 'found', message: 'Found', id: existingFamily.id_f },
            };
          }
        }
      }
    } catch (e) {
      console.error('[Server Registration] Error parsing family response:', e);
    }
  }

  throw new Error(`Error de API (${response.status}): ${responseText}`);
};

export const registerSpecie = async (
  specieName: string,
  familyId: number,
  headers: ApiHeaders
): Promise<SpecieApiResponse> => {
  const body = {
    idFamilia: familyId,
    nombreCientifico: specieName,
    habilitado: true,
  };

  const fullUrl = API_CONFIG.TAXONOMY.SPECIE_REGISTER;
  console.log(`[API Request] Method: POST URL: ${fullUrl}`);

  const response = await fetch(fullUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const responseText = await response.text();

  if (response.ok) {
    const data = JSON.parse(responseText);
    let id = data?.action?.id || data?.res?.id_e || data?.id_e || data?.id;

    if (!id && (data?.action === 'created' || data?.message?.includes('creado'))) {
      const speciesResponse = await fetch(API_CONFIG.TAXONOMY.SPECIE_BY_FAMILY(familyId), { headers });
      if (speciesResponse.ok) {
        const speciesData = await speciesResponse.json();
        const species = speciesData.res || speciesData;
        const createdSpecie = species.find(
          (s: any) => s.nombre_cientifico?.toLowerCase() === specieName.toLowerCase()
        );
        if (createdSpecie) id = createdSpecie.id_e;
      }
    }
    return {
      message: data?.message,
      action: id ? { typeAction: 'creation', message: 'Created', id } : undefined,
    };
  }

  if (response.status === 400) {
    try {
      const errorData = JSON.parse(responseText);
      if (errorData.message?.includes('ya registrada') || errorData.action === 'notCreated') {
        const speciesResponse = await fetch(API_CONFIG.TAXONOMY.SPECIE_BY_FAMILY(familyId), { headers });
        if (speciesResponse.ok) {
          const speciesData = await speciesResponse.json();
          const species = speciesData.res || speciesData;
          const existingSpecie = species.find(
            (s: any) => s.nombre_cientifico?.toLowerCase() === specieName.toLowerCase()
          );

          if (existingSpecie) {
            return {
              message: 'Especie encontrada',
              action: { typeAction: 'found', message: 'Found', id: existingSpecie.id_e },
            };
          }
        }
      }
    } catch (e) {
      console.error('[Server Registration] Error parsing species response:', e);
    }
  }

  throw new Error(`Error de API (${response.status}): ${responseText}`);
};

// --- Registration Steps (1-5) ---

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
    API_CONFIG.GEO.SITE_REGISTER,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    headers
  );
};

export const registerTree = (
  formData: RegisterTreeForm,
  siteId: number,
  specieId: number | undefined,
  headers: ApiHeaders
): Promise<TreeApiResponse> => {
  const body = {
    acronym: formData.acronimo,
    recorded: formData.colector,
    specieId: specieId,
    siteId: siteId,
    commit: formData.comentario,
    photo: null,
    treeVerified: formData.estadoRegistro === 'Verificado',
    alive: formData.estadoActual === 'Vivo',
  };

  return apiFetch<TreeApiResponse>(
    API_CONFIG.TREE.REGISTER,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    headers
  );
};

export const registerPseudonyms = (
  pseudonyms: { nombreComun: string; nombreCientifico: string }[],
  headers: ApiHeaders
): Promise<any> => {
  const body = { data: pseudonyms };

  return apiFetch(
    API_CONFIG.TAXONOMY.PSEUDONYM_REGISTER_BATCH,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    headers
  );
};

export const registerTreePhotos = async (
  treeId: string,
  photoUris: string[],
  tenantId: string = DEFAULT_TENANT_ID,
): Promise<TreePhotosUploadResponse | null> => {
  if (!treeId || !photoUris?.length) return null;

  const token = await SecureStorage.getToken();
  if (!token) {
    throw new Error('Token de autenticación no encontrado.');
  }

  const photosToUpload = photoUris
    .filter((uri) => !!uri)
    .slice(0, MAX_PHOTOS_PER_REQUEST);

  if (photosToUpload.length === 0) return null;

  const preparedPhotos = await Promise.all(
    photosToUpload.map(async (uri) => {
      try {
        return await compressPhotoForUpload(uri);
      } catch {
        return {
          uri,
          mimeType: getMimeTypeFromUri(uri),
        };
      }
    })
  );

  const multipartBody = new FormData();

  preparedPhotos.forEach((photo, index) => {
    multipartBody.append('photos', {
      uri: photo.uri,
      name: getFileNameFromUri(photo.uri, index),
      type: photo.mimeType,
    } as any);
  });

  const response = await fetch(API_CONFIG.TREE.PHOTO_UPLOAD(treeId), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'multipart/form-data',
      'x-tenant-id': tenantId || DEFAULT_TENANT_ID,
    },
    body: multipartBody,
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Error de API (${response.status}): ${errorBody || response.statusText}`);
  }

  const payload = (await response.json()) as TreePhotosUploadResponse;
  const savedPhotosCount = Array.isArray(payload?.photos) ? payload.photos.length : 0;
  if (photosToUpload.length > 0 && savedPhotosCount === 0) {
    throw new Error('El servidor no confirmó el guardado de imágenes del árbol.');
  }

  return payload;
};

export const registerFeatures = async (
  treeId: string,
  formData: RegisterTreeForm,
  metaFeatures: MetaFeature[],
  headers: ApiHeaders
): Promise<unknown[]> => {
  const featureMap: { [key: string]: string | undefined } = {
    altitud: formData.altitud,
    longX: formData.lng,
    latY: formData.lat,
    cap: formData.circunferencia,
    dap: formData.diametro,
    ht: formData.alturaTotal,
    hc: formData.alturaComercial,
    copaNS: formData.copaNS,
    copaEW: formData.copaEO,
    follaje: formData.follaje,
    madurez: formData.madurez,
    floracion: formData.floracion,
    fructificacion: formData.fructificacion,
    fusteRectitud: formData.rectitud,
    espaciamiento: formData.espacioCrec,
  };

  const results: unknown[] = [];

  for (const mf of metaFeatures) {
    const formValue = featureMap[mf.key];
    if (!formValue || formValue.trim() === '') continue;

    const body = { id: mf.id_mc, value: formValue };
    const url = API_CONFIG.TREE.FEATURE_CREATE(treeId);
    try {
      const response = await apiFetch(
        url,
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
        headers
      );
      results.push(response);
    } catch (err) {
      console.warn(`[Features] Error creating ${mf.key}:`, err);
      results.push(null);
    }
  }
  return results;
};

export const registerInconveniences = async (
  treeId: string,
  formData: RegisterTreeForm,
  categoryTypes: CategoryType[],
  headers: ApiHeaders
): Promise<InconvenienceApiResponse> => {
  const body: {
    [key: string]: { categorytype: number; value: string; beforeValue: null };
  } = {};

  // 1. Enum Fields (Fitosanitario & Risks)
  const enumFieldsMap: { [key: string]: string } = {
    calidadRaiz: formData.fitosanitario.raiz,
    calidadFuste: formData.fitosanitario.fuste,
    calidadCorteza: formData.fitosanitario.corteza,
    calidadRamas: formData.fitosanitario.ramas,
    calidadHojas: formData.fitosanitario.hojas,
    calidadCima: formData.fitosanitario.cima,
    calidadCopa: formData.fitosanitario.copa,
    rsgoCaida: formData.riesgos.caida,
    rsgoAfeccionConstr: formData.riesgos.construcciones,
    rsgoInterfCirculacion: formData.riesgos.circulacion,
    rsgoRedesElectricas: formData.riesgos.redesAereas,
    rsgoInfraestructura: formData.riesgos.danoRaices,
  };

  for (const [apiKey, formValue] of Object.entries(enumFieldsMap)) {
    if (!formValue || formValue.trim() === '') continue;

    const matchingTypes = categoryTypes.filter(ct => ct.key === apiKey);
    if (matchingTypes.length === 0) continue;

    for (const ct of matchingTypes) {
      let enumValue = '';
      if (typeof ct.enum === 'string') {
        try {
          const parsed = JSON.parse(ct.enum);
          enumValue = Array.isArray(parsed) ? parsed[0]?.value || parsed[0] : ct.enum;
        } catch {
          enumValue = ct.enum;
        }
      }

      if (enumValue.toLowerCase().trim() === formValue.toLowerCase().trim()) {
        body[`${apiKey}_${ct.id_ctgT}`] = {
          categorytype: ct.id_ctgT,
          value: '',
          beforeValue: null,
        };
        break;
      }
    }
  }

  // 2. Multi-select Fields (with keyPrefix)
  const multiSelectFields: { formField: string; formValue: string; keyPrefix: string }[] = [
    { formField: 'enfermedades', formValue: formData.enfermedades, keyPrefix: 'enf' },
    { formField: 'ubicEnfermedades', formValue: formData.ubicEnfermedades, keyPrefix: 'enfUbic' },
    { formField: 'plagas', formValue: formData.plagas, keyPrefix: 'plg' },
    { formField: 'ubicPlagas', formValue: formData.ubicPlagas, keyPrefix: 'plgUbic' },
    { formField: 'problemasFisicos', formValue: formData.problemasFisicos, keyPrefix: 'prob' },
    { formField: 'acciones', formValue: formData.acciones, keyPrefix: 'recom' },
  ];

  for (const { formValue, keyPrefix } of multiSelectFields) {
    if (!formValue || formValue.trim() === '') continue;

    const selectedValues = formValue.split(',').map(v => v.trim()).filter(v => v);

    for (const selectedValue of selectedValues) {
      const matchingCt = categoryTypes.find(
        ct => ct.descripcion.toLowerCase().trim() === selectedValue.toLowerCase().trim() &&
          ct.key.startsWith(keyPrefix)
      );

      if (matchingCt) {
        body[`${matchingCt.key}_${matchingCt.id_ctgT}`] = {
          categorytype: matchingCt.id_ctgT,
          value: '',
          beforeValue: null,
        };
      }
    }
  }

  // 3. Free Text Fields
  const freeTextFields: { key: string; value: string; id_ctgT: number }[] = [
    { key: 'enfermOtra', value: formData.enfermedades, id_ctgT: 86 },
    { key: 'plgOtras', value: formData.plagas, id_ctgT: 88 },
    { key: 'probFisicosOtros', value: formData.problemasFisicos, id_ctgT: 90 },
    { key: 'riesgoOtros', value: formData.riesgos.otros, id_ctgT: 91 },
    { key: 'recomOtros', value: formData.acciones, id_ctgT: 92 },
  ];

  for (const { key, value, id_ctgT } of freeTextFields) {
    if (!value || value.trim() === '') continue;

    const selectedValues = value.split(',').map(v => v.trim()).filter(v => v);
    const nonCatalogValues = selectedValues.filter(sv =>
      !categoryTypes.some(ct => ct.descripcion.toLowerCase().trim() === sv.toLowerCase().trim())
    );

    if (nonCatalogValues.length > 0) {
      body[key] = {
        categorytype: id_ctgT,
        value: nonCatalogValues.join(', '),
        beforeValue: null,
      };
    }
  }

  if (Object.keys(body).length === 0) {
    return { actions: [] } as InconvenienceApiResponse;
  }

  return apiFetch<InconvenienceApiResponse>(
    API_CONFIG.TREE.INCONVENIENCE_UPDATE(treeId),
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    headers
  );
};

export const submitFullRegistration = async (
  formData: RegisterTreeForm,
  options?: { requirePhotoUpload?: boolean }
): Promise<string> => {
  try {
    const headers = await getAuthHeaders();

    // 1. Get metadata
    const [metaFeaturesRes, categoryTypesRes] = await Promise.all([
      fetchMetaFeatures(headers),
      fetchCategoryTypes(headers),
    ]);
    const metaFeatures = metaFeaturesRes.res;
    const categoryTypes = categoryTypesRes.res;

    // 2. Register Family
    let familyId = formData.familiaId;
    if (!familyId && formData.familia) {
      const familyResponse = await registerFamily(formData.familia, headers);
      familyId = familyResponse.action?.id;
      if (!familyId) throw new Error('No se pudo crear la familia.');
    }

    // 3. Register Species
    let specieId = formData.especieId;
    if (!specieId && formData.especie) {
      if (!familyId) throw new Error('No se puede crear la especie sin una familia válida.');
      const specieResponse = await registerSpecie(formData.especie, familyId, headers);
      specieId = specieResponse.action?.id;
      if (!specieId) throw new Error('No se pudo crear la especie.');
    }

    // 4. Register Site
    const siteResponse = await registerSite(formData, headers);
    const siteId = siteResponse.action?.id;
    if (!siteId) throw new Error('No se pudo obtener el ID del sitio.');

    // 5. Register Tree
    const treeResponse = await registerTree(formData, siteId, specieId, headers);
    const treeId = treeResponse.tree;
    if (!treeId) throw new Error('No se pudo obtener el ID del árbol.');

    // 6. Register Pseudonym (Optional)
    if (!formData.nombreComunId && formData.nombreComun && formData.especie) {
      try {
        await registerPseudonyms(
          [{ nombreComun: formData.nombreComun, nombreCientifico: formData.especie }],
          headers
        );
      } catch (e) { }
    }

    // 7. Register Features & Inconveniences
    const featurePromise = registerFeatures(treeId, formData, metaFeatures, headers);

    const inconveniencePromise = registerInconveniences(treeId, formData, categoryTypes, headers)
      .catch(err => {
        console.warn('Warning: Failed to register inconveniences:', err.message);
        return null;
      });

    const hasPhotos = (formData.photoUris || []).length > 0;
    const requirePhotoUpload = options?.requirePhotoUpload === true && hasPhotos;

    const photoPromise = requirePhotoUpload
      ? registerTreePhotos(treeId, formData.photoUris || [])
      : registerTreePhotos(treeId, formData.photoUris || [])
        .catch(err => {
          console.warn('Warning: Failed to upload tree photos:', err.message);
          return null;
        });

    await Promise.all([featurePromise, inconveniencePromise, photoPromise]);

    console.log('[Server Registration] Success! Tree ID:', treeId);
    return `Árbol ${treeId} registrado exitosamente.`;
  } catch (error: any) {
    console.error('Error en registro de árbol:', error.message);
    throw new Error(error.message || 'Ocurrió un error durante el registro.');
  }
};