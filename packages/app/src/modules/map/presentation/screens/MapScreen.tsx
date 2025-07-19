import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { View, ActivityIndicator, Text } from 'react-native';
import MapboxGL from '@rnmapbox/maps';
import { fetchTrees, fetchTreeDetailById } from '@modules/map/data/mapService';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import MapStyleSelector from '@components/MapStyleSelector/MapStyleSelector';
import type { FeatureCollection, Point } from 'geojson';
import { MAPBOX_TOKEN, INITIAL_LNG, INITIAL_LAT } from '@env';
import { MapScreenStyles as styles } from '@modules/map/presentation/styles/MapScreenStyles';
import { colors } from '@styles/theme';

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
  const [mapStyle, setMapStyle] = useState(MapboxGL.StyleURL.Dark);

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
      {/* Selector de tipo de capa */}
      <MapStyleSelector mapStyle={mapStyle} setMapStyle={setMapStyle} />
      {/* Estadísticas en la parte superior derecha */}
      <View style={styles.statsContainer}>
        <Text style={styles.statsText}>
          {trees.length} Arboles Registrados
        </Text>
      </View>
      {/* Loader encima del mapa, pero el mapa siempre está montado */}
      {loading && (
        <View style={styles.loaderOverlay}>
          <ActivityIndicator size="large" color={colors.primary.green} />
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
        styleURL={mapStyle}
        logoEnabled={false}
        attributionEnabled={false}
      >
        <MapboxGL.Camera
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
              circleColor: ["case", ["==", ["get", "treeVerified"], true], "#3F7BFF", "#A0E67E"],
              circleRadius: 4, 
              circleStrokeWidth: 0.8,
              circleStrokeColor: "#1c4922ff",
            }}
          />
        </MapboxGL.ShapeSource>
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