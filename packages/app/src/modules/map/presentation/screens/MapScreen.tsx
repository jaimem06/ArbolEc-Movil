import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { View, ActivityIndicator, Text } from 'react-native';
import MapboxGL from '@rnmapbox/maps';
import { fetchTrees, fetchTreeDetailById } from '@modules/map/data/mapService';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { FeatureCollection, Point } from 'geojson';
import { MAPBOX_TOKEN, INITIAL_LNG, INITIAL_LAT } from '@env';
import { MapScreenStyles as styles } from '@modules/map/presentation/styles/MapScreenStyles';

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

  useEffect(() => {
    fetchTrees()
      .then(data => {
        const validTrees = data.filter(tree => {
          const lat = Number(tree.lat);
          const lng = Number(tree.lng);
          return !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
        });

        if (validTrees.length === 0) {
          setError('No se encontraron árboles con coordenadas válidas');
        } else {
          setTrees(validTrees);
        }
        setLoading(false);
      })
      .catch(err => {
        console.error('Error al obtener árboles:', err);
        setError(err.message || 'Error desconocido');
        setLoading(false);
      });
  }, []);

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
    }))
  }), [trees]);

  return (
    <View style={styles.container}>
      {/* Estadísticas en la parte superior derecha */}
      <View style={{
        position: 'absolute',
        top: 16,
        right: 16,
        zIndex: 10,
        backgroundColor: 'rgba(30,59,79,0.85)',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 6,
      }}>
        <Text style={styles.statsText}>
          {trees.length} Arboles Registrados
        </Text>
      </View>
      {/* Loader encima del mapa, pero el mapa siempre está montado */}
      {loading && (
        <View style={{
          ...styles.loader,
          position: 'absolute',
          left: 0, top: 0, right: 0, bottom: 0,
          zIndex: 20,
          backgroundColor: 'rgba(30,59,79,0.7)'
        }}>
          <ActivityIndicator size="large" color="#A0E67E" />
          <Text style={styles.loadingText}>Cargando Ubicaciones...</Text>
        </View>
      )}
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>Error: {error}</Text>
        </View>
      )}
      <MapboxGL.MapView
        style={styles.map}
        styleURL={MapboxGL.StyleURL.SatelliteStreet}
      >
        <MapboxGL.Camera
          zoomLevel={13}
          centerCoordinate={INITIAL_COORDINATE}
          animationMode="flyTo"
        />
        {trees.length > 0 && (
          <MapboxGL.ShapeSource
            id="trees"
            shape={shapeSourceData}
            onPress={onTreePress}
          >
            <MapboxGL.CircleLayer
              id="treePoints"
              style={{
                circleColor: ["case", ["==", ["get", "treeVerified"], true], "#3F7BFF", "#A0E67E"],
                circleRadius: 4, 
                circleStrokeWidth: 0.8,
                circleStrokeColor: "#1c4922ff",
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