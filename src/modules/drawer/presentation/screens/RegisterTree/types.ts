import type { ReactNode } from 'react';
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
  sitioEstadoValidacion?: string;
  ejeVerde?: string; ejeVerdeId?: number;
  emplazamiento?: string; emplazamientoId?: number;
  estadoActual: string; estadoRegistro: string;
  // Correcciones de revisión (solo admin / estado 'En revisión'). Espejo del campo backend
  // observacionesRevision. Persistido en tb_arbol_local y enviado en el push cuando aplica.
  observacionesRevision?: RevisionObservation[];
  // Confirmación explícita "Corregido" del personal de campo (toggle único). Reemplaza la heurística
  // implícita: solo cuando es true se marca la corrección aplicada en backend y sale de "Por Corregir".
  correccionRealizada?: boolean;
  colector: string; comentario: string;
  photoUris?: string[];
  /** Índice (en photoUris) de la foto marcada como principal. Default 0. Estado de UI. */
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
  options?: {
    label: string;
    value: any;
    estadoValidacion?: string;
    icon?: ReactNode;
    guidanceTone?: 'recommended' | 'usual' | 'unusual';
  }[];
  allOptions?: {
    label: string;
    value: any;
    estadoValidacion?: string;
    icon?: ReactNode;
    guidanceTone?: 'recommended' | 'usual' | 'unusual';
  }[]; // Opciones globales para búsqueda sin filtro
  relatedFields?: string[]; // Campos que deben resetearse cuando este campo cambia
  multiSelect?: boolean; // Permite selección múltiple (valores separados por coma)
  isAdminField?: boolean; // Indica si el usuario es admin y puede agregar nuevos elementos
  parentId?: number; // ID del elemento padre para crear relaciones (ej: familiaId para especie)
  allowAddNew?: boolean; // Permite agregar nuevos elementos sin validar admin
  addNewLabel?: string; // Texto del botón fijo para agregar una nueva opción
  optionLayout?: 'auto' | 'grid' | 'list' | 'grid3' | 'grid4'; // Columnas/filas ('grid3'/'grid4' = 3 o 4 columnas con icono)
  hideSearch?: boolean; // Oculta el buscador en el modal
  searchPlaceholder?: string; // Placeholder del buscador (ej: 'Crear nuevo' en nombre común informativo)
  markOptionsSelected?: boolean; // Muestra las opciones verificadas como seleccionadas (informativo)
  // Override de selección: si está definido, al tocar una opción existente se delega a este callback
  // (en vez de la lógica por-campo de handleSelect). Usado en modo Común para cambiar de especie sin
  // borrar el nombre común (la limpieza por defecto del campo especie sí lo borraría).
  onSelectOption?: (option: { label: string; value: any; estadoValidacion?: string }) => void;
  extraData?: Record<string, any>; // Datos extra necesarios para crear el elemento (ej: tipo de sitio)
};
