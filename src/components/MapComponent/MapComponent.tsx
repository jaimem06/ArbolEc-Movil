import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import MapboxGL from '@rnmapbox/maps';
import { fetchTrees, fetchTreeDetailById, fetchLocalTreeLocations } from '@utils/mapService';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { FeatureCollection, Point } from 'geojson';
import { RNMAPBOX_MAPS_DOWNLOAD_TOKEN, INITIAL_LNG, INITIAL_LAT } from '@env';
import { colors } from '@styles/theme';
import Loader from '@components/Loader/Loader';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import { MapComponentStyles as styles } from './MapComponentStyles';

const TREE_MODEL = require('../../assets/models/tree.glb');

MapboxGL.setAccessToken(RNMAPBOX_MAPS_DOWNLOAD_TOKEN);

type LightingPreset = 'day' | 'night' | 'dawn' | 'dusk';

const INITIAL_COORDINATE: [number, number] = [
  Number(INITIAL_LNG),
  Number(INITIAL_LAT),
];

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
  initialZoom = 16,
  onTreePress,
  onTreeCountChange,
  userLocation,
  containerStyle,
  showTreeDetails = true,
  loadTrees = true,
  flyToLocation = false,
  data,
  loadingEnabled = true,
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

  // ---- Carga de árboles (solo si loadTrees)
  useEffect(() => {
    if (!loadTrees) {
      setLoading(false);
      return;
    }

    if (data) {
      // Si se pasan datos por props, usarlos directamente
      const validTrees = validateTrees(data);
      setTrees(validTrees);
      onTreeCountChange?.(validTrees.length);
      setLoading(false);
      return;
    }

    const loadData = async () => {
      try {
        setLoading(true);
        // fetchTrees ahora maneja la lógica de Online/Offline/Cache internamente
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

  const loadFromAsyncStorage = async () => {
    try {
      const localData = await AsyncStorage.getItem('DatosArbolesMap');
      if (localData) {
        const parsed = JSON.parse(localData);
        const validTrees = validateTrees(parsed);
        setTrees(validTrees);
        onTreeCountChange?.(validTrees.length);
      } else {
        if (trees.length === 0) setError('No hay datos disponibles');
      }
    } catch (err) {
      setError('Error al cargar datos cacheados.');
    }
  };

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

  // ---- Feature de userLocation (opcional: memo para estabilidad)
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

  // ---- Estilos memo
  const treePointStyle = useTreePointStyle();
  const userPointStyle = useUserLocationStyle();

  const is3DStyle = useMemo(() => {
    if (!mapStyle) return false;
    // Check for specific 3D style URL or prefix
    return (
      mapStyle === 'mapbox://styles/j4ime06/cmhyammdp00gi01schuoo5t3f' ||
      mapStyle.includes('mapbox://styles/j4ime06/')
    );
  }, [mapStyle]);

  // ---- Efecto para volar a la ubicación del usuario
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

  // ---- Debug logs
  useEffect(() => {
    console.log('MapComponent State Update:', {
      treesCount: trees.length,
      is3DStyle,
      loadTrees,
      mapStyle,
      hasModel: !!TREE_MODEL
    });
  }, [trees.length, is3DStyle, loadTrees, mapStyle]);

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
            zoomEnabled
            rotateEnabled
            pitchEnabled={is3DStyle} // Habilita pitch solo si es estilo 3D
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

            {loadTrees && is3DStyle ? (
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
            ) : loadTrees ? (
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
            ) : null}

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