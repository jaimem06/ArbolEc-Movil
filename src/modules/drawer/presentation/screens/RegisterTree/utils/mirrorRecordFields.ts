import type { TreeRecordDetailFields } from './mapFormToRecordFields';

/**
 * Campos de detalle de un árbol a partir del ESPEJO local del servidor (tb_caracteristica por
 * `key` de tb_meta_caracteristica y tb_inconveniente con su tipo y categoría) o de los JSON de un
 * borrador local. Funciones puras: las usan Mis Registros y la lista de árboles para mostrar la
 * ficha sin conexión y sin descargar el detalle completo.
 */

export interface MirrorCharacteristicRow {
  key: string | null;
  valor: string | null;
}

export interface MirrorInconvenienceRow {
  key: string | null;
  enumValue: string | null;
  inforExtra: string | null;
  descripcion: string | null;
  categoria: string | null;
  /** Respaldo cuando el espejo no tiene el nombre de la categoría (tb_categoria vacía). */
  idCategoria?: number | null;
}

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim());

const fold = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** key de tb_meta_caracteristica -> campo de la tarjeta. */
const CHARACTERISTIC_FIELDS: Record<string, keyof TreeRecordDetailFields> = {
  latY: 'lat',
  latitud: 'lat',
  lat: 'lat',
  longX: 'lng',
  longitud: 'lng',
  lng: 'lng',
  altitud: 'altitud',
  cap: 'circunferencia',
  dap: 'diametro',
  ht: 'alturaTotal',
  hc: 'alturaComercial',
  copaNS: 'copaNS',
  copa_ns: 'copaNS',
  copaEW: 'copaEO',
  copa_ew: 'copaEO',
  copaEO: 'copaEO',
  madurez: 'madurez',
  follaje: 'follaje',
  floracion: 'floracion',
  fructificacion: 'fructificacion',
  fusteRectitud: 'rectitud',
  rectitud: 'rectitud',
  espaciamiento: 'espacioCrec',
  espacio_crec: 'espacioCrec',
  bifurcaciones: 'bifurcaciones',
  inclArbol: 'inclArbol',
  compInclArbol: 'compInclArbol',
};

/** key de tb_tipo_categoria -> campo de la tarjeta (valor único por árbol). */
const INCONVENIENCE_VALUE_FIELDS: Record<string, keyof TreeRecordDetailFields> = {
  calidadRaiz: 'fitoRaiz',
  calidadFuste: 'fitoFuste',
  calidadCorteza: 'fitoCorteza',
  calidadRamas: 'fitoRamas',
  calidadHojas: 'fitoHojas',
  calidadCima: 'fitoCima',
  calidadCopa: 'fitoCopa',
  tipoEnfermedad: 'tipoEnfermedad',
  rsgoCaida: 'riesgoCaida',
  rsgoAfeccionConstr: 'riesgoConstrucciones',
  rsgoInterfCirculacion: 'riesgoCirculacion',
  rsgoRedesElectricas: 'riesgoRedesAereas',
  rsgoInfraestructura: 'riesgoDanoRaices',
  riesgoOtros: 'riesgoOtros',
  nivelRiesgoGeneral: 'nivelRiesgoGeneral',
  generalRiskLevel: 'nivelRiesgoGeneral',
  nivel_riesgo_general: 'nivelRiesgoGeneral',
  disabled_generalRiskLevel: 'nivelRiesgoGeneral',
};

/** Tipos de texto libre: el valor visible es lo que escribió el usuario, no la descripción del tipo. */
const FREE_TEXT_KEYS = new Set(['probFisicosOtros', 'riesgoOtros']);

/** Ids de tb_categoria conocidos (mismos que usa la lista de árboles para contar). */
const LIST_FIELD_BY_CATEGORY_ID: Record<number, keyof TreeRecordDetailFields> = {
  2: 'enfermedades',
  4: 'plagas',
  6: 'problemasFisicos',
};

/** Categoría (por nombre, como las usa /feature; por id como respaldo) -> campo lista de la tarjeta. */
const listFieldForCategory = (
  categoria: string,
  idCategoria?: number | null,
): keyof TreeRecordDetailFields | null => {
  const name = fold(categoria);
  if (name.includes('enfermedad')) return name.includes('ubicaci') ? 'ubicEnfermedades' : 'enfermedades';
  if (name.includes('plaga')) return name.includes('ubicaci') ? 'ubicPlagas' : 'plagas';
  if (name.includes('fisic')) return 'problemasFisicos';
  if (name.includes('accion')) return 'acciones';
  return idCategoria != null ? LIST_FIELD_BY_CATEGORY_ID[Number(idCategoria)] ?? null : null;
};

export const mapMirrorCharacteristics = (rows: MirrorCharacteristicRow[]): TreeRecordDetailFields => {
  const fields: TreeRecordDetailFields = {};
  for (const row of rows) {
    const field = row.key ? CHARACTERISTIC_FIELDS[row.key] : undefined;
    const value = text(row.valor);
    if (!field || !value || fields[field]) continue;
    fields[field] = value;
  }
  return fields;
};

export const mapMirrorInconveniences = (rows: MirrorInconvenienceRow[]): TreeRecordDetailFields => {
  const fields: TreeRecordDetailFields = {};
  const lists = new Map<keyof TreeRecordDetailFields, string[]>();
  for (const row of rows) {
    const key = text(row.key);
    const value = text(row.enumValue) || text(row.inforExtra);
    const valueField = key ? INCONVENIENCE_VALUE_FIELDS[key] : undefined;
    if (valueField) {
      if (value && !fields[valueField]) fields[valueField] = value;
      continue;
    }
    const listField = listFieldForCategory(text(row.categoria), row.idCategoria);
    if (!listField) continue;
    const label = FREE_TEXT_KEYS.has(key) ? text(row.inforExtra) || text(row.descripcion) : text(row.descripcion) || value;
    if (!label) continue;
    const list = lists.get(listField) ?? [];
    if (!list.includes(label)) list.push(label);
    lists.set(listField, list);
  }
  for (const [field, values] of lists) fields[field] = values.join(', ');
  return fields;
};

/** JSON de tb_caracteristica_local.contenido (mapFormToFeatures). */
export interface LocalFeaturesJson {
  altitud?: unknown; lat?: unknown; lng?: unknown; cap?: unknown; dap?: unknown; ht?: unknown; hc?: unknown;
  bifurcaciones?: unknown; inclArbol?: unknown; compInclArbol?: unknown; copaNS?: unknown; copaEW?: unknown;
  follaje?: unknown; madurez?: unknown; floracion?: unknown; fructificacion?: unknown;
  fusteRectitud?: unknown; espaciamiento?: unknown;
}

/** JSON de tb_inconveniente_local.contenido (mapFormToInconveniences). */
export interface LocalInconveniencesJson {
  enfermedades?: unknown; ubicEnfermedades?: unknown; plagas?: unknown; ubicPlagas?: unknown;
  problemasFisicos?: unknown; acciones?: unknown; tipoEnfermedad?: unknown; nivelRiesgoGeneral?: unknown;
  calidadRaiz?: unknown; calidadFuste?: unknown; calidadCorteza?: unknown; calidadRamas?: unknown;
  calidadHojas?: unknown; calidadCima?: unknown; calidadCopa?: unknown;
  rsgoCaida?: unknown; rsgoAfeccionConstr?: unknown; rsgoInterfCirculacion?: unknown;
  rsgoRedesElectricas?: unknown; rsgoInfraestructura?: unknown; riesgoOtros?: unknown;
}

const LOCAL_FEATURE_FIELDS: Record<keyof LocalFeaturesJson, keyof TreeRecordDetailFields> = {
  altitud: 'altitud', lat: 'lat', lng: 'lng', cap: 'circunferencia', dap: 'diametro', ht: 'alturaTotal',
  hc: 'alturaComercial', bifurcaciones: 'bifurcaciones', inclArbol: 'inclArbol', compInclArbol: 'compInclArbol',
  copaNS: 'copaNS', copaEW: 'copaEO', follaje: 'follaje', madurez: 'madurez', floracion: 'floracion',
  fructificacion: 'fructificacion', fusteRectitud: 'rectitud', espaciamiento: 'espacioCrec',
};

const LOCAL_INCONVENIENCE_FIELDS: Record<keyof LocalInconveniencesJson, keyof TreeRecordDetailFields> = {
  enfermedades: 'enfermedades', ubicEnfermedades: 'ubicEnfermedades', plagas: 'plagas', ubicPlagas: 'ubicPlagas',
  problemasFisicos: 'problemasFisicos', acciones: 'acciones', tipoEnfermedad: 'tipoEnfermedad',
  nivelRiesgoGeneral: 'nivelRiesgoGeneral',
  calidadRaiz: 'fitoRaiz', calidadFuste: 'fitoFuste', calidadCorteza: 'fitoCorteza', calidadRamas: 'fitoRamas',
  calidadHojas: 'fitoHojas', calidadCima: 'fitoCima', calidadCopa: 'fitoCopa',
  rsgoCaida: 'riesgoCaida', rsgoAfeccionConstr: 'riesgoConstrucciones', rsgoInterfCirculacion: 'riesgoCirculacion',
  rsgoRedesElectricas: 'riesgoRedesAereas', rsgoInfraestructura: 'riesgoDanoRaices', riesgoOtros: 'riesgoOtros',
};

export const mapLocalJsonToRecordFields = (
  features: LocalFeaturesJson | null | undefined,
  inconveniences: LocalInconveniencesJson | null | undefined,
): TreeRecordDetailFields => {
  const fields: TreeRecordDetailFields = {};
  for (const [key, field] of Object.entries(LOCAL_FEATURE_FIELDS) as [keyof LocalFeaturesJson, keyof TreeRecordDetailFields][]) {
    const value = text(features?.[key]);
    if (value) fields[field] = value;
  }
  for (const [key, field] of Object.entries(LOCAL_INCONVENIENCE_FIELDS) as [keyof LocalInconveniencesJson, keyof TreeRecordDetailFields][]) {
    const value = text(inconveniences?.[key]);
    if (value) fields[field] = value;
  }
  return fields;
};
