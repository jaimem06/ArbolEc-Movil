import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

/**
 * Estado EFÍMERO de la herramienta de medición de distancia, en dos fases. Espejo del
 * modelo del web (`ArbolEc-web/src/redux/slices/Map/measure.js`) para que ambas
 * plataformas se usen igual.
 *
 * 1) Fase de mira (`referenceFixed === false`): el marcador central apunta a una
 *    ubicación pendiente. "Fijar" congela el centro del mapa como punto de referencia;
 *    tocar un árbol lo fija como ese árbol. Desde ese momento el punto queda anclado al
 *    terreno: desplazar, rotar o hacer zoom en el mapa ya NO lo mueve.
 *
 * 2) Fase de marcadores (`referenceFixed === true`): los puntos nuevos nacen sueltos y el
 *    usuario decide explícitamente qué unir con qué (`linkFrom` + `connectPoints`).
 *
 * No se persiste ni tiene scope de tenant: es geometría visible que se limpia al salir de
 * la pantalla. `measureContext` ('inventory' | 'register') aísla la medición entre el mapa
 * de inventario y el del formulario de registro.
 */

export type MeasureContext = 'inventory' | 'register';

export type MeasurePointKind = 'tree' | 'free';

export interface MeasurePoint {
  /** Id numérico estable; también es el `colorIndex` con el que nace. */
  id: number;
  /** Coordenada GeoJSON `[lng, lat]`. */
  coord: [number, number];
  colorIndex: number;
  kind: MeasurePointKind;
  treeId?: string;
  code?: string;
  /** Etiqueta corta: letra (A, B, C…) para libres, código para árboles. */
  label: string;
  /**
   * Punto bloqueado: no se arrastra, une, desvincula ni elimina; solo se puede
   * seleccionar para inspeccionar. Una "Medición" (grupo conexo) está bloqueada
   * cuando TODOS sus puntos lo están.
   */
  locked?: boolean;
}

export interface MeasureSegment {
  id: number;
  /** Origen de la unión; el rumbo de la etiqueta se mide de `aId` hacia `bId`. */
  aId: number;
  bId: number;
  colorIndex: number;
}

/** Datos de un punto nuevo; el store asigna id, color y etiqueta. */
export interface MeasurePointInput {
  coord: [number, number];
  kind?: MeasurePointKind;
  treeId?: string;
  code?: string;
}

interface MeasureState {
  measureContext: MeasureContext | null;
  measureEnabled: boolean;
  referenceFixed: boolean;
  points: MeasurePoint[];
  segments: MeasureSegment[];
  /** Punto origen seleccionado mientras se une. */
  linkFrom: number | null;
  /**
   * Punto con el arrastre "armado" desde el botón "Mover": su pin se arrastra sin exigir
   * mantener presionado. El long-press del gesto NO usa este campo (arma localmente), así
   * que solo cambia entre gestos, nunca durante un arrastre activo.
   */
  dragArmedId: number | null;
  pointSeq: number;
  segmentSeq: number;
  /** Secuencia de letras para puntos libres (A, B, C…). */
  freeSeq: number;
}

const INITIAL_STATE: MeasureState = {
  measureContext: null,
  measureEnabled: false,
  referenceFixed: false,
  points: [],
  segments: [],
  linkFrom: null,
  dragArmedId: null,
  pointSeq: 0,
  segmentSeq: 0,
  freeSeq: 0,
};

/** Vuelve a la fase de mira y reinicia contadores (letras desde "A"). */
const resetPath = (): Omit<MeasureState, 'measureContext' | 'measureEnabled'> => ({
  referenceFixed: false,
  points: [],
  segments: [],
  linkFrom: null,
  dragArmedId: null,
  pointSeq: 0,
  segmentSeq: 0,
  freeSeq: 0,
});

/** Etiqueta de letra para puntos libres: 0→A, 1→B, … 25→Z, 26→AA… */
const letterLabel = (index: number): string => {
  let i = index + 1;
  let label = '';
  while (i > 0) {
    const remainder = (i - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    i = Math.floor((i - 1) / 26);
  }
  return label;
};

/** Crea el vértice nuevo a partir del estado actual, sin mutarlo. */
const createPoint = (
  state: MeasureState,
  { coord, kind = 'free', treeId, code }: MeasurePointInput
): { point: MeasurePoint; pointSeq: number; freeSeq: number } => {
  const id = state.pointSeq;
  const isTree = kind === 'tree';
  const label = isTree
    ? code || (treeId != null ? `#${treeId}` : '·')
    : letterLabel(state.freeSeq);

  return {
    point: { id, coord, colorIndex: id, kind, treeId, code, label, locked: false },
    pointSeq: state.pointSeq + 1,
    freeSeq: isTree ? state.freeSeq : state.freeSeq + 1,
  };
};

const isValidCoord = (coord: unknown): coord is [number, number] =>
  Array.isArray(coord) &&
  coord.length === 2 &&
  Number.isFinite(coord[0]) &&
  Number.isFinite(coord[1]);

/** ¿El punto con este id está bloqueado? (ausente o no encontrado → false). */
const pointLocked = (points: MeasurePoint[], id: number): boolean =>
  Boolean(points.find((p) => p.id === id)?.locked);

interface MeasureStore extends MeasureState {
  /** Activa el modo medición; si cambia de contexto, descarta la medición previa. */
  enableMeasure: (context: MeasureContext) => void;
  /** Sale del modo medición SIN borrar la medición (se conserva para reactivar). */
  disableMeasure: () => void;
  toggleMeasure: (context: MeasureContext) => void;
  /** Fija la referencia y pasa a la fase de marcadores. */
  fixReference: (input: MeasurePointInput) => void;
  /** Agrega un punto suelto (una medición nueva de 1). */
  addPoint: (input: MeasurePointInput) => void;
  /** Reposiciona un vértice y actualiza su marca de árbol (snap/unsnap del arrastre). */
  updatePoint: (id: number, input: MeasurePointInput) => void;
  /** Selecciona/limpia el punto origen para unir. */
  setLinkFrom: (id: number | null) => void;
  /** Arma el arrastre inmediato de un punto (botón "Mover"); no-op si está bloqueado. */
  armDrag: (id: number) => void;
  /** Une dos puntos existentes (fusiona sus grupos si eran distintos). */
  connectPoints: (fromId: number, toId: number) => void;
  /** Quita solo las líneas que tocan al punto; lo deja aislado. */
  unlinkPoint: (id: number) => void;
  /** Elimina un punto y sus líneas. */
  removePoint: (id: number) => void;
  /** Quita una medición completa (grupo conexo). */
  removeMeasureGroup: (pointIds: number[]) => void;
  /** Bloquea/desbloquea todos los puntos de una medición (evita mover/eliminar por error). */
  toggleGroupLock: (pointIds: number[]) => void;
  /** Limpia todo (botón "×" y limpieza por ciclo de vida). */
  clearMeasurement: () => void;
}

export const useMeasureStore = create<MeasureStore>((set, get) => ({
  ...INITIAL_STATE,

  enableMeasure: (context) =>
    set((state) =>
      state.measureContext && state.measureContext !== context
        ? { ...resetPath(), measureContext: context, measureEnabled: true }
        : { measureContext: context, measureEnabled: true }
    ),

  disableMeasure: () => set({ measureEnabled: false, dragArmedId: null }),

  toggleMeasure: (context) => {
    const { measureEnabled, measureContext } = get();
    if (measureEnabled && measureContext === context) {
      set({ measureEnabled: false });
      return;
    }
    get().enableMeasure(context);
  },

  fixReference: (input) =>
    set((state) => {
      if (!isValidCoord(input.coord)) return state;
      const { point, pointSeq, freeSeq } = createPoint(state, input);
      return {
        points: [...state.points, point],
        pointSeq,
        freeSeq,
        referenceFixed: true,
      };
    }),

  addPoint: (input) =>
    set((state) => {
      if (!isValidCoord(input.coord)) return state;
      // No duplicar un árbol ya marcado: el web aplica la misma guarda.
      if (
        input.kind === 'tree' &&
        input.treeId != null &&
        state.points.some((p) => p.kind === 'tree' && p.treeId === input.treeId)
      ) {
        return state;
      }
      const { point, pointSeq, freeSeq } = createPoint(state, input);
      return { points: [...state.points, point], pointSeq, freeSeq };
    }),

  updatePoint: (id, { coord, kind, treeId, code }) =>
    set((state) => {
      if (!isValidCoord(coord)) return state;
      // Un punto bloqueado no se reposiciona (defensa junto al gate de arrastre del pin).
      if (pointLocked(state.points, id)) return state;
      return {
        // Al soltar el arrastre, se desarma (el long-press vuelve a exigirse la próxima vez).
        dragArmedId: null,
        points: state.points.map((point) => {
          if (point.id !== id) return point;
          const next: MeasurePoint = { ...point, coord };
          if (kind !== undefined) {
            next.kind = kind;
            // Al enganchar adopta el árbol; al soltarse libre pierde su marca.
            next.treeId = kind === 'tree' ? treeId : undefined;
            next.code = kind === 'tree' ? code : undefined;
          }
          return next;
        }),
      };
    }),

  setLinkFrom: (id) =>
    set((state) => ({
      linkFrom: id != null && state.points.some((p) => p.id === id) ? id : null,
      // Cambiar/limpiar la selección desarma cualquier arrastre pendiente.
      dragArmedId: null,
    })),

  armDrag: (id) =>
    set((state) => {
      // No se arma un punto bloqueado; se selecciona y se arma en un solo paso.
      if (pointLocked(state.points, id)) return { linkFrom: id, dragArmedId: null };
      return { linkFrom: id, dragArmedId: id };
    }),

  connectPoints: (fromId, toId) =>
    set((state) => {
      if (fromId === toId) return state;
      const has = (id: number) => state.points.some((p) => p.id === id);
      if (!has(fromId) || !has(toId)) return state;
      // No unir hacia/desde un punto bloqueado (cerraría selección igual): limpia y sale.
      if (pointLocked(state.points, fromId) || pointLocked(state.points, toId)) {
        return { linkFrom: null, dragArmedId: null };
      }

      const duplicated = state.segments.some(
        (s) =>
          (s.aId === fromId && s.bId === toId) || (s.aId === toId && s.bId === fromId)
      );
      // La acción de unir siempre termina la selección, aunque el par ya existiera.
      if (duplicated) return { linkFrom: null, dragArmedId: null };

      return {
        linkFrom: null,
        dragArmedId: null,
        segments: [
          ...state.segments,
          {
            id: state.segmentSeq,
            aId: fromId,
            bId: toId,
            colorIndex: state.segmentSeq,
          },
        ],
        segmentSeq: state.segmentSeq + 1,
      };
    }),

  unlinkPoint: (id) =>
    set((state) => {
      if (pointLocked(state.points, id)) return state;
      return {
        segments: state.segments.filter((s) => s.aId !== id && s.bId !== id),
        linkFrom: null,
        dragArmedId: null,
      };
    }),

  removePoint: (id) =>
    set((state) => {
      if (pointLocked(state.points, id)) return state;
      const points = state.points.filter((p) => p.id !== id);
      if (points.length === 0) return resetPath();
      return {
        points,
        segments: state.segments.filter((s) => s.aId !== id && s.bId !== id),
        linkFrom: state.linkFrom === id ? null : state.linkFrom,
        dragArmedId: null,
      };
    }),

  removeMeasureGroup: (pointIds) =>
    set((state) => {
      const ids = new Set(pointIds);
      if (ids.size === 0) return state;
      // Un grupo bloqueado no se elimina (basta con que algún punto suyo lo esté).
      if (state.points.some((p) => ids.has(p.id) && p.locked)) return state;
      const points = state.points.filter((p) => !ids.has(p.id));
      if (points.length === 0) return resetPath();
      return {
        points,
        segments: state.segments.filter((s) => !ids.has(s.aId) && !ids.has(s.bId)),
        linkFrom:
          state.linkFrom != null && ids.has(state.linkFrom) ? null : state.linkFrom,
        dragArmedId: null,
      };
    }),

  toggleGroupLock: (pointIds) =>
    set((state) => {
      const ids = new Set(pointIds);
      if (ids.size === 0) return state;
      // Bloqueada si TODOS sus puntos lo están → alterna al estado opuesto.
      const groupPoints = state.points.filter((p) => ids.has(p.id));
      if (groupPoints.length === 0) return state;
      const nextLocked = !groupPoints.every((p) => p.locked);
      return {
        dragArmedId: null,
        points: state.points.map((p) =>
          ids.has(p.id) ? { ...p, locked: nextLocked } : p
        ),
      };
    }),

  clearMeasurement: () => set({ ...INITIAL_STATE }),
}));

// Identidades estables para el caso "contexto no coincide" (evita re-render por array nuevo).
const EMPTY_POINTS: MeasurePoint[] = [];
const EMPTY_SEGMENTS: MeasureSegment[] = [];

/**
 * Lee el estado de medición acotado a un contexto: solo devuelve datos cuando el contexto
 * activo coincide, evitando que una medición de inventario se muestre en registro y
 * viceversa.
 */
export const useMeasurement = (context: MeasureContext) =>
  useMeasureStore(
    useShallow((state) => {
      const matches = state.measureContext === context;
      return {
        enabled: matches && state.measureEnabled,
        referenceFixed: matches ? state.referenceFixed : false,
        points: matches ? state.points : EMPTY_POINTS,
        segments: matches ? state.segments : EMPTY_SEGMENTS,
        linkFrom: matches ? state.linkFrom : null,
        dragArmedId: matches ? state.dragArmedId : null,
      };
    })
  );
