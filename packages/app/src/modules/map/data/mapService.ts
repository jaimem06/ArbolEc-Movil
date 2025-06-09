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
 * Obtiene la información de un árbol específico por su ID.
 * Retorna TreeLocation o null si no se encuentra.
 */
export async function fetchTreeById(id: string): Promise<TreeLocation | null> {
  const all = await fetchTrees();
  const tree = all.find(item => item.id === id);
  return tree || null;
}