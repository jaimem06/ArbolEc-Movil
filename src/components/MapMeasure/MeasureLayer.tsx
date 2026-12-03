import React, { useMemo } from 'react';
import MapboxGL from '@rnmapbox/maps';
import type { FeatureCollection, LineString, Point } from 'geojson';
import { MEASURE_COLORS } from '@config/measureStyle';
import {
  buildSegmentArrowFeatures,
  buildSegmentLabelFeatures,
  buildSegmentLineFeatures,
} from '@utils/measureGeometry';
import type { MeasurePoint, MeasureSegment } from '@store/slices/measureSlice';

interface MeasureLayerProps {
  points: MeasurePoint[];
  segments: MeasureSegment[];
  /** Props de slot para satélite estándar/3D (mismo patrón que boundary/árboles). */
  slotProps?: Record<string, unknown>;
  idPrefix?: string;
  /** Dibuja la distancia y el rumbo de cada segmento sobre el mapa. */
  showLabels?: boolean;
}

const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;

/** Clave de memo: identidad + geometría de los puntos (cambia al arrastrar). */
const pointsKey = (points: MeasurePoint[]): string =>
  points.map((p) => `${p.id}:${round6(p.coord[0])},${round6(p.coord[1])}`).join('|');

const segmentsKey = (segments: MeasureSegment[]): string =>
  segments.map((s) => `${s.id}:${s.aId}-${s.bId}`).join('|');

const emptyCollection = <T extends LineString | Point>(
  features: FeatureCollection<T>['features']
): FeatureCollection<T> => ({ type: 'FeatureCollection', features });

/**
 * Capa de las uniones de la medición: se monta DENTRO de un `<MapboxGL.MapView>`. Dibuja
 * una línea por cada unión explícita entre dos puntos y, en su punto medio, la distancia y
 * el rumbo del segmento.
 *
 * Los vértices (pines) los dibuja `MeasureMarkers` por separado, que además los hace
 * arrastrables y seleccionables. SRP: esta capa representa las conexiones; los marcadores,
 * los puntos.
 */
export default function MeasureLayer({
  points,
  segments,
  slotProps,
  idPrefix = 'measure',
  showLabels = false,
}: MeasureLayerProps) {
  const pointsK = pointsKey(points);
  const segmentsK = segmentsKey(segments);
  const slot = slotProps ?? {};

  const linesShape = useMemo<FeatureCollection<LineString>>(
    () => emptyCollection<LineString>(buildSegmentLineFeatures(points, segments)),
    // Memoizado por geometría redondeada para no recrear identidad en cada frame.
    [pointsK, segmentsK] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const labelsShape = useMemo<FeatureCollection<Point>>(
    () => emptyCollection<Point>(buildSegmentLabelFeatures(points, segments)),
    [pointsK, segmentsK] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const arrowsShape = useMemo<FeatureCollection<LineString>>(
    () => emptyCollection<LineString>(buildSegmentArrowFeatures(points, segments)),
    [pointsK, segmentsK] // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (linesShape.features.length === 0) return null;

  return (
    <>
      <MapboxGL.ShapeSource id={`${idPrefix}-lines`} shape={linesShape}>
        <MapboxGL.LineLayer
          id={`${idPrefix}-line-layer`}
          style={
            {
              lineColor: ['coalesce', ['get', 'color'], MEASURE_COLORS.whiteStroke],
              lineWidth: 2.5,
              lineCap: 'round',
              lineJoin: 'round',
            } as any
          }
          {...slot}
        />
      </MapboxGL.ShapeSource>

      {arrowsShape.features.length > 0 && (
        <MapboxGL.ShapeSource id={`${idPrefix}-arrows`} shape={arrowsShape}>
          {/* Chevron geométrico en el extremo de llegada: indica la dirección de la unión. */}
          <MapboxGL.LineLayer
            id={`${idPrefix}-arrow-layer`}
            style={
              {
                lineColor: ['coalesce', ['get', 'color'], MEASURE_COLORS.whiteStroke],
                lineWidth: 2.5,
                lineCap: 'round',
                lineJoin: 'round',
              } as any
            }
            {...slot}
          />
        </MapboxGL.ShapeSource>
      )}

      {showLabels && labelsShape.features.length > 0 && (
        <MapboxGL.ShapeSource id={`${idPrefix}-labels`} shape={labelsShape}>
          <MapboxGL.SymbolLayer
            id={`${idPrefix}-label-layer`}
            style={
              {
                textField: ['get', 'label'],
                textSize: 11,
                textColor: '#FFFFFF',
                textHaloColor: '#102536',
                textHaloWidth: 1.6,
                textHaloBlur: 0.2,
                textFont: ['Open Sans Bold'],
                textAnchor: 'bottom',
                textOffset: [0, -0.8],
                textAllowOverlap: true,
                textIgnorePlacement: true,
              } as any
            }
            {...slot}
          />
        </MapboxGL.ShapeSource>
      )}
    </>
  );
}
