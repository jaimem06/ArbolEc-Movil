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
  const [treeDetail, setTreeDetail] = useState<TreeDetailData | null>(null); // Tipado correcto aquí
  const [detailVisible, setDetailVisible] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Maneja el evento de pulsar un punto en el mapa
  const onTreePress = useCallback(async (e: any) => {
    const feature = e.features && e.features[0];
    if (feature && feature.properties && feature.properties.id) {
      setSelectedTreeId(feature.properties.id);
      setLoadingDetail(true);
      setDetailVisible(true);
      const detail = await fetchTreeDetailById(feature.properties.id);
      setTreeDetail(detail); // detail ya viene con la estructura esperada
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

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#0066cc" />
        <Text style={styles.loadingText}>Cargando ubicaciones...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {error && (
        <View style={{ padding: 10, backgroundColor: '#ffeaea', borderRadius: 8, margin: 10 }}>
          <Text style={styles.errorText}>Error: {error}</Text>
        </View>
      )}
      <View style={{ flex: 1, minHeight: 200 }}>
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
                  circleColor: ["case", ["==", ["get", "treeVerified"], true], "#17B335", "#2A39B4"],
                  circleRadius: 4,
                  circleStrokeWidth: 1,
                  circleStrokeColor: "white",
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
      <View style={styles.statsContainer}>
        <Text style={styles.statsText}>
          {trees.length} árboles encontrados
        </Text>
      </View>
    </View>
  );
}