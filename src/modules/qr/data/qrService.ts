import { getDb } from '../../database/config';
import { tb_arbol } from '../../../db/schema';
import { eq } from 'drizzle-orm';
import { QR_URL_PREFIXES } from '@env';
import { API_CONFIG } from '@config/apiConfig';
import { apiFetch, isApiError, PUBLIC_JSON_HEADERS } from '@utils/apiUtils';
import { hasInternetConnection } from '@utils/networkService';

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

type ResolveResponse = { found?: boolean; tree?: { id?: string; code?: string | null } };

const RESOLVE_TIMEOUT_MS = 10000;

/**
 * Busca el árbol en el servidor (`GET /tree/resolve/:identifier`, público) cuando no está en la
 * base local (árboles de otros tenants o aún no sincronizados). El backend responde 409 con
 * `found: true` si encontró el árbol pero no su ruta territorial: también sirve.
 */
export const resolveTreeCodeRemote = async (code: string): Promise<TreeData | null> => {
  if (!(await hasInternetConnection())) return null;
  const toTree = (body: ResolveResponse | null): TreeData | null =>
    body?.found && body.tree?.id ? { id: body.tree.id, code: body.tree.code ?? code } : null;
  try {
    const body = await apiFetch<ResolveResponse>(
      API_CONFIG.TREE.RESOLVE(code),
      { method: 'GET' },
      PUBLIC_JSON_HEADERS,
      RESOLVE_TIMEOUT_MS,
    );
    return toTree(body);
  } catch (error) {
    if (isApiError(error) && error.status === 409) return toTree(error.body);
    return null;
  }
};

/**
 * Procesa QR y busca el árbol: primero en la base local y, si no está, en el servidor.
 * @param qrUrl - URL del QR
 * @returns Datos del árbol con ID o null
 */
export const processQRCode = async (qrUrl: string): Promise<TreeData | null> => {
  const code = extractTreeCodeFromUrl(qrUrl);
  if (!code) {
    return null;
  }

  return (await findTreeByCode(code)) ?? (await resolveTreeCodeRemote(code));
};