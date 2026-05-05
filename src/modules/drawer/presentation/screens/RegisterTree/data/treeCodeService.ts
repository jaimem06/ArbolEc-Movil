import { getDb } from '../../../../../database/config';
import { tb_arbol_local, tb_sitio_local } from '../../../../../../db/schema/local_drafts';
import { like, sql, desc } from 'drizzle-orm';

/**
 * Servicio para generar códigos automáticos de árboles
 * Formato: [ACRONIMO_SITIO].[ACRONIMO_SECCION].[ID_INCREMENTAL]
 * Ejemplo: PISS.S1.2
 */

/**
 * Extrae las primeras sílabas de una palabra
 * @param word - Palabra de la cual extraer sílabas
 * @param count - Número de caracteres a extraer (aproximación de sílabas)
 * @returns Las primeras letras/sílabas de la palabra
 */
const extractSyllables = (word: string, count: number): string => {
  if (!word) return '';

  // Limpiar palabra, quitar tildes y convertir a mayúsculas
  const cleanWord = word
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  return cleanWord.substring(0, count);
};

/**
 * Genera el acrónimo basado en el nombre
 * - Si hay 2 o menos palabras: toma las primeras 2 letras de cada palabra
 * - Si hay 3-5 palabras: toma la primera letra de cada palabra
 * - Si hay más de 5 palabras: toma la primera letra solo de palabras con más de 5 letras
 * @param name - Nombre del sitio o sección
 * @returns Acrónimo generado
 */
export const generateAcronym = (name: string): string => {
  if (!name) return '';

  // Dividir en palabras, filtrando palabras vacías y conectores cortos
  const words = name
    .split(/\s+/)
    .filter(word => word.length > 0)
    .filter(word => !['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'o', 'u'].includes(word.toLowerCase()));

  if (words.length === 0) return '';

  // Si hay más de 5 palabras, filtrar solo las que tengan más de 5 letras
  if (words.length > 5) {
    const longWords = words.filter(word => word.length > 5);

    // Si después de filtrar no quedan palabras, usar las originales
    const wordsToUse = longWords.length > 0 ? longWords : words;

    return wordsToUse
      .map(word => extractSyllables(word, 1))
      .join('');
  }

  // Determinar cuántas letras tomar de cada palabra
  const lettersPerWord = words.length <= 2 ? 2 : 1;

  // Generar acrónimo
  const acronym = words
    .map(word => extractSyllables(word, lettersPerWord))
    .join('');

  return acronym;
};

/**
 * Obtiene todos los códigos de árbol existentes que empiezan con un prefijo específico
 * @param prefix - Prefijo para filtrar (ej: "PISS.S1")
 * @returns Lista de códigos existentes
 */
export const getExistingCodesWithPrefix = async (prefix: string): Promise<string[]> => {
  try {
    const trees = await getDb()
      .select({ codigo: tb_arbol_local.codigo })
      .from(tb_arbol_local)
      .where(like(tb_arbol_local.codigo, `${prefix}%`));

    return trees
      .map(t => t.codigo)
      .filter((code): code is string => code !== null && code !== undefined);
  } catch (error) {
    console.error('Error fetching existing codes:', error);
    return [];
  }
};

/**
 * Extrae el número secuencial de un código de árbol
 * @param code - Código completo (ej: "PISS.S1.5")
 * @returns El número secuencial o 0 si no se puede extraer
 */
const extractSequentialNumber = (code: string): number => {
  const parts = code.split('.');
  if (parts.length < 3) return 0;

  const num = parseInt(parts[parts.length - 1], 10);
  return isNaN(num) ? 0 : num;
};

/**
 * Obtiene el siguiente número secuencial disponible para un prefijo dado
 * @param prefix - Prefijo del código (ej: "PISS.S1")
 * @returns El siguiente número disponible
 */
export const getNextSequentialNumber = async (prefix: string): Promise<number> => {
  const existingCodes = await getExistingCodesWithPrefix(prefix);

  if (existingCodes.length === 0) {
    return 1;
  }

  // Encontrar el número más alto existente
  const highestNumber = existingCodes
    .map(extractSequentialNumber)
    .reduce((max, num) => Math.max(max, num), 0);

  return highestNumber + 1;
};

/**
 * Genera un código de árbol completo
 * @param siteName - Nombre del sitio
 * @param sectionName - Nombre de la sección
 * @returns Código completo generado (ej: "PISS.S1.3")
 */
export const generateTreeCode = async (
  siteName: string,
  sectionName: string
): Promise<string> => {
  // Generar acrónimos
  const siteAcronym = generateAcronym(siteName);
  const sectionAcronym = generateAcronym(sectionName);

  // Crear prefijo
  const prefix = sectionAcronym
    ? `${siteAcronym}.${sectionAcronym}`
    : siteAcronym;

  // Obtener siguiente número secuencial
  const nextNumber = await getNextSequentialNumber(prefix);

  // Construir código completo
  const code = sectionAcronym
    ? `${siteAcronym}.${sectionAcronym}.${nextNumber}`
    : `${siteAcronym}.${nextNumber}`;

  return code;
};

/**
 * Verifica si un código ya existe en la base de datos local
 * @param code - Código a verificar
 * @returns true si el código ya existe
 */
export const isCodeExists = async (code: string): Promise<boolean> => {
  try {
    const result = await getDb()
      .select({ count: sql<number>`count(*)` })
      .from(tb_arbol_local)
      .where(like(tb_arbol_local.codigo, code));

    return (result[0]?.count || 0) > 0;
  } catch (error) {
    console.error('Error checking if code exists:', error);
    return false;
  }
};

/**
 * Obtiene la última sección usada para un sitio específico
 * @param siteName - Nombre del sitio
 * @returns La última sección encontrada o vacío si no hay
 */
export const getLastSectionForSite = async (siteName: string): Promise<string> => {
  try {
    // Buscar en la tabla de sitios locales, ordenado por id_s descendente
    const sites = await getDb()
      .select({ seccion: tb_sitio_local.seccion })
      .from(tb_sitio_local)
      .where(like(tb_sitio_local.nombre, siteName))
      .orderBy(desc(tb_sitio_local.id_s));

    const sections = sites
      .map(s => s.seccion)
      .filter((sec): sec is string => sec !== null && sec !== undefined && sec.trim() !== '');

    if (sections.length === 0) return '';

    return sections[0];
  } catch (error) {
    console.error('Error getting last section for site:', error);
    return '';
  }
};
