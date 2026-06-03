import { RegisterTreeForm } from '../drawer/presentation/screens/RegisterTree/types';

export type TreeStage = 
  | 'geo_pending'   // Geo lo está llenando ahora (no encolado aún)
  | 'queued'        // En cola, esperando que Daso/Fito trabajen
  | 'in_progress'   // Al menos un rol (Daso o Fito) está trabajando en él
  | 'completed';    // Todos los roles terminaron sus secciones

export interface TreeQueueItem {
  queueId: string;               // UUID único
  form: RegisterTreeForm;        // Datos del formulario
  stage: TreeStage;
  label: string;                 // "Árbol #1", "Árbol #2"...
  createdAt: number;             // Timestamp de creación
  completedSections: {           // Qué roles ya terminaron su parte
    georreferencial: boolean;
    dasometrico: boolean;
    fitosanitario: boolean;
  };
  activeEditors: string[];       // Nombres de quienes lo tienen abierto
}
