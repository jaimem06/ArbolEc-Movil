/**
 * Sugerencia de fructificación a partir de la floración seleccionada (fenología del árbol).
 *
 * La floración condiciona la fructificación esperada: si el árbol recién inicia o está en plena
 * floración, aún no debería tener frutos ('none'); al terminar la floración empiezan a aparecer. Estos
 * helpers infieren la variante de fenología desde la etiqueta del catálogo (por keyword, sin tildes) y
 * proponen el valor por defecto de fructificación. Es un helper puro que el step de medición usa para
 * autoseleccionar la fructificación sin pisar una elección manual.
 */

export type FloweringVariant = 'none' | 'starting' | 'full' | 'ending';
export type FruitingVariant = 'none' | 'starting' | 'full' | 'ending';

type KeywordVariant<V extends string> = { keyword: string; variant: V };

// El orden importa: se evalúa por inclusión y gana el primer match. 'sin ' con espacio evita casar
// palabras que contengan "sin". 'en floracion' antes que 'floracion' para no colisionar con "sin
// floración". Espejo de los mapas del source (useStep3Selects).
const FLOWERING_KEYWORDS: KeywordVariant<FloweringVariant>[] = [
  { keyword: 'sin ', variant: 'none' },
  { keyword: 'iniciando', variant: 'starting' },
  { keyword: 'terminando', variant: 'ending' },
  { keyword: 'en floracion', variant: 'full' },
  { keyword: 'floracion', variant: 'full' },
];

const FRUITING_KEYWORDS: KeywordVariant<FruitingVariant>[] = [
  { keyword: 'sin ', variant: 'none' },
  { keyword: 'iniciando', variant: 'starting' },
  { keyword: 'terminando', variant: 'ending' },
  { keyword: 'en fructificacion', variant: 'full' },
  { keyword: 'fructificacion', variant: 'full' },
];

const stripAccents = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const matchVariant = <V extends string>(
  label: unknown,
  entries: KeywordVariant<V>[],
): V | undefined => {
  const normalized = stripAccents(String(label ?? ''));
  return entries.find(entry => normalized.includes(entry.keyword))?.variant;
};

export const matchFloweringVariantFromLabel = (label: unknown): FloweringVariant | undefined =>
  matchVariant(label, FLOWERING_KEYWORDS);

export const matchFruitingVariantFromLabel = (label: unknown): FruitingVariant | undefined =>
  matchVariant(label, FRUITING_KEYWORDS);

// Fructificación por defecto según la floración: mientras el árbol inicia o está en plena floración,
// aún no fructifica ('none'). En 'ending'/'none' no se fuerza un default (queda a criterio del técnico).
const DEFAULT_FRUITING_BY_FLOWERING: Partial<Record<FloweringVariant, FruitingVariant>> = {
  starting: 'none',
  full: 'none',
};

export const getDefaultFruitingVariantForFlowering = (
  floweringVariant?: FloweringVariant,
): FruitingVariant | undefined =>
  floweringVariant ? DEFAULT_FRUITING_BY_FLOWERING[floweringVariant] : undefined;

// --- Tono de guía por opción (coherencia floración↔fructificación) ---
// 'recommended' = el default fenológico; 'usual' = combinación normal; 'unusual' = combinación
// biológicamente rara (p. ej. plena floración con fructificación terminando) — se desalienta
// visualmente en el selector, sin bloquear (el técnico manda).

export type PhenologyOptionTone = 'recommended' | 'usual' | 'unusual';

const USUAL_FRUITING_BY_FLOWERING: Record<FloweringVariant, FruitingVariant[]> = {
  starting: ['none'],
  full: ['none'],
  ending: ['none', 'starting', 'full'],
  none: ['none', 'starting', 'full', 'ending'],
};

export const isUsualFruitingForFlowering = (
  floweringVariant?: FloweringVariant,
  fruitingVariant?: FruitingVariant,
): boolean => {
  if (!floweringVariant || !fruitingVariant) return true;
  return USUAL_FRUITING_BY_FLOWERING[floweringVariant].includes(fruitingVariant);
};

/** Tono de cada opción de FRUCTIFICACIÓN dada la floración ya elegida. */
export const getFruitingToneForFlowering = (
  floweringVariant?: FloweringVariant,
  fruitingVariant?: FruitingVariant,
): PhenologyOptionTone | undefined => {
  if (!floweringVariant || !fruitingVariant) return undefined;
  if (getDefaultFruitingVariantForFlowering(floweringVariant) === fruitingVariant) return 'recommended';
  return isUsualFruitingForFlowering(floweringVariant, fruitingVariant) ? 'usual' : 'unusual';
};

/** Tono de cada opción de FLORACIÓN dada la fructificación ya elegida (relación simétrica). */
export const getFloweringToneForFruiting = (
  floweringVariant?: FloweringVariant,
  fruitingVariant?: FruitingVariant,
): PhenologyOptionTone | undefined => {
  if (!floweringVariant || !fruitingVariant) return undefined;
  return isUsualFruitingForFlowering(floweringVariant, fruitingVariant) ? 'usual' : 'unusual';
};
