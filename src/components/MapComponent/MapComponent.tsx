import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text, InteractionManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import MapboxGL from '@rnmapbox/maps';
import { fetchTrees, fetchTreeDetailById } from '@utils/mapService';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { FeatureCollection, Point } from 'geojson';
import { MAPBOX_TOKEN, INITIAL_LNG, INITIAL_LAT } from '@env';
import { colors } from '@styles/theme';
import Loader from '@components/Loader/Loader';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import { MapComponentStyles as styles  } from './MapComponentStyles';

MapboxGL.setAccessToken(MAPBOX_TOKEN);
const INITIAL_COORDINATE: [number, number] = [
  Number(INITIAL_LNG),
  Number(INITIAL_LAT)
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
  initialCenter?: [number, number];
  initialZoom?: number;
  onTreePress?: (treeId: string) => void;
  onTreeCountChange?: (count: number) => void;
  userLocation?: [number, number] | null;
  containerStyle?: any;
  showTreeDetails?: boolean;
  loadTrees?: boolean; // + Nueva prop para controlar si cargar árboles
}

export default function MapComponent({
  mapStyle = MapboxGL.StyleURL.Satellite,
  initialCenter,
  initialZoom = 13,
  onTreePress,
  onTreeCountChange,
  userLocation,
  containerStyle,
  showTreeDetails = true,
  loadTrees = true, // + Por defecto carga árboles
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

  // Validar coordenadas de árboles
  const validateTrees = (data: any[]): TreeLocation[] => {
    const valid: TreeLocation[] = [];
    data.forEach(t => {
      const lat = Number(t.lat);
      const lng = Number(t.lng);
      if (isFinite(lat) && isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        valid.push({ id: String(t.id), code: t.code ?? '', treeVerified: !!t.treeVerified, lat, lng });
      }
    });
    return valid;
  };

  const handleTreePress = useCallback(async (e: any) => {
    const feature = e.features && e.features[0];
    if (feature?.properties?.id) {
      const treeId = feature.properties.id;
      
      // Callback personalizado si se proporciona (PRIORIDAD)
      if (onTreePress) {
        onTreePress(treeId);
        return;
      }

      // Comportamiento por defecto: mostrar detalles solo si showTreeDetails es true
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
  }, [onTreePress, showTreeDetails]);

  // Cargar árboles solo si loadTrees es true
  useEffect(() => {
    if (!loadTrees) {
      setLoading(false);
      return;
    }

    NetInfo.fetch().then(state => {
      if (state.isConnected) {
        fetchTrees()
          .then(async data => {
            const validTrees = validateTrees(data);
            if (validTrees.length === 0) {
              setError('No se encontraron árboles con coordenadas válidas');
            } else {
              setTrees(validTrees);
              onTreeCountChange?.(validTrees.length); // + Reportar cantidad
              await AsyncStorage.setItem('DatosArbolesMap', JSON.stringify(validTrees));
            }
          })
          .catch(err => {
            setError(err.message || 'Error desconocido al obtener árboles');
          })
          .finally(() => setLoading(false));
      } else {
        loadLocalTrees();
      }
    }).catch(() => {
      loadLocalTrees();
    });
  }, [onTreeCountChange, loadTrees]); // + Agregar loadTrees a dependencias

  const loadLocalTrees = async () => {
    try {
      const localData = await AsyncStorage.getItem('DatosArbolesMap');
      if (localData) {
        const parsed = JSON.parse(localData);
        const validTrees = validateTrees(parsed);
        setTrees(validTrees);
        onTreeCountChange?.(validTrees.length); // + Reportar cantidad
      } else {
        setError('No hay datos locales disponibles');
      }
    } catch (err) {
      setError('Error al cargar datos locales.');
    } finally {
      setLoading(false);
    }
  };

  // GeoJSON para árboles - solo si loadTrees es true
  const shapeSourceData: FeatureCollection<Point, any> = useMemo(() => ({
    type: 'FeatureCollection',
    features: loadTrees ? trees.map(tree => ({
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
    })) : [],
  }), [trees, loadTrees]);

  // Centrar mapa en coordenadas iniciales
  useEffect(() => {
    if (!isMapReady || !initialCenter || !cameraRef.current) return;

    requestAnimationFrame(() => {
      cameraRef.current?.setCamera({
        centerCoordinate: initialCenter,
        zoomLevel: 16,
        animationMode: 'flyTo',
        animationDuration: 2000,
      });
    });
  }, [initialCenter, isMapReady]);

  return (
    <View style={[styles.container, containerStyle]}>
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
            logoEnabled={false}
            attributionEnabled={false}
            onWillStartRenderingMap={() => {
              mapReadyOnceRef.current = false;
              setIsMapReady(false);
            }}
            onDidFinishLoadingMap={() => {
              InteractionManager.runAfterInteractions(() => {
                requestAnimationFrame(() => {
                  if (!mapReadyOnceRef.current) {
                    mapReadyOnceRef.current = true;
                    setIsMapReady(true);
                  }
                });
              });
            }}
          >
            {isMapReady && (
              <>
                <MapboxGL.Camera
                  ref={cameraRef}
                  zoomLevel={initialZoom}
                  centerCoordinate={initialCenter || INITIAL_COORDINATE}
                  animationMode="flyTo"
                />

                {/* Solo mostrar árboles si loadTrees es true */}
                {loadTrees && (
                  <MapboxGL.ShapeSource
                    id="trees"
                    shape={shapeSourceData}
                    onPress={handleTreePress}
                  >
                    <MapboxGL.CircleLayer
                      id="treePoints"
                      style={{
                        circleColor: ["case",
                          ["==", ["get", "treeVerified"], true],
                          colors.pointsMap.verified,
                          colors.pointsMap.unverified
                        ],
                        circleRadius: 4,
                        circleStrokeWidth: 0.8,
                        circleStrokeColor: colors.pointsMap.circleStroke,
                      }}
                    />
                  </MapboxGL.ShapeSource>
                )}

                {userLocation && (
                  <MapboxGL.ShapeSource
                    id="userLocation"
                    shape={{
                      type: 'Feature',
                      properties: {},
                      geometry: {
                        type: 'Point',
                        coordinates: userLocation,
                      },
                    }}
                  >
                    <MapboxGL.CircleLayer
                      id="userLocationPoint"
                      style={{
                        circleColor: '#007AFF',
                        circleRadius: 8,
                        circleStrokeWidth: 3,
                        circleStrokeColor: '#FFFFFF',
                      }}
                    />
                  </MapboxGL.ShapeSource>
                )}
              </>
            )}
          </MapboxGL.MapView>
        )}
      </View>

      {/* Solo mostrar TreeDetailBottomSheet si showTreeDetails es true Y no hay onTreePress personalizado */}
      {showTreeDetails && !onTreePress && (
        <TreeDetailBottomSheet
          visible={detailVisible}
          onClose={() => { setDetailVisible(false); setTreeDetail(null); }}
          data={treeDetail}
          loadingDetail={loadingDetail}
        />
      )}
    </View>
  );
}

export { TreeLocation };
export type { MapComponentProps };
