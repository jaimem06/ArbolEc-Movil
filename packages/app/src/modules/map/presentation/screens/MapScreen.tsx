import React, { useEffect, useState, useMemo } from 'react';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import MapboxGL from '@rnmapbox/maps';
import { fetchTrees } from '@modules/map/data/mapService';
import type { FeatureCollection, Point } from 'geojson';

MapboxGL.setAccessToken('sk.eyJ1IjoiajRpbWUwNiIsImEiOiJjbWJscjh1c3MwaHU4MmpxOWY4ZGFlOW1wIn0.-BMv9M8pQESjf-Ji2rLNLQ');

const INITIAL_COORDINATE: [number, number] = [-79.19965025504222, -3.9937270031046435]; // Loja, Ecuador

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

  if (error) {
    return (
      <View style={styles.loader}>
        <Text style={styles.errorText}>Error: {error}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapboxGL.MapView
        style={styles.map}
        styleURL={MapboxGL.StyleURL.SatelliteStreet} // Vista satelital
      >
        <MapboxGL.Camera
          zoomLevel={13} // Zoom del mapa
          centerCoordinate={INITIAL_COORDINATE}
          animationMode="flyTo"
        />

        <MapboxGL.ShapeSource id="trees" shape={shapeSourceData}>
          <MapboxGL.CircleLayer
            id="treePoints"
            style={{
              circleColor: ["case", ["==", ["get", "treeVerified"], true], "#28a745", "#dc3545"],
              circleRadius: 4,
              circleStrokeWidth: 1,
              circleStrokeColor: "white",
            }}
          />
        </MapboxGL.ShapeSource>
      </MapboxGL.MapView>

      <View style={styles.statsContainer}>
        <Text style={styles.statsText}>
          {trees.length} árboles encontrados
        </Text>
      </View>
    </View>
  );
}

import { MapScreenStyles as styles } from '@modules/map/presentation/styles/MapScreenStyles';
