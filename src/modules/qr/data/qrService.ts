import { getDb } from '../../database/config';
import { tb_arbol } from '../../../db/schema';
import { eq } from 'drizzle-orm';
import { QR_URL_PREFIXES } from '@env';
import { API_CONFIG } from '@config/apiConfig';

// Tipos
interface TreeData { 
  id?: string; 
  code?: string; 
  [key: string]: any; 
}

/**
 * Extrae el código del árbol de una URL QR
 * Soporta múltiples prefijos configurables desde .env (QR_URL_PREFIXES)
 * Por defecto: /tree/, /loja/, /cuenca/
 * @param qrUrl - La URL QR escaneada
 * @returns El código del árbol o null
 */
export const extractTreeCodeFromUrl = (qrUrl: string): string | null => {
  const prefixes = QR_URL_PREFIXES || 'tree,loja,cuenca';
  const prefixPattern = prefixes.split(',').map(p => p.trim()).join('|');
  const regex = new RegExp(`\\/(${prefixPattern})\\/([^/?]+)`);
  
  const match = qrUrl.match(regex);
  return match ? match[2] : null;
};

/**
 * Busca un árbol por código en la base de datos local
 * @param code - Código del árbol
 * @returns Datos del árbol con ID o null
 */
export const findTreeByCode = async (code: string): Promise<TreeData | null> => {
  try {
    const result = await getDb()
      .select({
        id: tb_arbol.id_a,
        code: tb_arbol.codigo,
      })
      .from(tb_arbol)
      .where(eq(tb_arbol.codigo, code))
      .limit(1);

    if (!result || result.length === 0) {
      return null;
    }

    const tree = result[0];
    
    return {
      id: tree.id,
      code: tree.code ?? undefined,
    };
  } catch (error) {
    console.error('Error buscando árbol en base de datos local:', error);
    return null;
  }
};

/**
 * Resuelve un código de árbol contra el backend (público). Cubre el caso de
 * usuarios anónimos sin catálogo local sincronizado o árboles recién creados.
 * @param code - Código del árbol (codigo, plus code o UUID)
 * @returns Datos del árbol con ID o null
 */
export const resolveTreeCodeRemote = async (code: string): Promise<TreeData | null> => {
  try {
    const response = await fetch(API_CONFIG.TREE.RESOLVE(code));
    if (!response.ok) return null;
    const payload = await response.json();
    if (!payload?.found || !payload?.tree?.id) return null;
    return { id: payload.tree.id, code: payload.tree.code ?? undefined };
  } catch (error) {
    console.error('Error resolviendo árbol contra el backend:', error);
    return null;
  }
};

/**
 * Procesa QR y busca el árbol: primero en la BD local y, si no está
 * (usuario sin sync local), contra el backend.
 * @param qrUrl - URL del QR
 * @returns Datos del árbol con ID o null
 */
export const processQRCode = async (qrUrl: string): Promise<TreeData | null> => {
  const code = extractTreeCodeFromUrl(qrUrl);
  if (!code) {
    return null;
  }

  const localTree = await findTreeByCode(code);
  if (localTree) return localTree;

  return await resolveTreeCodeRemote(code);
};