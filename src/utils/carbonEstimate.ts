/**
 * Servicios ecosistémicos derivados de la biomasa que calcula el backend (kg/árbol, ecuaciones
 * alométricas por especie). Mismos factores que `utils/mapTreeToDataset.js` de la API (IPCC):
 * carbono = biomasa × 0.47. `GET /feature/:id` entrega la biomasa válida en `properties.carbon.value`
 * y el espejo local la guarda en `tb_arbol.biomasaCalculada` / `biomasaValida`.
 */

export const CARBON_FRACTION = 0.47;

export interface CarbonEstimate {
  /** Biomasa aérea en kg/árbol. */
  biomassKg: number;
  /** Carbono almacenado en kg/árbol. */
  carbonKg: number;
}

const toPositiveNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(String(value).replace(',', '.'));
  return Number.isFinite(num) && num > 0 ? num : null;
};

/**
 * Estima el carbono a partir de la biomasa. `valid` es `biomasaValida` del espejo; el payload de
 * /feature ya viene filtrado (value = null cuando no es válida), así que ahí se omite.
 */
export const estimateCarbon = (
  biomass: unknown,
  valid: boolean | number | null | undefined = true,
): CarbonEstimate | null => {
  if (valid === false || valid === 0) return null;
  const biomassKg = toPositiveNumber(biomass);
  if (biomassKg === null) return null;
  return {
    biomassKg: Number(biomassKg.toFixed(2)),
    carbonKg: Number((biomassKg * CARBON_FRACTION).toFixed(2)),
  };
};

const formatter = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });

/** "12,3 kg" o `fallback` cuando no hay estimación. */
export const formatKg = (value: number | null | undefined, fallback = 'Sin estimar'): string =>
  value === null || value === undefined || !Number.isFinite(value) || value <= 0
    ? fallback
    : `${formatter.format(value)} kg`;
