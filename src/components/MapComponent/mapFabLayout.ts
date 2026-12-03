import { createContext, useContext } from 'react';
import { Platform, ViewStyle } from 'react-native';
import { spacing } from '@styles/theme';

/** Márgenes del sistema (safe area) que los controles del mapa deben salvar. */
export interface MapFabInsets {
  bottom: number;
  left: number;
  right: number;
}

/**
 * Lo provee el host cuando el mapa llega a los bordes de la pantalla (p. ej. a pantalla completa:
 * con edge-to-edge, en Android la barra de navegación de tres botones tapaba la leyenda, y en
 * horizontal queda a un costado, sobre la columna de FAB). Valor: `useSafeAreaInsets()`.
 * Sin proveedor (`null`: mapa sobre la barra de pestañas o dentro de un panel) se usan los márgenes
 * de siempre.
 */
export const MapFabInsetsContext = createContext<MapFabInsets | null>(null);

export const useMapFabInsets = (): MapFabInsets | null => useContext(MapFabInsetsContext);

/**
 * Columna única de botones flotantes (FAB) de los mapas completos, anclada abajo-derecha.
 * Cada control ocupa un slot fijo, de abajo hacia arriba, con el mismo tamaño, borde derecho y
 * separación: así quedan centrados entre sí y no se pisan (antes cada FAB tenía su propio
 * `bottom`/`right`, el de medir iba suelto a la izquierda y en tablet el de ubicación tapaba al
 * de estilos).
 *
 * Slot 0: selector de estilo · 1: mi ubicación · 2: medir · 3+: brújula de medición.
 * Un host que no usa un slot lo deja vacío para conservar la posición de los demás.
 */
export const MAP_FAB_SLOT = {
  styleSelector: 0,
  geolocation: 1,
  measure: 2,
  measureCompass: 3,
} as const;

/** Mismo umbral de tablet que usaban GeolocationButton y MapStyleSelector. */
const MAP_FAB_TABLET_MIN_WIDTH = 768;

export interface MapFabMetrics {
  isTablet: boolean;
  size: number;
  iconSize: number;
  gap: number;
  right: number;
  /** Margen izquierdo equivalente (para controles anclados a la izquierda, como la leyenda). */
  left: number;
  bottom: number;
}

/** `insets`: márgenes del sistema a salvar (ver MapFabInsetsContext); null = los de siempre. */
export const getMapFabMetrics = (width: number, insets: MapFabInsets | null = null): MapFabMetrics => {
  const isTablet = width >= MAP_FAB_TABLET_MIN_WIDTH;
  const side = isTablet ? spacing.xl : spacing.lg;
  return {
    isTablet,
    size: isTablet ? 56 : 48,
    iconSize: isTablet ? 28 : 22,
    gap: spacing.md,
    right: side + (insets?.right ?? 0),
    left: side + (insets?.left ?? 0),
    bottom: spacing.xl + (insets ? insets.bottom : (Platform.OS === 'ios' ? 34 : 0)),
  };
};

export const getMapFabSlotBottom = (slot: number, width: number, insets: MapFabInsets | null = null): number => {
  const { bottom, size, gap } = getMapFabMetrics(width, insets);
  return bottom + slot * (size + gap);
};

/** Posición absoluta del slot; el tamaño y el aspecto los pone cada botón. */
export const getMapFabSlotStyle = (slot: number, width: number, insets: MapFabInsets | null = null): ViewStyle => ({
  position: 'absolute',
  right: getMapFabMetrics(width, insets).right,
  bottom: getMapFabSlotBottom(slot, width, insets),
});

/** Tamaño circular del FAB según el ancho de pantalla. */
export const getMapFabSizeStyle = (width: number): ViewStyle => {
  const { size } = getMapFabMetrics(width);
  return { width: size, height: size, borderRadius: size / 2 };
};

/**
 * Caja centrada sobre la columna para contenido más ancho que un FAB (p. ej. la brújula y su
 * lectura): ocupa desde el borde derecho de la pantalla hasta el mismo margen al otro lado del
 * FAB, así su centro coincide con el centro de los botones.
 */
export const getMapFabColumnBoxStyle = (slot: number, width: number, insets: MapFabInsets | null = null): ViewStyle => {
  const { right, size } = getMapFabMetrics(width, insets);
  return {
    position: 'absolute',
    right: 0,
    width: size + right * 2,
    bottom: getMapFabSlotBottom(slot, width, insets),
    alignItems: 'center',
  };
};
