import { BASE_URL } from '@env';

// Interface para la ubicación de un árbol
type TreeLocation = {
  id: string;
  code: string;
  treeVerified: boolean;
  lat: number;
  lng: number;
};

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
 * Obtiene la información detallada de un árbol por su ID.
 * Devuelve un objeto con la respuesta del backend o null si falla.
 */
export async function fetchTreeDetailById(id: string): Promise<any | null> {
  try {
    const response = await fetch(`${BASE_URL}/${id}`);
    console.log('URL:', `${BASE_URL}/${id}`, 'Status:', response.status);
    if (!response.ok) {
      throw new Error(`Error al obtener detalle del árbol: ${response.statusText}`);
    }
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error en fetchTreeDetailById:', error);
    return null;
  }
}