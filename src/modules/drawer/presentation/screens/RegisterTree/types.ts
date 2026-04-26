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
  seccion?: string;
  seccionLabel?: string;
  parroquia?: string;
  parroquiaLabel?: string;
  estadoActual: string; estadoRegistro: string;
  colector: string; comentario: string;
  photoUris?: string[];
  referencia_ubicacion?: string;
  prioridadAtencion?: string;

  // IDs internos para cascadas
  familiaId?: number; especieId?: number; nombreComunId?: number;

  // Paso 2
  altitud: string; lat: string; lng: string;
  circunferencia: string; diametro: string; alturaTotal: string;
  alturaComercial: string; copaNS: string; copaEO: string;
  follaje: string; madurez: string; floracion: string; fructificacion: string;
  rectitud: string; espacioCrec: string;

  // Paso 3
  fitosanitario: Fitosanitario;
  enfermedades: string; ubicEnfermedades: string;
  plagas: string; ubicPlagas: string;
  problemasFisicos: string;
  riesgos: Riesgos;
  acciones: string;
};

export type PickerState = { 
  open: boolean; 
  field?: string; 
  displayName?: string;
  options?: { label: string; value: any }[]; 
  allOptions?: { label: string; value: any }[]; // Opciones globales para búsqueda sin filtro
  relatedFields?: string[]; // Campos que deben resetearse cuando este campo cambia
  multiSelect?: boolean; // Permite selección múltiple (valores separados por coma)
  isAdminField?: boolean; // Indica si el usuario es admin y puede agregar nuevos elementos
  parentId?: number; // ID del elemento padre para crear relaciones (ej: familiaId para especie)
  allowAddNew?: boolean; // Permite agregar nuevos elementos sin validar admin
  extraData?: Record<string, any>; // Datos extra necesarios para crear el elemento (ej: tipo de sitio)
};
