import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text } from 'react-native';
import Mapbox from '@rnmapbox/maps';
import { fetchTrees, fetchTreeDetailById } from '@utils/mapService';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { FeatureCollection, Point } from 'geojson';
import { colors } from '@styles/theme';
import Loader from '@components/Loader/Loader';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import {
  getCurrentTenantMapConfig,
  getDefaultTenantMapConfig,
  TENANT_BOUNDARY_LAYER_STYLES,
  syncTenantBoundaryFromApi,
} from '@utils/tenantMapConfig';
import { MapComponentStyles as styles } from './MapComponentStyles';

const TREE_MODEL = require('../../assets/models/tree.glb');

type LightingPreset = 'day' | 'night' | 'dawn' | 'dusk';

const DEFAULT_TENANT_MAP_CONFIG = getDefaultTenantMapConfig();
const INITIAL_COORDINATE: [number, number] = DEFAULT_TENANT_MAP_CONFIG.center;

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
  initialBearing?: number;
  initialPitch?: number;
  onTreePress?: (treeId: string) => void;
  onTreeCountChange?: (count: number) => void;
  onCameraIdle?: (state: { center: [number, number]; zoom: number; pitch: number; bearing: number }) => void;
  userLocation?: [number, number] | null;
  containerStyle?: any;
  showTreeDetails?: boolean;
  loadTrees?: boolean;
  data?: TreeLocation[];
  flyToLocation?: boolean;
  animationMode?: 'flyTo' | 'easeTo' | 'moveTo' | 'none';
  loadingEnabled?: boolean;
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  pitchEnabled?: boolean;
  rotateEnabled?: boolean;
  minZoomLevel?: number;
  maxZoomLevel?: number;
  boundaryGeoJson?: any;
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

const MapComponent = React.memo(({
  mapStyle = Mapbox.StyleURL.SatelliteStreet,
  lightingPreset = 'day',
  initialCenter,
  initialZoom = 12,
  initialBearing = 0,
  initialPitch = 0,
  onTreePress,
  onTreeCountChange,
  onCameraIdle,
  userLocation,
  containerStyle,
  showTreeDetails = true,
  loadTrees = true,
  flyToLocation = false,
  animationMode = 'flyTo',
  data,
  loadingEnabled = true,
  scrollEnabled = true,
  zoomEnabled = true,
  pitchEnabled,
  rotateEnabled = true,
  minZoomLevel,
  maxZoomLevel,
  boundaryGeoJson: propBoundaryGeoJson,
}: MapComponentProps) => {
  const [trees, setTrees] = useState<TreeLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [treeDetail, setTreeDetail] = useState<TreeDetailData | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);
  const [layoutReady, setLayoutReady] = useState(false);
  const [tenantCenter, setTenantCenter] = useState<[number, number]>(INITIAL_COORDINATE);
  const [tenantBoundaryGeoJson, setTenantBoundaryGeoJson] = useState<any>(
    DEFAULT_TENANT_MAP_CONFIG.boundaryGeoJson
  );
  type BoundaryLoadState = 'loading' | 'ready' | 'empty';
  const [boundaryLoadState, setBoundaryLoadState] = useState<BoundaryLoadState>(
    DEFAULT_TENANT_MAP_CONFIG.boundaryGeoJson ? 'ready' : 'loading'
  );

  const cameraRef = useRef<Mapbox.Camera>(null);
  const mapReadyOnceRef = useRef(false);
  const initialCenterSetRef = useRef(false);

  const currentCameraStateRef = useRef({
    center: initialCenter || tenantCenter || INITIAL_COORDINATE,
    zoom: initialZoom,
    pitch: initialPitch,
    bearing: initialBearing,
  });

  const onCameraChanged = useCallback((e: any) => {
    if (e.properties && e.geometry) {
      currentCameraStateRef.current = {
        center: e.geometry.coordinates,
        zoom: e.properties.zoom,
        pitch: e.properties.pitch,
        bearing: e.properties.heading,
      };
    }
  }, []);

  // Animar la cámara cuando initialCenter cambia, pero solo después del primer render
  useEffect(() => {
    if (!initialCenter) return;
    if (!initialCenterSetRef.current) {
      initialCenterSetRef.current = true;
      return; // primer valor: la Camera declarativa ya lo posiciona sin animación
    }
    if (isMapReady && cameraRef.current && animationMode === 'none') {
      cameraRef.current.setCamera({
        centerCoordinate: initialCenter,
        zoomLevel: initialZoom,
        animationMode: 'easeTo',
        animationDuration: 700,
      });
    }
  }, [initialCenter, isMapReady, animationMode, initialZoom]);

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

  useEffect(() => {
    if (!loadTrees) {
      setLoading(false);
      return;
    }

    if (data) {
      const validTrees = validateTrees(data);
      setTrees(validTrees);
      onTreeCountChange?.(validTrees.length);
      setLoading(false);
      return;
    }

    const loadData = async () => {
      try {
        setLoading(true);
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

  useEffect(() => {
    let mounted = true;
    setBoundaryLoadState('loading');

    (async () => {
      const config = await getCurrentTenantMapConfig();
      if (!mounted) return;

      setTenantCenter(config.center);

      if (config.boundaryGeoJson) {
        setTenantBoundaryGeoJson(config.boundaryGeoJson);
        setBoundaryLoadState('ready');
        return;
      }

      if (config.tenantId) {
        const apiBoundary = await syncTenantBoundaryFromApi(config.tenantId);
        if (!mounted) return;
        if (apiBoundary) {
          setTenantBoundaryGeoJson(apiBoundary);
          setBoundaryLoadState('ready');
        } else {
          setBoundaryLoadState('empty');
        }
      } else {
        setBoundaryLoadState('empty');
      }
    })().catch(() => {
      if (mounted) setBoundaryLoadState('empty');
    });

    return () => {
      mounted = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
  const treePointStyle = useTreePointStyle();
  const userPointStyle = useUserLocationStyle();

  const is3DStyle = useMemo(() => {
    if (!mapStyle) return false;
    return (
      mapStyle === 'mapbox://styles/j4ime06/cmhyammdp00gi01schuoo5t3f' ||
      mapStyle.includes('mapbox://styles/j4ime06/')
    );
  }, [mapStyle]);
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

  const handleMapIdle = useCallback(async (event?: any) => {
    const zoom = event?.properties?.zoom;
    if (
      cameraRef.current &&
      typeof zoom === 'number' &&
      typeof minZoomLevel === 'number' &&
      zoom < minZoomLevel
    ) {
      cameraRef.current.setCamera({
        zoomLevel: minZoomLevel,
        animationDuration: 0,
      });
      return;
    }
    if (
      cameraRef.current &&
      typeof zoom === 'number' &&
      typeof maxZoomLevel === 'number' &&
      zoom > maxZoomLevel
    ) {
      cameraRef.current.setCamera({
        zoomLevel: maxZoomLevel,
        animationDuration: 0,
      });
    }

    setIsMapReady(true);

    if (onCameraIdle) {
      onCameraIdle(currentCameraStateRef.current);
    }
  }, [maxZoomLevel, minZoomLevel, onCameraIdle]);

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
        {loadingEnabled && boundaryLoadState === 'loading' && (
          <View style={styles.chipOverlay} pointerEvents="none">
            <Text style={styles.chipText}>Cargando límite…</Text>
          </View>
        )}

        {loadingEnabled && loadTrees && loading && trees.length === 0 && (
          <View style={styles.chipOverlay} pointerEvents="none">
            <Text style={styles.chipText}>Cargando árboles…</Text>
          </View>
        )}
        {layoutReady && (
          <Mapbox.MapView
            style={styles.map}
            styleURL={mapStyle}
            scrollEnabled={scrollEnabled}
            zoomEnabled={zoomEnabled}
            rotateEnabled={rotateEnabled}
            pitchEnabled={pitchEnabled ?? is3DStyle}
            logoEnabled={false}
            attributionEnabled={false}
            onCameraChanged={onCameraChanged}
            onMapIdle={handleMapIdle}
            onDidFinishRenderingMapFully={() => {
              if (!mapReadyOnceRef.current) {
                setIsMapReady(true);
                mapReadyOnceRef.current = true;
              }
            }}
          >
            {is3DStyle && (
              <Mapbox.StyleImport
                id="basemap"
                existing
                config={{
                  lightPreset: lightingPreset,
                  showPointOfInterestLabels: true as any,
                }}
              />
            )}

            <Mapbox.Camera
              ref={cameraRef}
              zoomLevel={is3DStyle ? 16 : initialZoom}
              centerCoordinate={initialCenter || tenantCenter || INITIAL_COORDINATE}
              pitch={is3DStyle ? 60 : initialPitch}
              heading={initialBearing}
              animationMode={animationMode === 'none' ? 'moveTo' : animationMode}
              animationDuration={animationMode === 'none' ? 0 : 2000}
            />

            {tenantBoundaryGeoJson && (
              <Mapbox.ShapeSource
                id="tenant-boundary"
                shape={tenantBoundaryGeoJson as any}
              >
                <Mapbox.FillLayer
                  id="tenantBoundaryFill"
                  style={TENANT_BOUNDARY_LAYER_STYLES.fill}
                />
                <Mapbox.LineLayer
                  id="tenantBoundaryLine"
                  style={TENANT_BOUNDARY_LAYER_STYLES.line}
                />
                <Mapbox.SymbolLayer
                  id="tenantBoundaryLabels"
                  style={TENANT_BOUNDARY_LAYER_STYLES.label}
                />
              </Mapbox.ShapeSource>
            )}

            {loadTrees && is3DStyle && (
              <Mapbox.ShapeSource
                id="trees-3d"
                key="trees-3d"
                shape={shapeSourceData}
                onPress={handleTreePress}
              >
                <Mapbox.ModelLayer
                  id="treeModels"
                  style={{
                    modelId: 'tree',
                    modelScale: [1.5, 1.5, 1.5],
                    modelTranslation: [0, 0, 0],
                    modelRotation: [0, 0, 0],
                    modelOpacity: 1,
                  }}
                />
              </Mapbox.ShapeSource>
            )}

            {loadTrees && (
              <Mapbox.ShapeSource
                id="trees-2d"
                key="trees-2d"
                shape={shapeSourceData}
                onPress={handleTreePress}
              >
                <Mapbox.CircleLayer
                  id="treePoints"
                  key="treePoints"
                  style={treePointStyle}
                />
              </Mapbox.ShapeSource>
            )}

            {userLocationFeature && (
              <Mapbox.ShapeSource
                id="userLocation"
                key="userLocation"
                shape={userLocationFeature}
              >
                <Mapbox.CircleLayer
                  id="userLocationPoint"
                  key="userLocationPoint"
                  style={userPointStyle}
                />
              </Mapbox.ShapeSource>
            )}
          </Mapbox.MapView>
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
});

export default MapComponent;

export { TreeLocation };
export type { MapComponentProps };
