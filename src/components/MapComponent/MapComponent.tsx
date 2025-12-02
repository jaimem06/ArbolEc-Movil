import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import MapboxGL from '@rnmapbox/maps';
import { fetchTrees, fetchTreeDetailById } from '@utils/mapService';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { FeatureCollection, Point } from 'geojson';
import { RNMAPBOX_MAPS_DOWNLOAD_TOKEN, INITIAL_LNG, INITIAL_LAT } from '@env';
import { colors } from '@styles/theme';
import Loader from '@components/Loader/Loader';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import { MapComponentStyles as styles } from './MapComponentStyles';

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
  flyToLocation?: boolean;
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

    NetInfo.fetch()
      .then((state) => {
        if (state.isConnected) {
          fetchTrees()
            .then(async (data) => {
              const validTrees = validateTrees(data);
              if (validTrees.length === 0) {
                if (trees.length === 0) {
                  setError('No se encontraron árboles con coordenadas válidas');
                }
              } else {
                setError(null);
                setTrees(validTrees);
                onTreeCountChange?.(validTrees.length);
                await AsyncStorage.setItem(
                  'DatosArbolesMap',
                  JSON.stringify(validTrees)
                );
              }
            })
            .catch((err) => {
              setError(err.message || 'Error desconocido al obtener árboles');
            })
            .finally(() => setLoading(false));
        } else {
          loadLocalTrees();
        }
      })
      .catch(() => {
        loadLocalTrees();
      });
  }, [onTreeCountChange, loadTrees]);

  const loadLocalTrees = async () => {
    try {
      const localData = await AsyncStorage.getItem('DatosArbolesMap');
      if (localData) {
        const parsed = JSON.parse(localData);
        const validTrees = validateTrees(parsed);
        setTrees(validTrees);
        onTreeCountChange?.(validTrees.length);
      } else {
        setError('No hay datos locales disponibles');
      }
    } catch (err) {
      setError('Error al cargar datos locales.');
    } finally {
      setLoading(false);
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

  const is3DStyle = useMemo(() => mapStyle?.includes('mapbox://styles/j4ime06/'), [mapStyle]);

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

  return (
    <View style={[styles.container, containerStyle]} onLayout={() => setLayoutReady(true)}>
      {(error || loading) && (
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

            {loadTrees && (
              <MapboxGL.ShapeSource
                id="trees"
                key="trees"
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