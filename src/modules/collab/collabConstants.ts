export type SpecializedRole = 'georreferencial' | 'dasometrico' | 'fitosanitario' | null;
export type AssignedRole = NonNullable<SpecializedRole>;

export const ALL_ROLES: AssignedRole[] = ['georreferencial', 'dasometrico', 'fitosanitario'];

/**
 * Versión del protocolo P2P. v2 agrega `deviceId` en JOIN/RECONNECT (identidad estable del
 * dispositivo), `assignedName` en JOIN_ACK (nombres únicos por sesión), observaciones con
 * tombstones y `savedQueueIds` en BATCH_SAVE. Un dispositivo v1 sigue funcionando por nombre.
 */
export const COLLAB_PROTOCOL_VERSION = 2;

/** Espera tras el último cambio antes de enviar la sección propia a los demás. */
export const SYNC_DEBOUNCE_MS = 400;

export const ROLE_DISPLAY_NAMES: Record<AssignedRole, string> = {
  georreferencial: 'Georreferencial',
  dasometrico: 'Dasométrico',
  fitosanitario: 'Fitosanitario',
};

/** Íconos de MaterialCommunityIcons. */
export const ROLE_ICONS: Record<AssignedRole, string> = {
  georreferencial: 'map-marker-radius',
  dasometrico: 'ruler-square-compass',
  fitosanitario: 'leaf-circle',
};

/** Tonos legibles sobre el fondo oscuro de la app (y sobre blanco). */
export const ROLE_COLORS: Record<AssignedRole, string> = {
  georreferencial: '#66BB6A',
  dasometrico: '#42A5F5',
  fitosanitario: '#FFA726',
};

export const ROLE_DESCRIPTIONS: Record<AssignedRole, string> = {
  georreferencial: 'Ubicación, identificación taxonómica y fotografías',
  dasometrico: 'Diámetro, alturas, copa y características',
  fitosanitario: 'Sanidad del árbol, riesgos y acciones',
};

// Map of roles to the steps they have edit access to
export const ROLE_STEP_MAP: Record<AssignedRole, number[]> = {
  georreferencial: [0, 1],
  dasometrico: [2],
  fitosanitario: [3, 4],
};

/** Nombre corto de cada paso del formulario (mismo orden que el Stepper de RegisterTree). */
export const STEP_LABELS = ['Ubicación', 'Información general', 'Mediciones', 'Estado fitosanitario', 'Riesgos', 'Revisión'];

// Steps visible per role in pipeline mode (excluyendo step de revisión parcial)
export const PIPELINE_VISIBLE_STEPS: Record<AssignedRole, number[]> = {
  georreferencial: [0, 1],   // Ubicación + Info General
  dasometrico: [2],           // Mediciones Avanzadas
  fitosanitario: [3, 4],      // Fitosanitario + Riesgos
};

// Máximo de cola antes de advertencia (no es un límite duro)
export const QUEUE_WARNING_THRESHOLD = 30;

// Steps that everyone can view but no one can edit (or everyone can view and are read-only)
export const SHARED_STEPS = [5];

// Fields mapped to each specialized role for partial sync
export const ROLE_FIELDS: Record<AssignedRole, string[]> = {
  georreferencial: [
    'lat', 'lng', 'altitud', 'sitio', 'sitioLabel', 'sitioId',
    'ejeVerde', 'ejeVerdeId', 'emplazamiento', 'emplazamientoId',
    'familia', 'familiaId', 'especie', 'especieId', 'nombreComun', 'nombreComunId',
    'colector', 'estadoActual', 'estadoRegistro', 'photoUris', 'principalPhotoIndex',
    'referencia_ubicacion', 'comentario',
    'codigoTemporal', 'codigoFinal', 'googleCode', 'googleCodeSuffix', 'codeMode',
  ],
  dasometrico: [
    'circunferencia', 'diametro', 'alturaTotal', 'alturaComercial',
    'copaNS', 'copaEO', 'bifurcaciones', 'inclArbol', 'compInclArbol',
    'follaje', 'madurez', 'floracion', 'fructificacion',
    'rectitud', 'espacioCrec', 'fitosanitario.copa', 'photoUris',
  ],
  fitosanitario: [
    'fitosanitario.raiz', 'fitosanitario.fuste', 'fitosanitario.corteza',
    'fitosanitario.ramas', 'fitosanitario.hojas', 'fitosanitario.cima',
    'tipoEnfermedad', 'enfermedades', 'ubicEnfermedades',
    'plagas', 'ubicPlagas', 'problemasFisicos', 'nivelRiesgoGeneral',
    'prioridadAtencion', 'riesgos.caida', 'riesgos.construcciones',
    'riesgos.circulacion', 'riesgos.redesAereas', 'riesgos.danoRaices',
    'riesgos.otros', 'acciones', 'photoUris',
  ],
};
