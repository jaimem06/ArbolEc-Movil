/**
 * Reglas de "deslizar hacia abajo para cerrar" de los paneles inferiores. Valores en dp (independientes
 * de la densidad de pantalla) y relativos a la altura real del panel, para que el gesto se sienta igual
 * en un teléfono pequeño y en una tablet. Sin dependencias de React Native: se prueban en Node.
 */

export const SWIPE_DISMISS = {
  /** Movimiento mínimo hacia abajo para tomar el gesto (por debajo es un toque). */
  activationDp: 6,
  /** Fracción de la altura del panel que hay que arrastrar para cerrarlo... */
  closeFraction: 0.22,
  /** ...acotada a este rango. */
  minCloseDp: 72,
  maxCloseDp: 160,
  /** Un lanzamiento rápido (dp/ms) cierra aunque el recorrido sea corto. */
  flingVelocity: 0.5,
  minFlingDp: 16,
  /** Arrastrar hacia arriba solo estira un poco (resistencia). */
  overdragDp: 24,
  /** Duración de la salida, según la velocidad del dedo. */
  minDurationMs: 120,
  maxDurationMs: 260,
} as const;

export interface DragSample {
  dx: number;
  dy: number;
  /** Velocidad vertical en dp/ms (la de PanResponder). */
  vy: number;
  numberActiveTouches: number;
}

/** Un dedo, hacia abajo y claramente vertical: no se confunde con un toque ni con un deslizamiento lateral. */
export const isVerticalDownDrag = (g: DragSample): boolean =>
  g.numberActiveTouches === 1 && g.dy > SWIPE_DISMISS.activationDp && Math.abs(g.dy) > Math.abs(g.dx) * 1.2;

/** Distancia que hay que arrastrar para cerrar un panel de esta altura. */
export const closeDistance = (sheetHeight: number): number =>
  Math.min(SWIPE_DISMISS.maxCloseDp, Math.max(SWIPE_DISMISS.minCloseDp, (sheetHeight || 0) * SWIPE_DISMISS.closeFraction));

export const shouldDismiss = (g: Pick<DragSample, 'dy' | 'vy'>, sheetHeight: number): boolean =>
  g.dy >= closeDistance(sheetHeight) || (g.vy >= SWIPE_DISMISS.flingVelocity && g.dy >= SWIPE_DISMISS.minFlingDp);

/** Desplazamiento del panel mientras se arrastra: sigue al dedo hacia abajo y resiste hacia arriba. */
export const dragOffset = (dy: number): number =>
  dy >= 0 ? dy : -Math.min(SWIPE_DISMISS.overdragDp, -dy / 4);

/** La salida termina a la velocidad del dedo (con límites): un lanzamiento rápido no se siente frenado. */
export const dismissDuration = (remainingDp: number, vy: number): number =>
  Math.min(SWIPE_DISMISS.maxDurationMs, Math.max(SWIPE_DISMISS.minDurationMs, Math.max(0, remainingDp) / Math.max(vy, 1.2)));
