import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MapboxGL from '@rnmapbox/maps';
import { fetchTrees, fetchTreeDetailById } from '@utils/mapService';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { FeatureCollection, Point } from 'geojson';
import { RNMAPBOX_MAPS_DOWNLOAD_TOKEN } from '@env';
import { colors } from '@styles/theme';
import Loader from '@components/Loader/Loader';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import { MapComponentStyles as styles } from './MapComponentStyles';

const TREE_MODEL = require('../../assets/models/tree.glb');
const lojaGeoJson = require('../../assets/geo/loja.geojson');

MapboxGL.setAccessToken(RNMAPBOX_MAPS_DOWNLOAD_TOKEN);

type LightingPreset = 'day' | 'night' | 'dawn' | 'dusk';

/**
 * Calcula el centro del bounding box del GeoJSON
 */
function getCenterFromGeoJson(geojson: any): [number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const feature of geojson.features) {
    const { coordinates, type } = feature.geometry;
    const rings = type === 'MultiPolygon' ? coordinates.flat() : coordinates;
    for (const ring of rings) {
      for (const [lng, lat] of ring) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }

  return [(minLng + maxLng) / 2, (minLat + maxLat) / 2];
}

const INITIAL_COORDINATE: [number, number] = getCenterFromGeoJson(lojaGeoJson);

type TreeLocation = {
  id: string;
  code: string;
  treeVerified: boolean;
  lat: number;
  lng: number;
};

interface MapComponentProps {
  mapStyle?: string;
  lightingPreset?: LightingPreset;
  initialCenter?: [number, number];
  initialZoom?: number;
  onTreePress?: (treeId: string) => void;
  onTreeCountChange?: (count: number) => void;
  userLocation?: [number, number] | null;
  containerStyle?: any;
  showTreeDetails?: boolean;
  loadTrees?: boolean;
  data?: TreeLocation[];
  flyToLocation?: boolean;
  loadingEnabled?: boolean;
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  pitchEnabled?: boolean;
  rotateEnabled?: boolean;
}

// ---- estilos memoizados para layers (evita objetos nuevos cada render)
const useTreePointStyle = () =>
  useMemo(
    () => ({
      circleColor: [
        'case',
        ['==', ['get', 'treeVerified'], true],
        colors.pointsMap.verified,
        colors.pointsMap.unverified,
      ] as any,
      circleRadius: 4,
      circleStrokeWidth: 0.8,
      circleStrokeColor: colors.pointsMap.circleStroke,
    }),
    []
  );

const useUserLocationStyle = () =>
  useMemo(
    () => ({
      circleColor: '#007AFF',
      circleRadius: 8,
      circleStrokeWidth: 3,
      circleStrokeColor: '#FFFFFF',
    }),
    []
  );

export default function MapComponent({
  mapStyle = MapboxGL.StyleURL.SatelliteStreet,
  lightingPreset = 'day',
  initialCenter,
  initialZoom = 12,
  onTreePress,
  onTreeCountChange,
  userLocation,
  containerStyle,
  showTreeDetails = true,
  loadTrees = true,
  flyToLocation = false,
  data,
  loadingEnabled = true,
  scrollEnabled = true,
  zoomEnabled = true,
  pitchEnabled,
  rotateEnabled = true,
}: MapComponentProps) {
  const [trees, setTrees] = useState<TreeLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTreeId, setSelectedTreeId] = useState<string | null>(null);
  const [treeDetail, setTreeDetail] = useState<TreeDetailData | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);
  const [layoutReady, setLayoutReady] = useState(false);

  const cameraRef = useRef<MapboxGL.Camera>(null);
  const mapReadyOnceRef = useRef(false);

  // ---- Validación de datos
  const validateTrees = (data: any[]): TreeLocation[] => {
    const valid: TreeLocation[] = [];
    data.forEach((t) => {
      const lat = Number(t.lat);
      const lng = Number(t.lng);
      if (
        isFinite(lat) &&
        isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        valid.push({
          id: String(t.id),
          code: t.code ?? '',
          treeVerified: !!t.treeVerified,
          lat,
          lng,
        });
      }
    });
    return valid;
  };

  // ---- Press sobre árbol
  const handleTreePress = useCallback(
    async (e: any) => {
      const feature = e.features && e.features[0];
      if (feature?.properties?.id) {
        const treeId = feature.properties.id;

        if (onTreePress) {
          onTreePress(treeId);
          return;
        }

        if (showTreeDetails) {
          try {
            setSelectedTreeId(treeId);
            setLoadingDetail(true);
            setDetailVisible(true);
            const detail = await fetchTreeDetailById(treeId);
            setTreeDetail(detail);
          } catch (err) {
            console.error('Error al cargar detalles del árbol:', err);
          } finally {
            setLoadingDetail(false);
          }
        }
      }
    },
    [onTreePress, showTreeDetails]
  );

  useEffect(() => {
    if (!loadTrees) {
      setLoading(false);
      return;
    }

    if (data) {
      const validTrees = validateTrees(data);
      setTrees(validTrees);
      onTreeCountChange?.(validTrees.length);
      setLoading(false);
      return;
    }

    const loadData = async () => {
      try {
        setLoading(true);
        const fetchedTrees = await fetchTrees();
        const validTrees = validateTrees(fetchedTrees);

        setTrees(validTrees);
        onTreeCountChange?.(validTrees.length);
        setError(null);
      } catch (err: any) {
        console.error('Error en carga de árboles:', err);
        setError(err.message || 'Error desconocido');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [onTreeCountChange, loadTrees, data]);

  // ---- GeoJSON memoizado
  const shapeSourceData: FeatureCollection<Point, any> = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: loadTrees
        ? trees.map((tree) => ({
          type: 'Feature',
          properties: {
            id: tree.id,
            code: tree.code,
            treeVerified: tree.treeVerified,
          },
          geometry: {
            type: 'Point',
            coordinates: [tree.lng, tree.lat],
          },
        }))
        : [],
    }),
    [trees, loadTrees]
  );

  const userLocationFeature = useMemo(
    () =>
      userLocation
        ? {
          type: 'Feature' as const,
          properties: {},
          geometry: {
            type: 'Point' as const,
            coordinates: userLocation,
          },
        }
        : null,
    [userLocation]
  );
  const treePointStyle = useTreePointStyle();
  const userPointStyle = useUserLocationStyle();

  const boundaryLineStyle = useMemo(
    () => ({
      lineColor: colors.primary.green,
      lineWidth: 2,
      lineOpacity: 0.9,
    }),
    []
  );

  const boundaryFillStyle = useMemo(
    () => ({
      fillColor: colors.primary.white,
      fillOpacity: 0.12,
    }),
    []
  );

  const boundaryLabelStyle = useMemo(
    () => ({
      textField: ['get', 'NOMBRE'] as any,
      textSize: 10,
      textColor: colors.primary.dark,
      textHaloColor: colors.primary.green,
      textHaloWidth: 8,
      textHaloBlur: 0,
      textAllowOverlap: false,
      textIgnorePlacement: false,
      textFont: ['Open Sans Bold'],
      textTransform: 'uppercase' as const,
      textLetterSpacing: 0.1,
      textAnchor: 'center' as const,
      textOffset: [0, -1.5] as any,
      symbolSortKey: 1,
    }),
    []
  );

  const is3DStyle = useMemo(() => {
    if (!mapStyle) return false;
    return (
      mapStyle === 'mapbox://styles/j4ime06/cmhyammdp00gi01schuoo5t3f' ||
      mapStyle.includes('mapbox://styles/j4ime06/')
    );
  }, [mapStyle]);
  useEffect(() => {
    if (flyToLocation && userLocation && isMapReady && cameraRef.current) {
      cameraRef.current.setCamera({
        centerCoordinate: userLocation,
        zoomLevel: is3DStyle ? 18 : 18,
        pitch: is3DStyle ? 60 : 0,
        animationDuration: 1000,
      });
    }
  }, [userLocation, flyToLocation, isMapReady, is3DStyle]);

  const handleMapIdle = useCallback(() => {
    setIsMapReady(true);
  }, []);

  return (
    <View style={[styles.container, containerStyle]} onLayout={() => setLayoutReady(true)}>
      {loadingEnabled && (error || loading) && (
        <View
          style={error ? styles.errorContainer : styles.loaderOverlay}
          pointerEvents="none"
        >
          {error ? (
            <Text style={styles.errorText}>Error: {error}</Text>
          ) : (
            <>
              <Loader />
              <Text style={styles.loadingText}>Cargando Ubicaciones...</Text>
            </>
          )}
        </View>
      )}

      <View
        style={styles.mapContainer}
        collapsable={false}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0 && !layoutReady) {
            setLayoutReady(true);
          }
        }}
      >
        {layoutReady && (
          <MapboxGL.MapView
            style={styles.map}
            styleURL={mapStyle}
            scrollEnabled={scrollEnabled}
            zoomEnabled={zoomEnabled}
            rotateEnabled={rotateEnabled}
            pitchEnabled={pitchEnabled ?? is3DStyle}
            logoEnabled={false}
            attributionEnabled={false}
            onMapIdle={handleMapIdle}
            onDidFinishRenderingMapFully={() => {
              if (!mapReadyOnceRef.current) {
                setIsMapReady(true);
                mapReadyOnceRef.current = true;
              }
            }}
          >
            {is3DStyle && (
              <MapboxGL.StyleImport
                id="basemap"
                existing
                config={{
                  lightPreset: lightingPreset,
                  showPointOfInterestLabels: true as any,
                }}
              />
            )}

            <MapboxGL.Camera
              ref={cameraRef}
              zoomLevel={is3DStyle ? 16 : initialZoom}
              centerCoordinate={initialCenter || INITIAL_COORDINATE}
              pitch={is3DStyle ? 60 : 0}
              animationMode="flyTo"
              animationDuration={2000}
            />

            <MapboxGL.ShapeSource
              id="loja-boundary"
              shape={lojaGeoJson}
            >
              <MapboxGL.FillLayer
                id="lojaFill"
                style={boundaryFillStyle}
              />
              <MapboxGL.LineLayer
                id="lojaLine"
                style={boundaryLineStyle}
              />
              <MapboxGL.SymbolLayer
                id="lojaLabels"
                style={boundaryLabelStyle}
              />
            </MapboxGL.ShapeSource>

            {loadTrees && is3DStyle && (
              <MapboxGL.ShapeSource
                id="trees-3d"
                key="trees-3d"
                shape={shapeSourceData}
                onPress={handleTreePress}
                {...({ models: { tree: TREE_MODEL } } as any)}
              >
                <MapboxGL.ModelLayer
                  id="treeModels"
                  style={{
                    modelId: 'tree',
                    modelScale: [1.5, 1.5, 1.5],
                    modelTranslation: [0, 0, 0],
                  }}
                />
              </MapboxGL.ShapeSource>
            )}

            {loadTrees && (
              <MapboxGL.ShapeSource
                id="trees-2d"
                key="trees-2d"
                shape={shapeSourceData}
                onPress={handleTreePress}
              >
                <MapboxGL.CircleLayer
                  id="treePoints"
                  key="treePoints"
                  style={treePointStyle}
                />
              </MapboxGL.ShapeSource>
            )}

            {userLocationFeature && (
              <MapboxGL.ShapeSource
                id="userLocation"
                key="userLocation"
                shape={userLocationFeature}
              >
                <MapboxGL.CircleLayer
                  id="userLocationPoint"
                  key="userLocationPoint"
                  style={userPointStyle}
                />
              </MapboxGL.ShapeSource>
            )}
          </MapboxGL.MapView>
        )}
      </View>

      {showTreeDetails && !onTreePress && (
        <TreeDetailBottomSheet
          visible={detailVisible}
          onClose={() => {
            setDetailVisible(false);
            setTreeDetail(null);
          }}
          data={treeDetail}
          loadingDetail={loadingDetail}
        />
      )}
    </View>
  );
}

export { TreeLocation };
export type { MapComponentProps };