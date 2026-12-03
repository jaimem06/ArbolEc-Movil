/**
 * Paleta y constantes visuales de la herramienta de medición de distancia (2 fases).
 *
 * Espejo de `ArbolEc-web/src/config/measureStyle.js`: los colores deben coincidir con
 * los del web para que una misma medición se vea igual en ambas plataformas.
 */

export const MEASURE_COLORS = {
  /** Borde del pin (el relleno es el color cíclico del punto). */
  pointStroke: '#0c2342',
  whiteStroke: '#ffffff',
} as const;

/**
 * Colores por punto. Se ciclan por `colorIndex % length` para que cada punto tenga un
 * color distinto y estable que se conserva al moverlo o al borrar otros puntos.
 */
export const MEASURE_POINT_COLORS = [
  '#FFB020', // ámbar
  '#22D3EE', // cian
  '#A855F7', // violeta
  '#34D399', // esmeralda
  '#F472B6', // rosa
  '#F59E0B', // naranja
  '#60A5FA', // azul
  '#FB7185', // coral
];

// Módulo positivo: soporta índices negativos sin devolver undefined.
const cyc = (arr: string[], index: number): string => {
  const n = arr.length;
  return arr[((index % n) + n) % n];
};

/** Color del punto según su índice cíclico. */
export const measurePointColor = (colorIndex: number): string =>
  cyc(MEASURE_POINT_COLORS, colorIndex);

/** Colores por segmento (línea + etiqueta). Reusa la misma paleta. */
export const MEASURE_SEGMENT_COLORS = MEASURE_POINT_COLORS;

/** Color del segmento según su índice cíclico. */
export const measureSegmentColor = (colorIndex: number): string =>
  cyc(MEASURE_SEGMENT_COLORS, colorIndex);

/** Convierte un hex (`#RRGGBB` o `#RGB`) a `rgba()` con el alpha dado. */
export const hexToRgba = (hex: string, alpha = 1): string => {
  const raw = String(hex).replace('#', '');
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  const value = parseInt(full, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/**
 * Radio de enganche (snap) en metros al soltar un pin cerca de un árbol.
 *
 * El web usa píxeles (`MEASURE_SNAP_PX = 18`) porque consulta las features renderizadas
 * bajo el cursor. En móvil el arrastre devuelve una coordenada, no un píxel, así que el
 * enganche se resuelve por distancia real al árbol más cercano.
 */
export const MEASURE_SNAP_METERS = 4;
