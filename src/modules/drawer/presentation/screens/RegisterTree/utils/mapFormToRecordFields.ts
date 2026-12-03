import { RegisterTreeForm } from '../types';

/**
 * Campos de la tarjeta de "Mis Registros" (los que lee `DetailRow` en el panel "Más info").
 * Es el inverso de `mapLocalRecordToForm` para la parte extendida del árbol: mediciones, estado
 * fitosanitario, riesgos y acciones. Los campos de identidad (código, especie, fechas, fotos,
 * estado de revisión) no se incluyen: la tarjeta ya los trae del espejo, que es más reciente.
 */
export type TreeRecordDetailFields = Partial<Record<
  | 'nombreComun' | 'ejeVerde' | 'emplazamiento' | 'referencia_ubicacion' | 'prioridadAtencion'
  | 'altitud' | 'lat' | 'lng'
  | 'circunferencia' | 'diametro' | 'alturaTotal' | 'alturaComercial' | 'bifurcaciones'
  | 'inclArbol' | 'compInclArbol' | 'copaNS' | 'copaEO' | 'follaje' | 'madurez' | 'floracion'
  | 'fructificacion' | 'rectitud' | 'espacioCrec'
  | 'fitoRaiz' | 'fitoFuste' | 'fitoCorteza' | 'fitoRamas' | 'fitoHojas' | 'fitoCima' | 'fitoCopa'
  | 'tipoEnfermedad' | 'enfermedades' | 'ubicEnfermedades' | 'plagas' | 'ubicPlagas'
  | 'problemasFisicos' | 'nivelRiesgoGeneral'
  | 'riesgoCaida' | 'riesgoConstrucciones' | 'riesgoCirculacion' | 'riesgoRedesAereas'
  | 'riesgoDanoRaices' | 'riesgoOtros' | 'acciones',
  string
>>;

const text = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined;
  const str = String(value).trim();
  return str ? str : undefined;
};

/** Convierte la ficha descargada (RegisterTreeForm) en campos planos de la tarjeta, sin vacíos. */
export const mapFormToRecordFields = (form: Partial<RegisterTreeForm> | null | undefined): TreeRecordDetailFields => {
  if (!form) return {};
  const candidates: TreeRecordDetailFields = {
    nombreComun: text(form.nombreComun),
    ejeVerde: text(form.ejeVerde),
    emplazamiento: text(form.emplazamiento),
    referencia_ubicacion: text(form.referencia_ubicacion),
    prioridadAtencion: text(form.prioridadAtencion),
    altitud: text(form.altitud),
    lat: text(form.lat),
    lng: text(form.lng),
    circunferencia: text(form.circunferencia),
    diametro: text(form.diametro),
    alturaTotal: text(form.alturaTotal),
    alturaComercial: text(form.alturaComercial),
    bifurcaciones: text(form.bifurcaciones),
    inclArbol: text(form.inclArbol),
    compInclArbol: text(form.compInclArbol),
    copaNS: text(form.copaNS),
    copaEO: text(form.copaEO),
    follaje: text(form.follaje),
    madurez: text(form.madurez),
    floracion: text(form.floracion),
    fructificacion: text(form.fructificacion),
    rectitud: text(form.rectitud),
    espacioCrec: text(form.espacioCrec),
    fitoRaiz: text(form.fitosanitario?.raiz),
    fitoFuste: text(form.fitosanitario?.fuste),
    fitoCorteza: text(form.fitosanitario?.corteza),
    fitoRamas: text(form.fitosanitario?.ramas),
    fitoHojas: text(form.fitosanitario?.hojas),
    fitoCima: text(form.fitosanitario?.cima),
    fitoCopa: text(form.fitosanitario?.copa),
    tipoEnfermedad: text(form.tipoEnfermedad),
    enfermedades: text(form.enfermedades),
    ubicEnfermedades: text(form.ubicEnfermedades),
    plagas: text(form.plagas),
    ubicPlagas: text(form.ubicPlagas),
    problemasFisicos: text(form.problemasFisicos),
    nivelRiesgoGeneral: text(form.nivelRiesgoGeneral),
    riesgoCaida: text(form.riesgos?.caida),
    riesgoConstrucciones: text(form.riesgos?.construcciones),
    riesgoCirculacion: text(form.riesgos?.circulacion),
    riesgoRedesAereas: text(form.riesgos?.redesAereas),
    riesgoDanoRaices: text(form.riesgos?.danoRaices),
    riesgoOtros: text(form.riesgos?.otros),
    acciones: text(form.acciones),
  };
  const result: TreeRecordDetailFields = {};
  for (const [key, value] of Object.entries(candidates)) {
    if (value !== undefined) result[key as keyof TreeRecordDetailFields] = value;
  }
  return result;
};

/**
 * Completa una tarjeta con los campos de la ficha: solo rellena lo que la tarjeta no tiene
 * (el espejo sincronizado manda cuando ambos traen valor).
 */
export const mergeRecordDetailFields = <T extends Record<string, any>>(
  record: T,
  fields: TreeRecordDetailFields | null | undefined,
): T & TreeRecordDetailFields => {
  const merged: Record<string, any> = { ...record };
  if (fields) {
    for (const [key, value] of Object.entries(fields)) {
      const current = merged[key];
      if (current === null || current === undefined || String(current).trim() === '') merged[key] = value;
    }
  }
  return merged as T & TreeRecordDetailFields;
};
