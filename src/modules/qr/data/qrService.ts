import { db } from '../../database/config';
import { tb_arbol } from '../../../db/schema';
import { eq } from 'drizzle-orm';
import { QR_URL_PREFIXES } from '@env';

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
    const result = await db
      .select({
        id: tb_arbol.id_a,
        code: tb_arbol.codigo,
      })
      .from(tb_arbol)
      .where(eq(tb_arbol.codigo, code))
      .limit(1);

    if (!result || result.length === 0) {
      console.log('Árbol no encontrado en la base de datos local con código:', code);
      return null;
    }

    const tree = result[0];
    console.log('Árbol encontrado en BD local:', { id: tree.id, code: tree.code });
    
    return {
      id: tree.id,
      code: tree.code,
    };
  } catch (error) {
    console.error('Error buscando árbol en base de datos local:', error);
    return null;
  }
};

/**
 * Procesa QR y busca el árbol localmente
 * @param qrUrl - URL del QR
 * @returns Datos del árbol con ID o null
 */
export const processQRCode = async (qrUrl: string): Promise<TreeData | null> => {
  const code = extractTreeCodeFromUrl(qrUrl);
  if (!code) {
    console.log('No se pudo extraer el código del QR');
    return null;
  }
  
  console.log('Código extraído del QR:', code);
  return await findTreeByCode(code);
};