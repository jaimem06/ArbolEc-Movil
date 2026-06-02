export type SpecializedRole = 'georreferencial' | 'dasometrico' | 'fitosanitario' | null;

export const ROLE_DISPLAY_NAMES: Record<NonNullable<SpecializedRole>, string> = {
  georreferencial: 'Georreferencial',
  dasometrico: 'Dasométrico',
  fitosanitario: 'Fitosanitario',
};

export const ROLE_ICONS: Record<NonNullable<SpecializedRole>, string> = {
  georreferencial: 'map-marker',
  dasometrico: 'ruler-square-compass',
  fitosanitario: 'bug',
};

export const ROLE_COLORS: Record<NonNullable<SpecializedRole>, string> = {
  georreferencial: '#4CAF50',
  dasometrico: '#2196F3',
  fitosanitario: '#FF9800',
};

// Map of roles to the steps they have edit access to
export const ROLE_STEP_MAP: Record<NonNullable<SpecializedRole>, number[]> = {
  georreferencial: [0, 1],
  dasometrico: [2],
  fitosanitario: [3, 4],
};

// Steps that everyone can view but no one can edit (or everyone can view and are read-only)
export const SHARED_STEPS = [5];

// Fields mapped to each specialized role for partial sync
export const ROLE_FIELDS: Record<NonNullable<SpecializedRole>, string[]> = {
  georreferencial: [
    'lat', 'lng', 'altitud', 'sitio', 'sitioLabel', 'sitioId',
    'ejeVerde', 'ejeVerdeId', 'emplazamiento', 'emplazamientoId',
    'familia', 'familiaId', 'especie', 'especieId', 'nombreComun', 'nombreComunId',
    'colector', 'estadoActual', 'estadoRegistro', 'photoUris',
    'referencia_ubicacion', 'comentario',
    'codigoTemporal', 'codigoFinal', 'googleCode', 'googleCodeSuffix', 'codeMode',
  ],
  dasometrico: [
    'circunferencia', 'diametro', 'alturaTotal', 'alturaComercial',
    'copaNS', 'copaEO', 'bifurcaciones', 'inclArbol', 'compInclArbol',
    'follaje', 'madurez', 'floracion', 'fructificacion',
    'rectitud', 'espacioCrec', 'fitosanitario.copa',
  ],
  fitosanitario: [
    'fitosanitario.raiz', 'fitosanitario.fuste', 'fitosanitario.corteza',
    'fitosanitario.ramas', 'fitosanitario.hojas', 'fitosanitario.cima',
    'tipoEnfermedad', 'enfermedades', 'ubicEnfermedades',
    'plagas', 'ubicPlagas', 'problemasFisicos', 'nivelRiesgoGeneral',
    'prioridadAtencion', 'riesgos.caida', 'riesgos.construcciones', 
    'riesgos.circulacion', 'riesgos.redesAereas', 'riesgos.danoRaices', 
    'riesgos.otros', 'acciones',
  ],
};
