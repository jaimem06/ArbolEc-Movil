import type { RevisionObservation } from './utils/registrationStatus';

export type Fitosanitario = {
  raiz: string; fuste: string; corteza: string; ramas: string; hojas: string; cima: string; copa: string;
};

export type Riesgos = {
  caida: string; construcciones: string; circulacion: string; redesAereas: string; danoRaices: string; otros: string;
};

export type RegisterTreeForm = {
  // Paso 1 - Valores mostrados al usuario
  familia: string; especie: string; nombreComun: string;
  sitio: string;
  sitioLabel?: string;
  sitioId?: number;
  ejeVerde?: string; ejeVerdeId?: number;
  emplazamiento?: string; emplazamientoId?: number;
  estadoActual: string; estadoRegistro: string;
  observacionesRevision?: RevisionObservation[];
  correccionRealizada?: boolean;
  colector: string; comentario: string;
  photoUris?: string[];
  principalPhotoIndex?: number;
  referencia_ubicacion?: string;
  prioridadAtencion?: string;
  codigoTemporal?: string;
  codigoFinal?: string;
  googleCode?: string;
  googleCodeSuffix?: string;
  codeMode?: string;

  // IDs internos para cascadas
  familiaId?: number; especieId?: number; nombreComunId?: number;

  // Paso 2
  altitud: string; lat: string; lng: string;
  circunferencia: string; diametro: string; alturaTotal: string;
  alturaComercial: string; copaNS: string; copaEO: string;
  bifurcaciones: string; inclArbol: string; compInclArbol: string;
  follaje: string; madurez: string; floracion: string; fructificacion: string;
  rectitud: string; espacioCrec: string;

  // Paso 3
  fitosanitario: Fitosanitario;
  tipoEnfermedad: string;
  enfermedades: string; ubicEnfermedades: string;
  plagas: string; ubicPlagas: string;
  problemasFisicos: string;
  nivelRiesgoGeneral?: string;
  riesgos: Riesgos;
  acciones: string;

  // Analítica
  duracionRegistroSeg?: number;
};

export type PickerState = {
  open: boolean;
  field?: string;
  displayName?: string;
  options?: { label: string; value: any; estadoValidacion?: string; guidanceTone?: 'recommended' | 'usual' | 'unusual' }[];
  allOptions?: { label: string; value: any; estadoValidacion?: string; guidanceTone?: 'recommended' | 'usual' | 'unusual' }[]; // Opciones globales para búsqueda sin filtro
  relatedFields?: string[]; // Campos que deben resetearse cuando este campo cambia
  multiSelect?: boolean; // Permite selección múltiple (valores separados por coma)
  isAdminField?: boolean; // Indica si el usuario es admin y puede agregar nuevos elementos
  parentId?: number; // ID del elemento padre para crear relaciones (ej: familiaId para especie)
  allowAddNew?: boolean; // Permite agregar nuevos elementos sin validar admin
  addNewLabel?: string; // Texto del botón fijo para agregar una nueva opción
  // 'grid3'/'grid4': matriz de pictogramas (icono sobre texto) a 3/4 columnas — selectores
  // visuales del paso de mediciones (copa, rectitud, madurez, floración, fructificación, espacio).
  optionLayout?: 'auto' | 'grid' | 'list' | 'grid3' | 'grid4'; // Controla si las opciones se muestran en columnas o filas
  hideSearch?: boolean; // Oculta el buscador en el modal
  extraData?: Record<string, any>; // Datos extra necesarios para crear el elemento (ej: tipo de sitio)
  searchPlaceholder?: string; // Placeholder del buscador (p.ej. "Crear nuevo")
  markOptionsSelected?: boolean; // Marca las opciones ya asociadas como seleccionadas (informativo)
  onSelectOption?: (option: { label: string; value: any }) => void; // Handler custom al seleccionar (desambiguacion)
  addNewIcon?: string;
};
