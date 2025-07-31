import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text, Alert } from 'react-native';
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
import { useRoute } from '@react-navigation/native';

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

import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';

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
  const route = useRoute();

  const onTreePress = useCallback(async (e: any) => {
    const feature = e.features && e.features[0];
    if (feature && feature.properties && feature.properties.id) {
      setSelectedTreeId(feature.properties.id);
      setLoadingDetail(true);
      setDetailVisible(true);
      const detail = await fetchTreeDetailById(feature.properties.id);
      setTreeDetail(detail);
      setLoadingDetail(false);
    }
  }, []);

  const loadLocalTrees = async () => {
    const localData = await AsyncStorage.getItem('DatosArbolesMap');
    if (localData) {
      setTrees(JSON.parse(localData));
    } else {
      setError('No hay datos locales disponibles');
    }
    setLoading(false);
  };

  useEffect(() => {
    NetInfo.fetch().then(state => {
      if (state.isConnected) {
        fetchTrees()
          .then(async data => {
            const validTrees = data.filter(tree => {
              const lat = Number(tree.lat);
              const lng = Number(tree.lng);
              return !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
            });

            if (validTrees.length === 0) {
              setError('No se encontraron árboles con coordenadas válidas');
            } else {
              setTrees(validTrees);
              await AsyncStorage.setItem('DatosArbolesMap', JSON.stringify(validTrees));
            }
            setLoading(false);
          })
          .catch(err => {
            console.error('Error al obtener árboles:', err);
            setError(err.message || 'Error desconocido');
            setLoading(false);
          });
      } else {
        loadLocalTrees();
      }
    });
  }, []);

  useEffect(() => {
    // Si vienen parámetros de lat/lng, centra el mapa en esa ubicación
    if (
      route.params &&
      typeof route.params === 'object' &&
      'centerLat' in route.params &&
      'centerLng' in route.params
    ) {
      const lat = Number(route.params.centerLat);
      const lng = Number(route.params.centerLng);
      if (!isNaN(lat) && !isNaN(lng) && cameraRef.current) {
        cameraRef.current.setCamera({
          centerCoordinate: [lng, lat],
          zoomLevel: 16,
          animationMode: 'flyTo',
          animationDuration: 2000,
        });
        setUserLocation([lng, lat]);
      }
    }
  }, [route.params]);

  const handleLocationFound = (coordinates: [number, number]) => {
    setUserLocation(coordinates);
    
    if (cameraRef.current) {
      cameraRef.current.setCamera({
        centerCoordinate: coordinates,
        zoomLevel: 16,
        animationMode: 'flyTo',
        animationDuration: 2000,
      });
    }
  };

  const shapeSourceData: FeatureCollection<Point, any> = useMemo(() => ({
    type: 'FeatureCollection',
    features: Array.isArray(trees) && trees.length > 0
      ? trees.map(tree => ({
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
  }), [trees]);

  return (
    <View style={styles.container}>
      {/* Selector de tipo de capa */}
      <MapStyleSelector mapStyle={mapStyle} setMapStyle={setMapStyle} />
      {/* Cantidad de árboles registrados */}
      <QuantityTree count={trees.length} />
      {/* Botón de geolocalización */}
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
      <MapboxGL.MapView
        style={styles.map}
        styleURL={mapStyle}
        logoEnabled={false}
        attributionEnabled={false}
      >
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
              circleColor: ["case", ["==", ["get", "treeVerified"], true], colors.pointsMap.verified, colors.pointsMap.unverified],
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
      </MapboxGL.MapView>
      <TreeDetailBottomSheet
        visible={detailVisible}
        onClose={() => { setDetailVisible(false); setTreeDetail(null); }}
        data={treeDetail}
        loadingDetail={loadingDetail}
      />
    </View>
  );
}