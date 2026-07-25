/**
 * Sugerencia automática de estado de copa a partir de las medidas de copa Norte-Sur y Este-Oeste.
 *
 * La asimetría relativa `|NS - EO| / max(NS, EO)` clasifica la copa en tres variantes: simétrica,
 * poco simétrica o irregular. Es un helper puro (sin side effects) que el step de medición usa para
 * autoseleccionar el estado de copa cuando el usuario ingresa ambas medidas.
 */

export type CrownVariant = 'irregular' | 'low' | 'symmetric';

const SYMMETRIC_MAX_ASYMMETRY = 0.15;
const LOW_SYMMETRY_MAX_ASYMMETRY = 0.35;

// Acepta coma o punto como separador decimal; solo positivos válidos.
const parseMeasurement = (value: unknown): number | null => {
  const normalized = String(value ?? '').trim().replace(',', '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

export const getCrownAsymmetryRatio = (
  crownNorthSouth: unknown,
  crownEastWest: unknown,
): number | null => {
  const northSouth = parseMeasurement(crownNorthSouth);
  const eastWest = parseMeasurement(crownEastWest);
  if (northSouth === null || eastWest === null) return null;
  const largestAxis = Math.max(northSouth, eastWest);
  return Math.abs(northSouth - eastWest) / largestAxis;
};

export const getSuggestedCrownVariantByMeasurements = (
  crownNorthSouth: unknown,
  crownEastWest: unknown,
): CrownVariant | null => {
  const asymmetryRatio = getCrownAsymmetryRatio(crownNorthSouth, crownEastWest);
  if (asymmetryRatio === null) return null;
  if (asymmetryRatio <= SYMMETRIC_MAX_ASYMMETRY) return 'symmetric';
  if (asymmetryRatio <= LOW_SYMMETRY_MAX_ASYMMETRY) return 'low';
  return 'irregular';
};

// Casa una etiqueta del catálogo de estado de copa ("Simétrica", "Poco simétrica", "Irregular") con su
// variante. El ORDEN importa: 'poco' se evalúa antes que 'simetr' para que "Poco simétrica" resuelva a
// 'low' y no colisione con 'symmetric' (ambas contienen "simetr"). Se ignoran tildes y mayúsculas.
const CROWN_KEYWORDS: { keyword: string; variant: CrownVariant }[] = [
  { keyword: 'irregular', variant: 'irregular' },
  { keyword: 'poco', variant: 'low' },
  { keyword: 'simetr', variant: 'symmetric' },
];

// Quita diacríticos (rango combinante U+0300–U+036F) para que "simétrica" case con la keyword "simetr".
const stripAccents = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const matchCrownVariantFromLabel = (label: unknown): CrownVariant | null => {
  const normalized = stripAccents(String(label ?? ''));
  return CROWN_KEYWORDS.find(({ keyword }) => normalized.includes(keyword))?.variant ?? null;
};
