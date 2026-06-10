import type { CrownVariant } from '../components/SelectModal/CrownSymmetryIcon';

const SYMMETRIC_MAX_ASYMMETRY = 0.15;
const LOW_SYMMETRY_MAX_ASYMMETRY = 0.35;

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
