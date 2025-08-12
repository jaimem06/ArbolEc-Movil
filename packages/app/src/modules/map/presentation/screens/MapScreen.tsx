import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text, InteractionManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import MapboxGL from '@rnmapbox/maps';
import { fetchTrees, fetchTreeDetailById } from '@utils/mapService';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import MapStyleSelector from '@components/MapStyleSelector/MapStyleSelector';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import QuantityTree from '@components/QuantityTree/QuantityTree';
import type { FeatureCollection, Point } from 'geojson';
import { MAPBOX_TOKEN, INITIAL_LNG, INITIAL_LAT } from '@env';
import { MapScreenStyles as styles } from '@modules/map/presentation/styles/MapScreenStyles';
import { colors } from '@styles/theme';
import Loader from '@components/Loader/Loader';
import { useRoute, RouteProp } from '@react-navigation/native';
import { MainTabParamList } from '@navigation/AppNavigator';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';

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

export default function MapScreen() {
  const [trees, setTrees] = useState<TreeLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedTreeId, setSelectedTreeId] = useState<string | null>(null);
  const [treeDetail, setTreeDetail] = useState<TreeDetailData | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [mapStyle, setMapStyle] = useState(MapboxGL.StyleURL.Satellite);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const cameraRef = useRef<MapboxGL.Camera>(null);
  const route = useRoute<RouteProp<MainTabParamList, 'Map'>>();
  const [isMapReady, setIsMapReady] = useState(false);
  const mapReadyOnceRef = useRef(false);
  const [layoutReady, setLayoutReady] = useState(false);

  // Valida que las coordenadas de los árboles sean números finitos y estén en el rango correcto.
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

  const onTreePress = useCallback(async (e: any) => {
    const feature = e.features && e.features[0];
    if (feature?.properties?.id) {
      try {
        setSelectedTreeId(feature.properties.id);
        setLoadingDetail(true);
        setDetailVisible(true);
        const detail = await fetchTreeDetailById(feature.properties.id);
        setTreeDetail(detail);
      } catch (err) {
        // Podrías manejar el error de la UI aquí, por ejemplo, mostrando una alerta.
      } finally {
        setLoadingDetail(false);
      }
    }
  }, []);

  const loadLocalTrees = async () => {
    try {
      const localData = await AsyncStorage.getItem('DatosArbolesMap');
      if (localData) {
        const parsed = JSON.parse(localData);
        const validTrees = validateTrees(parsed);
        setTrees(validTrees);
      } else {
        setError('No hay datos locales disponibles');
      }
    } catch (err) {
      setError('Error al cargar datos locales.');
    } finally {
      setLoading(false);
    }
  };

  // Efecto para cargar los árboles desde la API si hay conexión, o desde el almacenamiento local si no la hay.
  useEffect(() => {
    NetInfo.fetch().then(state => {
      if (state.isConnected) {
        fetchTrees()
          .then(async data => {
            const validTrees = validateTrees(data);
            if (validTrees.length === 0) {
              setError('No se encontraron árboles con coordenadas válidas');
            } else {
              setTrees(validTrees);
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
  }, []);

  // Memoiza la transformación de los datos de árboles al formato GeoJSON.
  const shapeSourceData: FeatureCollection<Point, any> = useMemo(() => ({
    type: 'FeatureCollection',
    features: trees.map(tree => ({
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
    })),
  }), [trees]);

  const handleLocationFound = (coordinates: [number, number]) => {
    setUserLocation(coordinates);
    if (cameraRef.current && isMapReady) {
      cameraRef.current.setCamera({
        centerCoordinate: coordinates,
        zoomLevel: 16,
        animationMode: 'flyTo',
        animationDuration: 2000,
      });
    }
  };

  // Efecto para centrar el mapa en una coordenada específica recibida por parámetros de navegación.
  useEffect(() => {
    if (!isMapReady || !route?.params) return;

    const { centerLat, centerLng } = route.params;
    const lat = Number(centerLat);
    const lng = Number(centerLng);

    if (!isNaN(lat) && !isNaN(lng) && cameraRef.current) {
      requestAnimationFrame(() => {
        cameraRef.current?.setCamera({
          centerCoordinate: [lng, lat],
          zoomLevel: 16,
          animationMode: 'flyTo',
          animationDuration: 2000,
        });
        setUserLocation([lng, lat]);
      });
    }
  }, [route?.params, isMapReady]);

  return (
    <View style={styles.container}>
      <MapStyleSelector mapStyle={mapStyle} setMapStyle={setMapStyle} />
      <QuantityTree count={trees.length} />
      <GeolocationButton onLocationFound={handleLocationFound} />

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

      {/* Contenedor para asegurar que el mapa tenga dimensiones antes de renderizarse */}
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
                  zoomLevel={13}
                  centerCoordinate={INITIAL_COORDINATE}
                  animationMode="flyTo"
                />

                <MapboxGL.ShapeSource
                  id="trees"
                  shape={shapeSourceData}
                  onPress={onTreePress}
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

      <TreeDetailBottomSheet
        visible={detailVisible}
        onClose={() => { setDetailVisible(false); setTreeDetail(null); }}
        data={treeDetail}
        loadingDetail={loadingDetail}
      />
    </View>
  );
}