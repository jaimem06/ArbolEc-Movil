import { create } from 'zustand';

/**
 * Estado efímero de la herramienta de medición de distancia en los mapas.
 * Guarda los puntos de referencia (A₁…Aₙ) elegidos por el usuario; el punto de
 * captura (B) lo aporta cada mapa (centro vivo o coordenada del formulario).
 *
 * Permite triangular varios puntos a la vez: cada referencia se mide contra el
 * mismo centro B y se dibuja con su propia línea y etiqueta de distancia.
 *
 * No se persiste y no tiene scope de tenant: es geometría visible que se limpia
 * al salir de la pantalla o al cambiar de contexto.
 */

export type MeasureContext = 'inventory' | 'register';

export type MeasureReferenceKind = 'tree' | 'free';

export interface MeasureReference {
  /** Id estable para keys de render y remoción individual. */
  id: string;
  /** Coordenada GeoJSON `[lng, lat]`. */
  coord: [number, number];
  kind: MeasureReferenceKind;
  treeId?: string;
  code?: string;
}

/** Datos de una referencia sin el id (lo asigna el store al agregar). */
export type MeasureReferenceInput = Omit<MeasureReference, 'id'>;

// Contador efímero para ids únicos (se reinicia con la app; no se persiste).
let seq = 0;
const nextId = (): string => `m${++seq}`;

interface MeasureStore {
  measureContext: MeasureContext | null;
  measureEnabled: boolean;
  referencePoints: MeasureReference[];
  /** Activa el modo medición; si cambia de contexto, descarta las referencias previas. */
  enableMeasure: (context: MeasureContext) => void;
  /** Sale del modo medición SIN borrar las referencias (los minimapas las siguen mostrando). */
  disableMeasure: () => void;
  toggleMeasure: (context: MeasureContext) => void;
  /**
   * Agrega una referencia. Si es un árbol ya fijado (mismo `treeId`), lo quita
   * (toggle); para puntos libres siempre agrega uno nuevo.
   */
  addReferencePoint: (ref: MeasureReferenceInput) => void;
  /** Quita una referencia por id (tap sobre el marcador). */
  removeReferencePoint: (id: string) => void;
  /** Limpia todo (botón "×" y limpieza por ciclo de vida). */
  clearMeasurement: () => void;
}

export const useMeasureStore = create<MeasureStore>((set, get) => ({
  measureContext: null,
  measureEnabled: false,
  referencePoints: [],

  enableMeasure: (context) =>
    set((state) =>
      state.measureContext && state.measureContext !== context
        ? { measureContext: context, measureEnabled: true, referencePoints: [] }
        : { measureContext: context, measureEnabled: true }
    ),

  disableMeasure: () => set({ measureEnabled: false }),

  toggleMeasure: (context) => {
    const { measureEnabled, measureContext } = get();
    if (measureEnabled && measureContext === context) {
      set({ measureEnabled: false });
      return;
    }
    get().enableMeasure(context);
  },

  addReferencePoint: (ref) =>
    set((state) => {
      if (ref.kind === 'tree' && ref.treeId) {
        const existing = state.referencePoints.find(
          (p) => p.kind === 'tree' && p.treeId === ref.treeId
        );
        if (existing) {
          // Re-tocar un árbol ya fijado lo quita (toggle).
          return {
            referencePoints: state.referencePoints.filter((p) => p.id !== existing.id),
          };
        }
      }
      return { referencePoints: [...state.referencePoints, { ...ref, id: nextId() }] };
    }),

  removeReferencePoint: (id) =>
    set((state) => ({
      referencePoints: state.referencePoints.filter((p) => p.id !== id),
    })),

  clearMeasurement: () =>
    set({ measureEnabled: false, referencePoints: [], measureContext: null }),
}));

/**
 * Lee el estado de medición acotado a un contexto: solo devuelve `enabled` y
 * `references` cuando el contexto activo coincide, evitando que una medición de
 * inventario se muestre en registro y viceversa.
 */
export const useMeasurement = (context: MeasureContext) => {
  const measureContext = useMeasureStore((s) => s.measureContext);
  const measureEnabled = useMeasureStore((s) => s.measureEnabled);
  const referencePoints = useMeasureStore((s) => s.referencePoints);
  const matches = measureContext === context;
  return {
    enabled: matches && measureEnabled,
    references: matches ? referencePoints : EMPTY_REFERENCES,
  };
};

// Identidad estable para el caso "contexto no coincide" (evita re-render por nuevo array).
const EMPTY_REFERENCES: MeasureReference[] = [];
