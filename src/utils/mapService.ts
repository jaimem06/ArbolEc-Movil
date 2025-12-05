import { BASE_URL } from '@env';
import { db } from '../modules/database/config';
import { vw_location, tb_arbol, tb_especie, tb_sitio, tb_caracteristica, tb_inconveniente, tb_tipo_categoria, tb_familia, tb_pseudonimo } from '../db/schema';
import { eq, and } from 'drizzle-orm';

// Interface para la ubicación de un árbol
type TreeLocation = {
  id: string;
  code: string;
  treeVerified: boolean;
  lat: number;
  lng: number;
};

// Interface para la respuesta del backend
interface RawTreeDetailResponse {
  properties: {
    id: string;
    code: string;
    recorded: string;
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
      classifier: string;
    };
    site: {
      id: number;
      name: string;
      type: string;
      siteAcronym: string;
      section: string;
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

// Interfaz para el detalle del árbol, adaptada para el componente TreeDetailBottomSheet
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

const META_IDS = {
  DAP: 5,
  HT: 6,
};

/**
 * Obtiene todas las ubicaciones de árboles.
 * Devuelve un arreglo de TreeLocation.
 */
export async function fetchTrees(): Promise<TreeLocation[]> {
  const response = await fetch(`${BASE_URL}/feature/locations`);

  if (!response.ok) {
    throw new Error(`Error al obtener ubicaciones: ${response.statusText}`);
  }

  const data = await response.json();
  const features = data?.locations?.features;

  if (!Array.isArray(features)) {
    console.error("La respuesta de la API no contiene un arreglo 'features' en la ruta `locations.features`", data);
    return [];
  }

  const mappedData = features.map((feature: any) => {
    const { properties, geometry } = feature;
    return {
      id: properties.id,
      code: properties.code,
      treeVerified: properties.treeVerified === "Y",
      lat: geometry.coordinates[1],
      lng: geometry.coordinates[0],
    };
  });

  return mappedData;
}

/**
 * Obtiene ubicaciones de árboles desde la base de datos local.
 */
export async function fetchLocalTreeLocations(): Promise<TreeLocation[]> {
  try {
    const locations = await db.select().from(vw_location);

    return locations.map(loc => ({
      id: loc.id_a,
      code: loc.codigo || '',
      treeVerified: !!loc.arbolVerificado,
      lat: loc.lat || 0,
      lng: loc.lng || 0,
    }));
  } catch (error) {
    console.error('Error fetching local tree locations:', error);
    return [];
  }
}

/**
 * Obtiene el detalle de un árbol desde la base de datos local.
 */
export async function fetchLocalTreeDetailById(id: string): Promise<TransformedTreeDetail | null> {
  try {
    const treeResult = await db
      .select({
        id: tb_arbol.id_a,
        code: tb_arbol.codigo,
        specieName: tb_especie.nombre_cientifico,
        familyName: tb_familia.nombre,
        siteName: tb_sitio.nombre,
        siteSection: tb_sitio.seccion,
        commonName: tb_pseudonimo.nombre_comun,
      })
      .from(tb_arbol)
      .leftJoin(tb_especie, eq(tb_arbol.idEspecie, tb_especie.id_e))
      .leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f))
      .leftJoin(tb_sitio, eq(tb_arbol.idSitio, tb_sitio.id_s))
      .leftJoin(tb_pseudonimo, eq(tb_especie.id_e, tb_pseudonimo.idEspecie))
      .where(eq(tb_arbol.id_a, id));

    if (!treeResult || treeResult.length === 0) return null;

    const tree = treeResult[0];

    // Fetch characteristics
    const characteristics = await db
      .select()
      .from(tb_caracteristica)
      .where(and(
        eq(tb_caracteristica.idArbol, id),
        eq(tb_caracteristica.habilitado, true)
      ));

    const getCharValue = (metaId: number) => {
      const char = characteristics.find(c => c.idMetaCaracteristica === metaId);
      return char ? char.valor : null;
    };

    const dap = getCharValue(META_IDS.DAP);
    const ht = getCharValue(META_IDS.HT);

    // Fetch inconveniences
    const inconveniences = await db
      .select({
        name: tb_tipo_categoria.descripcion
      })
      .from(tb_inconveniente)
      .innerJoin(tb_tipo_categoria, eq(tb_inconveniente.idTipoCategoria, tb_tipo_categoria.id_ctgT))
      .where(and(
        eq(tb_inconveniente.idArbol, id),
        eq(tb_inconveniente.habilitado, true)
      ));

    const diseaseCount = inconveniences.filter(i => i.name === 'Presencia de enfermedades').length;
    const pestCount = inconveniences.filter(i => i.name === 'Presencia de plagas').length;
    const physicalProblemCount = inconveniences.filter(i => i.name === 'Problemas físicos').length;
    const hasRisks = inconveniences.some(i => i.name === 'Riesgos potenciales');

    return {
      properties: {
        id: tree.id,
        code: tree.code || '',
        specie: {
          commonName: tree.commonName || 'N/A',
          scientificName: tree.specieName || '',
          family: tree.familyName || 'N/A',
        },
        site: {
          name: tree.siteName || 'N/A',
          section: tree.siteSection || 'N/A',
        },
        diameter: dap ? `${dap} cm` : 'Sin estimar', // Assuming cm
        totalHeight: ht ? `${ht} m` : 'Sin estimar', // Assuming m
        carbonStored: 'Sin estimar',
        health: {
          disease: diseaseCount,
          pest: pestCount,
          physicalProblem: physicalProblemCount,
          risks: hasRisks ? 'B' : '',
        },
      },
    };
  } catch (error) {
    console.error('Error fetching local tree detail:', error);
    return null;
  }
}

/**
 * Obtiene la información detallada de un árbol por su ID y la transforma.
 * Devuelve un objeto con la respuesta transformada o null si falla.
 */
export async function fetchTreeDetailById(id: string): Promise<TransformedTreeDetail | null> {
  try {
    // 1. Try Local DB
    console.log('✉︎ Fetching tree detail locally for:', id);
    const localDetail = await fetchLocalTreeDetailById(id);
    if (localDetail) {
      console.log('✔ Local tree detail found');
      return localDetail;
    }
    console.log('⚠️ Local detail not found, falling back to API');

    const response = await fetch(`${BASE_URL}/feature/${id}`);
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
        carbonStored: 'Sin estimar',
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