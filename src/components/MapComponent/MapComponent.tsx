import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text } from 'react-native';
import MapboxGL from '@rnmapbox/maps';
import { fetchTrees, fetchTreeDetailById } from '@utils/mapService';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { TreeEditControl, TreeEditControlState } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { FeatureCollection, Point } from 'geojson';
import { colors } from '@styles/theme';
import Loader from '@components/Loader/Loader';
import MapLegend from '@components/MapLegend/MapLegend';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import {
  getCurrentTenantMapConfig,
  getDefaultTenantMapConfig,
  syncTenantBoundaryFromApi,
  TENANT_BOUNDARY_LAYER_STYLES,
} from '@utils/tenantMapConfig';
import {
  MAPBOX_STANDARD_SATELLITE_STYLE,
  is3DMapStyle,
  isSatelliteStyle as isSatelliteMapStyle,
  isStandardSatelliteStyle,
} from '@utils/mapStyles';
import { MapComponentStyles as styles } from './MapComponentStyles';
import {
  TREE_CODE_LABEL_FILTER,
  TREE_CODE_LABEL_MIN_ZOOM,
  TREE_CODE_LABEL_STYLE,
  TREE_FIXED_CIRCLE_VIEWPORT_STYLE,
  TREE_HIGH_ZOOM_FILTERS,
  TREE_HIGH_ZOOM_STYLE_BY_KIND,
} from './treeLayerStyles';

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
  // Estado de revisión: pinta verificado/no verificado/por corregir/corrección aplicada.
  estadoRegistro?: string | null;
  correccionAplicada?: boolean;
  // Borrador incompleto (gris) y único registro nuevo más reciente resaltado (verde).
  isRegisterDraft?: boolean;
  isLastFinished?: boolean;
};

type CameraState = {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
};

interface MapComponentProps {
  mapStyle?: string;
  lightingPreset?: LightingPreset;
  initialCenter?: [number, number];
  initialZoom?: number;
  initialBearing?: number;
  initialPitch?: number;
  boundaryGeoJson?: Record<string, any> | null;
  onTreePress?: (treeId: string) => void;
  onTreeCountChange?: (count: number) => void;
  onCameraIdle?: (state: CameraState) => void;
  userLocation?: [number, number] | null;
  // Opacidad del punto de ubicación (0..1). Permite parpadeo/desvanecido controlado desde el
  // padre. Default 1 (punto visible permanente, comportamiento histórico de MapScreen).
  userLocationOpacity?: number;
  containerStyle?: any;
  showTreeDetails?: boolean;
  loadTrees?: boolean;
  // Muestra el cuadro de leyenda de colores (colapsable) como overlay del mapa.
  showLegend?: boolean;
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
  // Edición desde el detalle (opcional): habilita los botones Descargar/Editar del header. Si no se
  // pasan, el panel de detalle es solo lectura (comportamiento actual). `downloadable=false` ⇒ solo
  // Editar (borradores locales sin backend).
  getTreeEditState?: (treeId: string) => 'hidden' | { state: TreeEditControlState; downloadable: boolean };
  onPrepareTreeEdit?: (treeId: string) => void;
  onEditTree?: (treeId: string) => void;
  onTreeDetailOpened?: (treeId: string) => void;
}

// ---- estilos memoizados para layers (evita objetos nuevos cada render)
const useTreePointStyles = () =>
  useMemo(
    () => {
      const baseStyle = {
        circleColor: [
          'case',
          // Único registro nuevo más reciente (verde) y borrador incompleto (gris): prioridad.
          ['==', ['get', 'isLastFinished'], true],
          colors.treeMarkers.newRegistration,
          ['==', ['get', 'isRegisterDraft'], true],
          colors.treeMarkers.registerDraft,
          // El resto — por estadoRegistro (mismo orden que la web).
          [
            'all',
            ['==', ['get', 'estadoRegistro'], 'en_revision'],
            ['==', ['get', 'correccionAplicada'], true],
          ],
          colors.treeMarkers.corrected,
          ['==', ['get', 'estadoRegistro'], 'en_revision'],
          colors.treeMarkers.toCorrect,
          ['==', ['get', 'estadoRegistro'], 'verificado'],
          colors.treeMarkers.verified,
          ['==', ['get', 'estadoRegistro'], 'no_verificado'],
          colors.treeMarkers.unverified,
          // Fallback si no llega estado (p. ej. path online): por verificación.
          ['==', ['get', 'treeVerified'], true],
          colors.treeMarkers.verified,
          colors.treeMarkers.unverified,
        ] as any,
        circleRadius: [
          'case',
          ['==', ['get', 'isLastFinished'], true],
          7,
          ['==', ['get', 'isRegisterDraft'], true],
          6,
          4,
        ] as any,
        circleStrokeWidth: [
          'case',
          ['==', ['get', 'isLastFinished'], true],
          3,
          ['==', ['get', 'isRegisterDraft'], true],
          2.5,
          0.8,
        ] as any,
        circleStrokeColor: [
          'case',
          ['==', ['get', 'isLastFinished'], true],
          colors.primary.white,
          ['==', ['get', 'isRegisterDraft'], true],
          colors.primary.white,
          colors.treeMarkers.stroke,
        ] as any,
      };

      return {
        baseStyle,
        fixedStyles: {
          lastFinished: {
            circleColor: colors.treeMarkers.newRegistration,
            circleStrokeColor: colors.primary.white,
            ...TREE_FIXED_CIRCLE_VIEWPORT_STYLE,
            ...TREE_HIGH_ZOOM_STYLE_BY_KIND.lastFinished,
          },
          registerDraft: {
            circleColor: colors.treeMarkers.registerDraft,
            circleStrokeColor: colors.primary.white,
            ...TREE_FIXED_CIRCLE_VIEWPORT_STYLE,
            ...TREE_HIGH_ZOOM_STYLE_BY_KIND.registerDraft,
          },
          default: {
            circleColor: baseStyle.circleColor,
            circleStrokeColor: colors.treeMarkers.stroke,
            ...TREE_FIXED_CIRCLE_VIEWPORT_STYLE,
            ...TREE_HIGH_ZOOM_STYLE_BY_KIND.default,
          },
        },
      };
    },
    []
  );

const useUserLocationStyle = (opacity: number) =>
  useMemo(
    () => ({
      circleColor: '#007AFF',
      circleRadius: 8,
      circleStrokeWidth: 3,
      circleStrokeColor: '#FFFFFF',
      circleOpacity: opacity,
      circleStrokeOpacity: opacity,
    }),
    [opacity]
  );

export default function MapComponent({
  mapStyle = MAPBOX_STANDARD_SATELLITE_STYLE,
  lightingPreset = 'day',
  initialCenter,
  initialZoom = 12,
  initialBearing,
  initialPitch,
  boundaryGeoJson,
  onTreePress,
  onTreeCountChange,
  onCameraIdle,
  userLocation,
  userLocationOpacity = 1,
  containerStyle,
  showTreeDetails = true,
  loadTrees = true,
  showLegend = false,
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
  getTreeEditState,
  onPrepareTreeEdit,
  onEditTree,
  onTreeDetailOpened,
}: MapComponentProps) {
  const [trees, setTrees] = useState<TreeLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [treeDetail, setTreeDetail] = useState<TreeDetailData | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);
  const [layoutReady, setLayoutReady] = useState(false);
  const [tenantCenter, setTenantCenter] = useState<[number, number]>(INITIAL_COORDINATE);
  const hasBoundaryProp = boundaryGeoJson !== undefined;
  const [tenantBoundaryGeoJson, setTenantBoundaryGeoJson] = useState<any>(
    hasBoundaryProp ? boundaryGeoJson : null
  );
  type BoundaryLoadState = 'loading' | 'ready' | 'empty';
  const [boundaryLoadState, setBoundaryLoadState] = useState<BoundaryLoadState>(
    hasBoundaryProp ? (boundaryGeoJson ? 'ready' : 'empty') : 'loading'
  );

  const cameraRef = useRef<MapboxGL.Camera>(null);
  const mapReadyOnceRef = useRef(false);
  const initialCenterSetRef = useRef(false);
  const onTreeCountChangeRef = useRef(onTreeCountChange);

  useEffect(() => {
    onTreeCountChangeRef.current = onTreeCountChange;
  }, [onTreeCountChange]);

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
        animationMode: 'moveTo',
        animationDuration: 0,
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
          estadoRegistro: t.estadoRegistro ?? null,
          correccionAplicada: !!t.correccionAplicada,
          lat,
          lng,
          isRegisterDraft: !!t.isRegisterDraft,
          isLastFinished: !!t.isLastFinished,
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
            if (detail) onTreeDetailOpened?.(treeId);
          } catch (err) {
            console.error('Error al cargar detalles del árbol:', err);
          } finally {
            setLoadingDetail(false);
          }
        }
      }
    },
    [onTreePress, showTreeDetails, onTreeDetailOpened]
  );

  useEffect(() => {
    if (!loadTrees) {
      setLoading(false);
      return;
    }

    if (data) {
      const validTrees = validateTrees(data);
      setTrees(validTrees);
      onTreeCountChangeRef.current?.(validTrees.length);
      setLoading(false);
      return;
    }

    const loadData = async () => {
      try {
        setLoading(current => (trees.length === 0 ? true : current));
        const fetchedTrees = await fetchTrees();
        const validTrees = validateTrees(fetchedTrees);

        setTrees(validTrees);
        onTreeCountChangeRef.current?.(validTrees.length);
        setError(null);
      } catch (err: any) {
        console.error('Error en carga de árboles:', err);
        setError(err.message || 'Error desconocido');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [loadTrees, data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (hasBoundaryProp) return;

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

  useEffect(() => {
    if (hasBoundaryProp) {
      setTenantBoundaryGeoJson(boundaryGeoJson);
      setBoundaryLoadState(boundaryGeoJson ? 'ready' : 'empty');
    }
  }, [boundaryGeoJson]); // eslint-disable-line react-hooks/exhaustive-deps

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
            estadoRegistro: tree.estadoRegistro ?? null,
            correccionAplicada: !!tree.correccionAplicada,
            isRegisterDraft: !!tree.isRegisterDraft,
            isLastFinished: !!tree.isLastFinished,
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
  const { baseStyle: treePointStyle, fixedStyles: fixedTreePointStyles } = useTreePointStyles();
  const userPointStyle = useUserLocationStyle(userLocationOpacity);

  const is3DStyle = useMemo(() => is3DMapStyle(mapStyle), [mapStyle]);
  const isSatelliteStyle = useMemo(() => isSatelliteMapStyle(mapStyle), [mapStyle]);
  const usesStandardSlots = useMemo(
    () => isStandardSatelliteStyle(mapStyle) || is3DStyle,
    [is3DStyle, mapStyle]
  );
  const overlaySlotProps = useMemo(
    () => (usesStandardSlots ? ({ slot: 'top' as const } as any) : undefined),
    [usesStandardSlots]
  );

  const tenantBoundaryLineStyle = useMemo(
    () => ({
      ...TENANT_BOUNDARY_LAYER_STYLES.line,
      lineColor: isSatelliteStyle ? '#FFD60A' : TENANT_BOUNDARY_LAYER_STYLES.line.lineColor,
    }),
    [isSatelliteStyle]
  );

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

  const handleMapIdle = useCallback((event?: any) => {
    const zoom = event?.properties?.zoom;
    if (
      typeof zoom === 'number' &&
      typeof minZoomLevel === 'number' &&
      zoom < minZoomLevel &&
      cameraRef.current
    ) {
      cameraRef.current.setCamera({
        zoomLevel: minZoomLevel,
        animationDuration: 0,
      });
      return;
    }
    if (
      typeof zoom === 'number' &&
      typeof maxZoomLevel === 'number' &&
      zoom > maxZoomLevel &&
      cameraRef.current
    ) {
      cameraRef.current.setCamera({
        zoomLevel: maxZoomLevel,
        animationDuration: 0,
      });
    }
    setIsMapReady(true);

    if (onCameraIdle && event?.properties) {
      const { center, heading, pitch } = event.properties;
      if (Array.isArray(center) && typeof zoom === 'number') {
        onCameraIdle({
          center: [center[0], center[1]],
          zoom,
          pitch: pitch ?? 0,
          bearing: heading ?? 0,
        });
      }
    }
  }, [maxZoomLevel, minZoomLevel, onCameraIdle]);

  // Construye el control de edición del header para el árbol seleccionado. Devuelve undefined
  // (panel solo lectura) si no se proveen handlers o el estado es 'hidden' (borrador/modo público).
  const buildTreeEditControl = (): TreeEditControl | undefined => {
    const treeId = treeDetail?.properties?.id;
    if (!treeId || !getTreeEditState) return undefined;
    const result = getTreeEditState(treeId);
    if (result === 'hidden') return undefined;
    return {
      state: result.state,
      downloadable: result.downloadable,
      onPrepare: () => onPrepareTreeEdit?.(treeId),
      onEdit: () => onEditTree?.(treeId),
    };
  };

  return (
    <View style={[styles.container, containerStyle]} onLayout={() => setLayoutReady(true)}>
      {loadingEnabled && (error || (loading && trees.length === 0)) && (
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
          <MapboxGL.MapView
            style={styles.map}
            styleURL={mapStyle}
            scrollEnabled={scrollEnabled}
            zoomEnabled={zoomEnabled}
            rotateEnabled={rotateEnabled}
            pitchEnabled={pitchEnabled ?? is3DStyle}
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
              zoomLevel={is3DStyle && animationMode !== 'none' ? 16 : initialZoom}
              centerCoordinate={initialCenter || tenantCenter || INITIAL_COORDINATE}
              pitch={is3DStyle ? (initialPitch ?? 60) : 0}
              heading={initialBearing ?? 0}
              animationMode={animationMode === 'none' ? 'moveTo' : animationMode}
              animationDuration={animationMode === 'none' ? 0 : 2000}
            />

            {tenantBoundaryGeoJson && (
              <MapboxGL.ShapeSource
                id="tenant-boundary"
                shape={tenantBoundaryGeoJson as any}
              >
                <MapboxGL.FillLayer
                  id="tenantBoundaryFill"
                  style={TENANT_BOUNDARY_LAYER_STYLES.fill}
                  {...overlaySlotProps}
                />
                <MapboxGL.LineLayer
                  id="tenantBoundaryLine"
                  style={tenantBoundaryLineStyle}
                  {...overlaySlotProps}
                />
                <MapboxGL.SymbolLayer
                  id="tenantBoundaryLabels"
                  style={TENANT_BOUNDARY_LAYER_STYLES.label}
                  {...overlaySlotProps}
                />
              </MapboxGL.ShapeSource>
            )}

            {loadTrees && is3DStyle && (
              <MapboxGL.ShapeSource
                id="trees-3d"
                key="trees-3d"
                shape={shapeSourceData}
                onPress={handleTreePress}
                {...({ models: { tree: TREE_MODEL } } as any)}
              >
                <MapboxGL.ModelLayer
                  id="treeModels"
                  style={{
                    modelId: 'tree',
                    modelScale: [1.5, 1.5, 1.5],
                    modelTranslation: [0, 0, 0],
                  }}
                />
              </MapboxGL.ShapeSource>
            )}

            {loadTrees && (
              <MapboxGL.ShapeSource
                id="trees-2d"
                key="trees-2d"
                shape={shapeSourceData}
                onPress={handleTreePress}
              >
                <MapboxGL.CircleLayer
                  id="treePoints"
                  key="treePoints"
                  maxZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                  style={treePointStyle}
                  {...overlaySlotProps}
                />
                <MapboxGL.CircleLayer
                  id="treePointsFixedDefault"
                  key="treePointsFixedDefault"
                  minZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                  filter={TREE_HIGH_ZOOM_FILTERS.default}
                  style={fixedTreePointStyles.default}
                  {...overlaySlotProps}
                />
                <MapboxGL.CircleLayer
                  id="treePointsFixedDraft"
                  key="treePointsFixedDraft"
                  minZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                  filter={TREE_HIGH_ZOOM_FILTERS.registerDraft}
                  style={fixedTreePointStyles.registerDraft}
                  {...overlaySlotProps}
                />
                <MapboxGL.CircleLayer
                  id="treePointsFixedLast"
                  key="treePointsFixedLast"
                  minZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                  filter={TREE_HIGH_ZOOM_FILTERS.lastFinished}
                  style={fixedTreePointStyles.lastFinished}
                  {...overlaySlotProps}
                />
                <MapboxGL.SymbolLayer
                  id="treeCodeLabels"
                  key="treeCodeLabels"
                  minZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                  filter={TREE_CODE_LABEL_FILTER}
                  style={TREE_CODE_LABEL_STYLE}
                  {...overlaySlotProps}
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
                  {...overlaySlotProps}
                />
              </MapboxGL.ShapeSource>
            )}
          </MapboxGL.MapView>
        )}

        {showLegend && <MapLegend />}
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
          editControl={buildTreeEditControl()}
        />
      )}
    </View>
  );
}

export { TreeLocation };
export type { MapComponentProps };
