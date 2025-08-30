import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text } from 'react-native';
import MapboxGL from '@rnmapbox/maps';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { FeatureCollection, Point } from 'geojson';
import { MAPBOX_TOKEN, INITIAL_LNG, INITIAL_LAT } from '@env';
import { colors } from '@styles/theme';
import Loader from '@components/Loader/Loader';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import { MapComponentStyles as styles } from './MapComponentStyles';

// Import offline-first hooks and services
import { useTrees } from '../../hooks/useOfflineData';
import { useOfflineStatus } from '../../hooks/useSyncStatus';
import type { Tree, TreeLocation } from '../../db/types';

MapboxGL.setAccessToken(MAPBOX_TOKEN);

const INITIAL_COORDINATE: [number, number] = [
  Number(INITIAL_LNG),
  Number(INITIAL_LAT),
];

interface MapComponentProps {
  mapStyle?: string;
  initialCenter?: [number, number];
  initialZoom?: number;
  onTreePress?: (treeId: string) => void;
  onTreeCountChange?: (count: number) => void;
  userLocation?: [number, number] | null;
  containerStyle?: any;
  showTreeDetails?: boolean;
  loadTrees?: boolean;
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
      ],
      circleRadius: [
        'interpolate',
        ['linear'],
        ['zoom'],
        10, 4,
        16, 8,
      ],
      circleStrokeColor: colors.pointsMap.circleStroke,
      circleStrokeWidth: 1,
    }),
    []
  );

const useTreeSymbolStyle = () =>
  useMemo(
    () => ({
      textField: ['get', 'code'],
      textFont: ['Open Sans Semibold', 'Arial Unicode MS Bold'],
      textSize: [
        'interpolate',
        ['linear'],
        ['zoom'],
        10, 8,
        16, 12,
      ],
      textColor: '#FFFFFF',
      textHaloColor: '#000000',
      textHaloWidth: 1,
      textOffset: [0, -2],
      textAnchor: 'top',
    }),
    []
  );

export default function MapComponent({
  mapStyle = MapboxGL.StyleURL.Satellite,
  initialCenter,
  initialZoom = 13,
  onTreePress,
  onTreeCountChange,
  userLocation,
  containerStyle,
  showTreeDetails = true,
  loadTrees = true,
}: MapComponentProps) {
  // Use offline-first hooks
  const { trees, isLoading: isLoadingTrees, error: treesError } = useTrees();
  const { isOnline, pendingOperations } = useOfflineStatus();
  
  // Local state
  const [selectedTreeId, setSelectedTreeId] = useState<string | null>(null);
  const [selectedTreeDetail, setSelectedTreeDetail] = useState<TreeDetailData | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Refs
  const cameraRef = useRef<MapboxGL.Camera>(null);
  const mapReadyOnceRef = useRef(false);

  // Styles
  const treePointStyle = useTreePointStyle();
  const treeSymbolStyle = useTreeSymbolStyle();

  // Convert trees to TreeLocation format for compatibility
  const treeLocations = useMemo((): TreeLocation[] => {
    return trees.map(tree => ({
      id: tree.id,
      code: tree.code,
      treeVerified: tree.treeVerified,
      lat: tree.lat,
      lng: tree.lng
    }));
  }, [trees]);

  // Report tree count changes
  useEffect(() => {
    if (loadTrees && onTreeCountChange) {
      onTreeCountChange(treeLocations.length);
    }
  }, [treeLocations.length, onTreeCountChange, loadTrees]);

  // Handle errors
  useEffect(() => {
    if (treesError) {
      setError(treesError.message);
    } else {
      setError(null);
    }
  }, [treesError]);

  // Convert trees to GeoJSON
  const treeFeatureCollection: FeatureCollection<Point> = useMemo(() => {
    if (!loadTrees || treeLocations.length === 0) {
      return { type: 'FeatureCollection', features: [] };
    }

    const features = treeLocations.map(tree => ({
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [tree.lng, tree.lat] as [number, number],
      },
      properties: {
        id: tree.id,
        code: tree.code,
        treeVerified: tree.treeVerified,
      },
    }));

    return { type: 'FeatureCollection', features };
  }, [treeLocations, loadTrees]);

  // Handle tree press
  const handleTreePress = useCallback(
    async (event: any) => {
      const { features } = event;
      if (!features || features.length === 0) return;

      const feature = features[0];
      const treeId = feature.properties?.id;

      if (!treeId) return;

      setSelectedTreeId(treeId);
      
      if (onTreePress) {
        onTreePress(treeId);
      }

      if (showTreeDetails) {
        setIsLoadingDetail(true);
        
        try {
          // For now, create a basic detail from the tree data
          // In a full implementation, you'd fetch from TreeDetailsRepo
          const tree = treeLocations.find(t => t.id === treeId);
          if (tree) {
            const detail: TreeDetailData = {
              properties: {
                id: tree.id,
                code: tree.code,
                specie: {
                  commonName: 'Nombre común no disponible',
                  scientificName: 'Especie no disponible',
                  family: 'Familia no disponible'
                },
                site: {
                  name: 'Sitio no disponible',
                  section: 'Sección no disponible'
                },
                diameter: 'No disponible',
                totalHeight: 'No disponible',
                carbonStored: 'No disponible',
                health: {
                  disease: 0,
                  pest: 0,
                  physicalProblem: 0,
                  risks: 'No evaluado'
                }
              }
            };
            setSelectedTreeDetail(detail);
          }
        } catch (detailError) {
          console.error('Error loading tree detail:', detailError);
          setError('Error al cargar detalles del árbol');
        } finally {
          setIsLoadingDetail(false);
        }
      }
    },
    [onTreePress, showTreeDetails, treeLocations]
  );

  const handleCloseBottomSheet = useCallback(() => {
    setSelectedTreeId(null);
    setSelectedTreeDetail(null);
  }, []);

  // Handle map ready
  const handleMapReady = useCallback(() => {
    if (!mapReadyOnceRef.current) {
      mapReadyOnceRef.current = true;
      console.log('[MapComponent] Map ready');
    }
  }, []);

  // Determine center coordinates
  const centerCoordinate = useMemo(() => {
    return initialCenter || userLocation || INITIAL_COORDINATE;
  }, [initialCenter, userLocation]);

  // Loading state
  if (isLoadingTrees) {
    return (
      <View style={[styles.container, containerStyle]}>
        <View style={styles.loadingContainer}>
          <Loader />
          <Text style={styles.loadingText}>Cargando mapa...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, containerStyle]}>
      {/* Offline status indicator */}
      {!isOnline && (
        <View style={styles.offlineIndicator}>
          <Text style={styles.offlineText}>
            Sin conexión {pendingOperations > 0 && `(${pendingOperations} cambios pendientes)`}
          </Text>
        </View>
      )}

      <MapboxGL.MapView
        style={styles.map}
        styleURL={mapStyle}
        onDidFinishLoadingMap={handleMapReady}
        pitchEnabled={false}
        rotateEnabled={false}
        logoEnabled={false}
        attributionEnabled={false}
      >
        <MapboxGL.Camera
          ref={cameraRef}
          centerCoordinate={centerCoordinate}
          zoomLevel={initialZoom}
          animationMode="flyTo"
          animationDuration={1000}
        />

        {/* User location */}
        {userLocation && (
          <MapboxGL.PointAnnotation id="user-location" coordinate={userLocation}>
            <View style={styles.userLocationMarker} />
          </MapboxGL.PointAnnotation>
        )}

        {/* Trees layer */}
        {loadTrees && treeFeatureCollection.features.length > 0 && (
          <MapboxGL.ShapeSource
            id="trees-source"
            shape={treeFeatureCollection}
            onPress={handleTreePress}
          >
            <MapboxGL.CircleLayer id="trees-points" style={treePointStyle} />
            <MapboxGL.SymbolLayer id="trees-labels" style={treeSymbolStyle} />
          </MapboxGL.ShapeSource>
        )}
      </MapboxGL.MapView>

      {/* Error display */}
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* Tree details bottom sheet */}
      {showTreeDetails && selectedTreeDetail && (
        <TreeDetailBottomSheet
          visible={!!selectedTreeId}
          onClose={handleCloseBottomSheet}
          data={selectedTreeDetail}
          loadingDetail={isLoadingDetail}
        />
      )}

      {/* Tree count indicator */}
      {loadTrees && (
        <View style={styles.countIndicator}>
          <Text style={styles.countText}>
            {treeLocations.length} árbol{treeLocations.length !== 1 ? 'es' : ''}
          </Text>
        </View>
      )}
    </View>
  );
}