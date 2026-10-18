import { Platform, ViewStyle } from 'react-native';
import { spacing } from '@styles/theme';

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
  bottom: number;
}

export const getMapFabMetrics = (width: number): MapFabMetrics => {
  const isTablet = width >= MAP_FAB_TABLET_MIN_WIDTH;
  return {
    isTablet,
    size: isTablet ? 56 : 48,
    iconSize: isTablet ? 28 : 22,
    gap: spacing.md,
    right: isTablet ? spacing.xl : spacing.lg,
    bottom: spacing.xl + (Platform.OS === 'ios' ? 34 : 0),
  };
};

export const getMapFabSlotBottom = (slot: number, width: number): number => {
  const { bottom, size, gap } = getMapFabMetrics(width);
  return bottom + slot * (size + gap);
};

/** Posición absoluta del slot; el tamaño y el aspecto los pone cada botón. */
export const getMapFabSlotStyle = (slot: number, width: number): ViewStyle => ({
  position: 'absolute',
  right: getMapFabMetrics(width).right,
  bottom: getMapFabSlotBottom(slot, width),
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
export const getMapFabColumnBoxStyle = (slot: number, width: number): ViewStyle => {
  const { right, size } = getMapFabMetrics(width);
  return {
    position: 'absolute',
    right: 0,
    width: size + right * 2,
    bottom: getMapFabSlotBottom(slot, width),
    alignItems: 'center',
  };
};
