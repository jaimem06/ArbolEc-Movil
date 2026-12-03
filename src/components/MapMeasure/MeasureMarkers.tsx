import React, { memo } from 'react';
import { View, Text } from 'react-native';
import MapboxGL from '@rnmapbox/maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { MEASURE_COLORS, measurePointColor } from '@config/measureStyle';
import type { MeasurePoint } from '@store/slices/measureSlice';
import { mapMeasureStyles as styles } from './MapMeasure.styles';

interface MeasureMarkersProps {
  points: MeasurePoint[];
  /** Punto seleccionado como origen de unión (se resalta). */
  linkFrom: number | null;
  /** Punto con el arrastre armado: su pin es arrastrable y muestra las flechas. */
  armedId: number | null;
  /** Toque sobre un pin: alterna su selección para unir. */
  onSelect: (id: number) => void;
  /** Fin del arrastre: coordenada geográfica final (la aporta el arrastre nativo). */
  onDragEnd: (id: number, coord: [number, number]) => void;
  idPrefix?: string;
}

/** Contraste de texto sobre el color del pin: negro sobre claros, blanco sobre oscuros. */
const labelColorOn = (hex: string): string => {
  const raw = hex.replace('#', '');
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? MEASURE_COLORS.pointStroke : MEASURE_COLORS.whiteStroke;
};

/** Indicador de arrastre: 4 flechas centradas alrededor del pin, no interactivas. */
function DragArrows() {
  return (
    <View style={styles.dragArrows} pointerEvents="none">
      <View style={[styles.dragArrow, styles.dragArrowUp]} />
      <View style={[styles.dragArrow, styles.dragArrowDown]} />
      <View style={[styles.dragArrow, styles.dragArrowLeft]} />
      <View style={[styles.dragArrow, styles.dragArrowRight]} />
    </View>
  );
}

const SingleMarker = memo(function SingleMarker({
  point,
  selected,
  armed,
  onSelect,
  onDragEnd,
  idPrefix,
}: {
  point: MeasurePoint;
  selected: boolean;
  armed: boolean;
  onSelect: (id: number) => void;
  onDragEnd: (id: number, coord: [number, number]) => void;
  idPrefix: string;
}) {
  const color = measurePointColor(point.colorIndex);
  const textColor = labelColorOn(color);
  const locked = Boolean(point.locked);
  const draggable = armed && !locked;

  return (
    <MapboxGL.PointAnnotation
      // Remonta al armar/desarmar: en Android el hijo del PointAnnotation es un bitmap capturado
      // al montar, así que sin remontar no aparecerían las flechas ni se activaría `draggable`.
      key={`${idPrefix}-${point.id}-${draggable ? 'd' : 'n'}`}
      id={`${idPrefix}-${point.id}`}
      coordinate={point.coord}
      draggable={draggable}
      onSelected={() => onSelect(point.id)}
      onDragEnd={(payload: any) => {
        const c = payload?.geometry?.coordinates;
        if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
          onDragEnd(point.id, [Number(c[0]), Number(c[1])]);
        }
      }}
    >
      <View style={styles.markerHit}>
        {armed && <DragArrows />}
        <View
          style={[
            styles.markerPin,
            { backgroundColor: color, borderColor: MEASURE_COLORS.pointStroke },
            selected && styles.markerPinSelected,
          ]}
        >
          {point.kind === 'tree' ? (
            <MaterialCommunityIcons name="tree" size={13} color={textColor} />
          ) : (
            <Text style={[styles.markerLabel, { color: textColor }]} allowFontScaling={false}>
              {point.label}
            </Text>
          )}
          {locked && (
            <View style={styles.markerLockBadge}>
              <MaterialCommunityIcons name="lock" size={9} color={MEASURE_COLORS.whiteStroke} />
            </View>
          )}
        </View>
      </View>
    </MapboxGL.PointAnnotation>
  );
});

/**
 * Pines de los vértices de la medición, como `PointAnnotation` (toque nativo fiable):
 * - Toque → selecciona para unir (`onSelected`, no lo intercepta el mapa).
 * - Arrastre → SOLO cuando el punto está "armado" (botón "Mover" o long-press del mapa). Mientras
 *   está armado el host bloquea el gesto del mapa, así el arrastre no compite con el desplazamiento.
 *
 * El arrastre nativo entrega la coordenada final en `onDragEnd`; no hace falta convertir pantalla↔geo.
 */
export default function MeasureMarkers({
  points,
  linkFrom,
  armedId,
  onSelect,
  onDragEnd,
  idPrefix = 'measure-marker',
}: MeasureMarkersProps) {
  return (
    <>
      {points.map((point) => (
        <SingleMarker
          key={point.id}
          point={point}
          selected={linkFrom === point.id}
          armed={armedId === point.id}
          onSelect={onSelect}
          onDragEnd={onDragEnd}
          idPrefix={idPrefix}
        />
      ))}
    </>
  );
}
