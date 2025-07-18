import { BASE_URL } from '@env';

// Interface para la ubicación de un árbol
type TreeLocation = {
  id: string;
  code: string;
  treeVerified: boolean;
  lat: number;
  lng: number;
};

// Interface para la respuesta cruda del backend (la que proporcionaste)
interface RawTreeDetailResponse {
  properties: {
    id: string;
    code: string;
    recorded: string;
    specie: {
      id: number;
      name: string; // "Ceiba trischistandra"
      family: {
        id: number;
        name: string; // "Malvaceae"
      };
      pseudonym: Array<{
        id: number;
        name: string; // "Ceibo"
      }>;
      classifier: string; // "(A.Gray) Bakh."
    };
    site: {
      id: number;
      name: string; // "Río Zamora y Río Malacatos"
      type: string;
      siteAcronym: string;
      section: string; // "Av. Emiliano Ortega"
      parish: any;
    };
    dateLog: string;
    treeVerified: "Y" | "N";
    alive: boolean;
    commit: string;
    photo: any;
    attributes: Array<{
      metaFid: number;
      value: string;
      verified: any;
      metaFeature: {
        key: string; // "dap", "ht", "cap", etc.
        nombre: string;
        tipo_dato: string;
        u_medida: string;
      };
    }>;
    inconveniences: Array<{
      id: number;
      name: string; // "Presencia de enfermedades", "Presencia de plagas", "Problemas físicos", "Riesgos potenciales"
      type: {
        id: number;
        key: string;
        description: string;
        value: string | null;
      };
      dateLog: string;
    }>;
  };
}

// Nueva interfaz para el detalle del árbol, adaptada para el componente TreeDetailBottomSheet
interface TransformedTreeDetail {
  properties: {
    id: string;
    code: string;
    specie: {
      commonName: string;
      scientificName: string;
      family: string;
    };
    site: {
      name: string;
      section: string;
    };
    diameter: string;
    totalHeight: string;
    carbonStored: string;
    health: {
      disease: number;
      pest: number;
      physicalProblem: number;
      risks: string;
    };
  };
}


/**
 * Obtiene todas las ubicaciones de árboles.
 * Devuelve un arreglo de TreeLocation.
 */
export async function fetchTrees(): Promise<TreeLocation[]> {
  const response = await fetch(`${BASE_URL}/locations`);

  if (!response.ok) {
    throw new Error(`Error al obtener ubicaciones: ${response.statusText}`);
  }

  const data = (await response.json()) as { locations: Array<any> };
  const mappedData = data.locations.map(feature => {

    const mapped = {
      id: feature.properties.id,
      code: feature.properties.code,
      treeVerified: feature.properties.treeVerified === 'Y',
      lat: feature.geometry.coordinates[1],
      lng: feature.geometry.coordinates[0],
    };

    return mapped;
  });

  return mappedData;
}

/**
 * Obtiene la información detallada de un árbol por su ID y la transforma.
 * Devuelve un objeto con la respuesta transformada o null si falla.
 */
export async function fetchTreeDetailById(id: string): Promise<TransformedTreeDetail | null> {
  try {
    const response = await fetch(`${BASE_URL}/${id}`); // Ajustar la ruta si es necesario. Asumo `/trees/{id}`
    console.log('URL:', `${BASE_URL}/${id}`, 'Status:', response.status);
    if (!response.ok) {
      throw new Error(`Error al obtener detalle del árbol: ${response.statusText}`);
    }
    const rawData: RawTreeDetailResponse = await response.json();

    const properties = rawData.properties;

    // Extraer Diámetro y Altura total de 'attributes'
    const diameterAttr = properties.attributes.find(attr => attr.metaFeature.key === 'dap');
    const totalHeightAttr = properties.attributes.find(attr => attr.metaFeature.key === 'ht');

    // Contar ocurrencias para salud
    const diseaseCount = properties.inconveniences.filter(inc => inc.name === 'Presencia de enfermedades').length;
    const pestCount = properties.inconveniences.filter(inc => inc.name === 'Presencia de plagas').length;
    const physicalProblemCount = properties.inconveniences.filter(inc => inc.name === 'Problemas físicos').length;
    
    // Determinar 'Riesgos'. Si hay al menos un riesgo potencial, se mostrará 'B'.
    const hasRisks = properties.inconveniences.some(inc => inc.name === 'Riesgos potenciales');
    const risksValue = hasRisks ? 'B' : ''; // Asumiendo 'B' si hay riesgos, vacío si no.

    const transformedData: TransformedTreeDetail = {
      properties: {
        id: properties.id,
        code: properties.code,
        specie: {
          commonName: properties.specie.pseudonym.length > 0 ? properties.specie.pseudonym[0].name : 'N/A',
          scientificName: `${properties.specie.name} ${properties.specie.classifier || ''}`.trim(),
          family: properties.specie.family?.name || 'N/A',
        },
        site: {
          name: properties.site?.name || 'N/A',
          section: properties.site?.section || 'N/A',
        },
        diameter: diameterAttr ? `${diameterAttr.value} ${diameterAttr.metaFeature.u_medida}` : 'Sin estimar',
        totalHeight: totalHeightAttr ? `${totalHeightAttr.value} ${totalHeightAttr.metaFeature.u_medida}` : 'Sin estimar',
        carbonStored: 'Sin estimar', // No presente en la data, se usa el valor de la imagen
        health: {
          disease: diseaseCount,
          pest: pestCount,
          physicalProblem: physicalProblemCount,
          risks: risksValue,
        },
      },
    };

    return transformedData;
  } catch (error) {
    console.error('Error en fetchTreeDetailById:', error);
    return null;
  }
}