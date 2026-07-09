import React, { useMemo } from 'react';
import MapboxGL from '@rnmapbox/maps';
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import { colors } from '@styles/theme';
import { formatDistance, haversineMeters } from '@utils/distanceUtils';
import type { MeasureReference } from '@store/slices/measureSlice';

interface MeasureLayerProps {
  /** Puntos de referencia (A₁…Aₙ) en orden GeoJSON `[lng, lat]`. */
  references: MeasureReference[];
  /** Punto de captura (B) en orden GeoJSON `[lng, lat]`. */
  capture: [number, number] | null;
  /** Props de slot para satélite estándar/3D (mismo patrón que boundary/árboles). */
  slotProps?: Record<string, unknown>;
  idPrefix?: string;
  /** Si se provee, tocar un marcador de referencia lo quita. */
  onRemovePoint?: (id: string) => void;
  /** Dibuja la distancia de cada punto al centro como etiqueta sobre el mapa. */
  showLabels?: boolean;
}

const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;
const coordKey = (c: [number, number] | null): string =>
  c ? `${round6(c[0])},${round6(c[1])}` : 'none';
const refsKey = (refs: MeasureReference[]): string =>
  refs.map((r) => `${r.id}:${coordKey(r.coord)}`).join('|');

/**
 * Capa de medición: se monta DENTRO de un `<MapboxGL.MapView>`, después de las
 * fuentes de árboles para quedar por encima (su `onPress` gana sobre el de los
 * árboles/mapa). Dibuja una línea Aᵢ→B por cada referencia, todos los puntos con
 * halo suave (ámbar/cian) y borde blanco, y la distancia de cada Aᵢ al centro.
 */
export default function MeasureLayer({
  references,
  capture,
  slotProps,
  idPrefix = 'measure',
  onRemovePoint,
  showLabels = false,
}: MeasureLayerProps) {
  const refsK = refsKey(references);
  const capKey = coordKey(capture);
  const slot = slotProps ?? {};

  const linesShape = useMemo<FeatureCollection<LineString> | null>(() => {
    if (!capture || references.length === 0) return null;
    const features: Feature<LineString>[] = references.map((ref) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: [ref.coord, capture] },
    }));
    return { type: 'FeatureCollection', features };
    // Memoizado por coordenadas redondeadas para no recrear identidad en cada frame.
  }, [refsK, capKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const pointsShape = useMemo<FeatureCollection<Point> | null>(() => {
    const features: Feature<Point>[] = references.map((ref) => ({
      type: 'Feature',
      properties: {
        role: 'reference',
        id: ref.id,
        label: capture ? formatDistance(haversineMeters(ref.coord, capture)) : '',
      },
      geometry: { type: 'Point', coordinates: ref.coord },
    }));
    if (capture) {
      features.push({
        type: 'Feature',
        properties: { role: 'capture' },
        geometry: { type: 'Point', coordinates: capture },
      });
    }
    if (features.length === 0) return null;
    return { type: 'FeatureCollection', features };
  }, [refsK, capKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!pointsShape) return null;

  const handlePointPress = (e: any) => {
    if (!onRemovePoint) return;
    const feature = e?.features?.[0];
    if (feature?.properties?.role === 'reference' && feature?.properties?.id) {
      onRemovePoint(String(feature.properties.id));
    }
  };

  return (
    <>
      {linesShape && (
        <MapboxGL.ShapeSource id={`${idPrefix}-lines`} shape={linesShape}>
          <MapboxGL.LineLayer
            id={`${idPrefix}-line-layer`}
            style={{
              lineColor: colors.measure.line,
              lineWidth: 2,
              lineDasharray: [2, 2],
            }}
            {...slot}
          />
        </MapboxGL.ShapeSource>
      )}

      <MapboxGL.ShapeSource
        id={`${idPrefix}-points`}
        shape={pointsShape}
        onPress={onRemovePoint ? handlePointPress : undefined}
      >
        <MapboxGL.CircleLayer
          id={`${idPrefix}-halo`}
          style={{
            circleRadius: 15,
            circleColor: [
              'case',
              ['==', ['get', 'role'], 'reference'],
              colors.measure.referenceHalo,
              colors.measure.captureHalo,
            ],
            circleBlur: 0.6,
          } as any}
          {...slot}
        />
        <MapboxGL.CircleLayer
          id={`${idPrefix}-core`}
          style={{
            circleRadius: 6,
            circleColor: [
              'case',
              ['==', ['get', 'role'], 'reference'],
              colors.measure.reference,
              colors.measure.capture,
            ],
            circleStrokeWidth: 2,
            circleStrokeColor: colors.primary.white,
          } as any}
          {...slot}
        />
        {showLabels ? (
          <MapboxGL.SymbolLayer
            id={`${idPrefix}-labels`}
            filter={['==', ['get', 'role'], 'reference']}
            style={{
              textField: ['get', 'label'],
              textSize: 11,
              textColor: '#FFFFFF',
              textHaloColor: '#102536',
              textHaloWidth: 1.6,
              textHaloBlur: 0.2,
              textFont: ['Open Sans Bold'],
              textAnchor: 'bottom',
              textOffset: [0, -1.2],
              textAllowOverlap: true,
              textIgnorePlacement: true,
            } as any}
            {...slot}
          />
        ) : (
          <></>
        )}
      </MapboxGL.ShapeSource>
    </>
  );
}
