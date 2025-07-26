import AsyncStorage from '@react-native-async-storage/async-storage';

// Tipos
interface TreeData { id?: string; code?: string; properties?: { id?: string; };[key: string]: any; }

/**
 * Extrae el código del árbol de una URL QR
 * @param qrUrl - La URL QR escaneada
 * @returns El código del árbol o null
 */
export const extractTreeCodeFromUrl = (qrUrl: string): string | null => {
  const match = qrUrl.match(/\/tree\/([^/?]+)/);
  return match ? match[1] : null;
};

/**
 * Obtiene los datos de árboles desde AsyncStorage
 * @returns Los datos de árboles o null
 */
const getTreeData = async (): Promise<TreeData[] | { [key: string]: TreeData } | null> => {
  try {
    const data = await AsyncStorage.getItem('DatosArbolesMap');
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
};

/**
 * Busca un árbol por código
 * @param code - Código del árbol
 * @returns Datos del árbol con ID o null
 */
export const findTreeByCode = async (code: string): Promise<TreeData | null> => {
  const treeData = await getTreeData();
  if (!treeData) return null;

  let tree: TreeData | undefined = undefined;

  // Si es array, buscar por código:
  if (Array.isArray(treeData)) {
    tree = treeData.find((t: TreeData) => t?.code === code);
  } else {
    // Si es objeto, acceso directo por clave o búsqueda en valores:
    tree = treeData[code] || Object.values(treeData).find((t: TreeData) => t?.code === code);
  }

  if (!tree) return null;
  return {
    ...tree,
    id: tree.id || tree.properties?.id || undefined
  };
};

/**
 * Procesa QR y busca el árbol
 * @param qrUrl - URL del QR
 * @returns Datos del árbol o null
 */
export const processQRCode = async (qrUrl: string): Promise<TreeData | null> => {
  const code = extractTreeCodeFromUrl(qrUrl);
  return code ? await findTreeByCode(code) : null;
};