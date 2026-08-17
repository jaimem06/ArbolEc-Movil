import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text, StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Mapbox from '@rnmapbox/maps';
import { fetchTrees, fetchTreeDetailById } from '@utils/mapService';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { FeatureCollection, Point } from 'geojson';
import { colors } from '@styles/theme';
import Loader from '@components/Loader/Loader';
import type { TreeDetailData, TreeEditControl, TreeEditControlState } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import {
  getCurrentTenantMapConfig,
  getDefaultTenantMapConfig,
  syncTenantBoundaryFromApi,
  TENANT_BOUNDARY_LAYER_STYLES,
} from '@utils/tenantMapConfig';
import { useMeasurement, useMeasureStore, type MeasureContext } from '@store/index';
import { haversineMeters } from '@utils/distanceUtils';
import {
  MeasureLayer,
  MeasureCrosshair,
  DistanceBadge,
  MeasureToggleButton,
} from '@components/MapMeasure';
import {
  TREE_CODE_LABEL_MIN_ZOOM,
  TREE_CODE_LABEL_FILTER,
  TREE_CODE_LABEL_STYLE,
  TREE_CIRCLE_RADIUS,
  TREE_CIRCLE_STROKE_WIDTH,
} from './treeLayerStyles';
import MapLegend from '@components/MapLegend/MapLegend';
import { is3DMapStyle, isStandardSatelliteStyle } from '@utils/mapStyles';
import { MapComponentStyles as styles } from './MapComponentStyles';

const TREE_MODEL = require('../../assets/models/tree.glb');

type LightingPreset = 'day' | 'night' | 'dawn' | 'dusk';

const DEFAULT_TENANT_MAP_CONFIG = getDefaultTenantMapConfig();
const INITIAL_COORDINATE: [number, number] = DEFAULT_TENANT_MAP_CONFIG.center;

type TreeLocation = {
  id: string;
  code: string;
  treeVerified: boolean;
  estadoRegistro?: string | null;
  correccionAplicada?: boolean;
  lat: number;
  lng: number;
  isNewRegistration?: boolean;
  isLocalDraft?: boolean;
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
  /** Opacidad del punto de ubicación del usuario (para el parpadeo del punto efímero). Default 1. */
  userLocationOpacity?: number;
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
  // Medición de distancia. `showMeasureButton` muestra el FAB de medir (solo
  // mapas completos). En minimapas se omite el botón pero la etiqueta aparece si
  // hay una medición activa y `measureCapturePoint` (= coordenada del formulario).
  showMeasureButton?: boolean;
  measureContext?: MeasureContext;
  measureCapturePoint?: [number, number] | null;
  // Override de posición del FAB de medir para evitar choques con otros controles
  // del host (p. ej. GeolocationButton/leyenda).
  measureButtonStyle?: StyleProp<ViewStyle>;
  /** Muestra el cuadro de leyenda de colores (overlay colapsable) sobre el mapa. */
  showLegend?: boolean;
  /**
   * Control opcional de descarga/edición desde el detalle del árbol. Si no se pasan, el bottom sheet
   * queda en solo lectura (tab Mapa, QR público). La lógica vive en el host (hook useMapTreeEdit).
   */
  getTreeEditState?: (treeId: string) => 'hidden' | { state: TreeEditControlState; downloadable: boolean };
  onPrepareTreeEdit?: (treeId: string) => void;
  onEditTree?: (treeId: string) => void;
  // Solo se pasa cuando el host permite eliminar (modo prueba: árboles de la sesión). Si falta, el
  // detalle no muestra el botón Eliminar.
  onDeleteTree?: (treeId: string) => void;
  // Hint de solo-lectura del detalle cuando NO hay controles de edición (modo prueba: árbol real
  // fuera de la sesión). Sin definir, el panel simplemente no muestra controles (comportamiento previo).
  treeReadOnlyHint?: string;
  onTreeDetailOpened?: (treeId: string) => void;
}

// ---- estilos memoizados para layers (evita objetos nuevos cada render)
const useTreePointStyle = () =>
  useMemo(
    () => ({
      circleColor: [
        'case',
        // Marcadores de registro (prioridad): último registro nuevo y borrador con coords.
        ['==', ['get', 'isNewRegistration'], true],
        colors.treeMarkers.newRegistration,
        ['==', ['get', 'isLocalDraft'], true],
        colors.treeMarkers.registerDraft,
        // Sincronizados — por estadoRegistro (paleta web): en_revision + corrección aplicada → corregido;
        // en_revision → por corregir; verificado / no_verificado.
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
        // Fallback (mapa público sin estadoRegistro): por el booleano treeVerified.
        ['==', ['get', 'treeVerified'], true],
        colors.treeMarkers.verified,
        colors.treeMarkers.unverified,
      ] as any,
      // Radio y borde crecen con el zoom, por tipo de marcador (ver treeLayerStyles): por debajo de
      // zoom 20 quedan en los valores de siempre; a zoom de etiqueta el círculo se agranda.
      circleRadius: TREE_CIRCLE_RADIUS,
      circleStrokeWidth: TREE_CIRCLE_STROKE_WIDTH,
      circleStrokeColor: [
        'case',
        ['==', ['get', 'isNewRegistration'], true],
        colors.primary.dark,
        ['==', ['get', 'isLocalDraft'], true],
        colors.primary.dark,
        colors.pointsMap.circleStroke,
      ] as any,
    }),
    []
  );

// La opacidad entra al memo: si se mezclara con spread en el render, cada frame del
// seguimiento de ubicación difundiría un objeto de estilo nuevo a la capa GL nativa.
const useUserLocationStyle = (opacity?: number) =>
  useMemo(
    () => ({
      circleColor: colors.accent.blue,
      circleRadius: 8,
      circleStrokeWidth: 3,
      circleStrokeColor: colors.primary.white,
      circleOpacity: opacity ?? 1,
      circleStrokeOpacity: opacity ?? 1,
    }),
    [opacity]
  );

export default function MapComponent({
  mapStyle = Mapbox.StyleURL.Satellite,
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
  userLocationOpacity,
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
  showMeasureButton = false,
  measureContext = 'inventory',
  measureCapturePoint,
  measureButtonStyle,
  showLegend = false,
  getTreeEditState,
  onPrepareTreeEdit,
  onEditTree,
  onDeleteTree,
  treeReadOnlyHint,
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

  const cameraRef = useRef<Mapbox.Camera>(null);
  const mapReadyOnceRef = useRef(false);
  const initialCenterSetRef = useRef(false);
  const onTreeCountChangeRef = useRef(onTreeCountChange);

  useEffect(() => {
    onTreeCountChangeRef.current = onTreeCountChange;
  }, [onTreeCountChange]);

  // --- Medición de distancia ---
  const insets = useSafeAreaInsets();
  const { enabled: measureEnabled, references: measureReferences } =
    useMeasurement(measureContext);
  const toggleMeasure = useMeasureStore((s) => s.toggleMeasure);
  const addReferencePoint = useMeasureStore((s) => s.addReferencePoint);
  const removeReferencePoint = useMeasureStore((s) => s.removeReferencePoint);
  const clearMeasurement = useMeasureStore((s) => s.clearMeasurement);
  // Centro vivo del mapa (= punto B en mapas completos).
  const [measureCenter, setMeasureCenter] = useState<[number, number] | null>(
    initialCenter ?? null
  );
  const treePressGuardRef = useRef(0);
  const cameraThrottleRef = useRef(0);

  // Punto B: centro vivo en mapas completos; coordenada del formulario en minimapas.
  const measureCapture: [number, number] | null = showMeasureButton
    ? measureCenter
    : measureCapturePoint ?? null;

  // Una fila por punto: su distancia al centro y su acción de remover.
  const measureItems = useMemo(
    () =>
      measureReferences.map((ref) => ({
        id: ref.id,
        label:
          ref.kind === 'tree'
            ? ref.code
              ? `Árbol ${ref.code}`
              : 'Árbol de referencia'
            : 'Punto libre',
        meters: measureCapture ? haversineMeters(ref.coord, measureCapture) : null,
        onRemove: () => removeReferencePoint(ref.id),
      })),
    [measureReferences, measureCapture, removeReferencePoint]
  );

  // Animar la cámara cuando initialCenter cambia, pero solo después del primer render
  useEffect(() => {
    if (!initialCenter) return;
    if (!initialCenterSetRef.current) {
      initialCenterSetRef.current = true;
      return;
    }
    if (isMapReady && cameraRef.current) {
      cameraRef.current.setCamera({
        centerCoordinate: initialCenter,
        zoomLevel: initialZoom,
        animationMode: 'moveTo',
        animationDuration: 0,
      });
    }
  }, [initialCenter, isMapReady, animationMode, initialZoom]);

  // ---- Validación de datos
  const validateTrees = useCallback((rawData: any[]): TreeLocation[] => {
    const valid: TreeLocation[] = [];
    rawData.forEach((t) => {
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
          isNewRegistration: !!t.isNewRegistration,
          isLocalDraft: !!t.isLocalDraft,
        });
      }
    });
    return valid;
  }, []);

  // ---- Press sobre árbol
  const handleTreePress = useCallback(
    async (e: any) => {
      const feature = e.features && e.features[0];
      if (feature?.properties?.id) {
        const treeId = feature.properties.id;

        // Modo medición: el toque sobre un árbol agrega un punto de referencia
        // en su coordenada exacta (toggle si ya estaba), en vez de abrir el detalle.
        if (showMeasureButton && measureEnabled) {
          if (Date.now() - treePressGuardRef.current < 300) return;
          const treeIdStr = String(treeId);
          const tree = trees.find((t) => t.id === treeIdStr);
          const coordsFromEvent = feature?.geometry?.coordinates;
          const coord: [number, number] | null = tree
            ? [tree.lng, tree.lat]
            : Array.isArray(coordsFromEvent) &&
              Number.isFinite(coordsFromEvent[0]) &&
              Number.isFinite(coordsFromEvent[1])
            ? [Number(coordsFromEvent[0]), Number(coordsFromEvent[1])]
            : null;
          if (coord) {
            addReferencePoint({
              coord,
              kind: 'tree',
              treeId: treeIdStr,
              code: tree?.code ?? feature?.properties?.code,
            });
            treePressGuardRef.current = Date.now();
          }
          return;
        }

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
            // Con el detalle abierto, avisar al host para que calcule si el árbol es
            // editable/descargable (mismo treeId → id consistente con getTreeEditState).
            if (detail) onTreeDetailOpened?.(treeId);
          } catch (err) {
            console.error('Error al cargar detalles del árbol:', err);
          } finally {
            setLoadingDetail(false);
          }
        }
      }
    },
    [onTreePress, showTreeDetails, showMeasureButton, measureEnabled, trees, addReferencePoint]
  );

  // Toque sobre el mapa vacío en modo medición: agrega un punto de referencia
  // libre. El guard evita doble-disparo con el tap de árbol o el de remoción.
  const handleMapPress = useCallback(
    (e: any) => {
      if (!showMeasureButton || !measureEnabled) return;
      if (Date.now() - treePressGuardRef.current < 300) return;
      const coords = e?.geometry?.coordinates;
      if (
        Array.isArray(coords) &&
        Number.isFinite(coords[0]) &&
        Number.isFinite(coords[1])
      ) {
        addReferencePoint({ coord: [Number(coords[0]), Number(coords[1])], kind: 'free' });
      }
    },
    [showMeasureButton, measureEnabled, addReferencePoint]
  );

  // Centro vivo durante el desplazamiento (solo en modo medición, con throttle).
  const handleCameraChanged = useCallback(
    (event: any) => {
      if (!showMeasureButton || !measureEnabled) return;
      const now = Date.now();
      if (now - cameraThrottleRef.current < 80) return;
      cameraThrottleRef.current = now;
      const center = event?.properties?.center;
      if (
        Array.isArray(center) &&
        Number.isFinite(center[0]) &&
        Number.isFinite(center[1])
      ) {
        setMeasureCenter([Number(center[0]), Number(center[1])]);
      }
    },
    [showMeasureButton, measureEnabled]
  );

  // Tap sobre un marcador de medición lo quita; el guard evita que el press de
  // mapa/árbol vuelva a agregar un punto en el mismo gesto.
  const handleRemoveMeasurePoint = useCallback(
    (id: string) => {
      treePressGuardRef.current = Date.now();
      removeReferencePoint(id);
    },
    [removeReferencePoint]
  );

  // Dibuja líneas + puntos cuando hay referencias y captura. En mapas completos
  // exige modo activo; en minimapas basta con que exista la medición.
  const showMeasureLayer =
    measureReferences.length > 0 &&
    !!measureCapture &&
    (showMeasureButton ? measureEnabled : true);

  // Semilla del centro (B) al activar el modo si aún no hay lectura de cámara.
  useEffect(() => {
    if (measureEnabled && !measureCenter) {
      setMeasureCenter(initialCenter ?? tenantCenter ?? null);
    }
  }, [measureEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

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
            estadoRegistro: tree.estadoRegistro ?? '',
            correccionAplicada: !!tree.correccionAplicada,
            isNewRegistration: !!tree.isNewRegistration,
            isLocalDraft: !!tree.isLocalDraft,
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
  const userPointStyle = useUserLocationStyle(userLocationOpacity);

  const is3DStyle = useMemo(() => is3DMapStyle(mapStyle), [mapStyle]);

  // F-12: con basemap Standard/3D, las capas propias deben ir al slot 'top' o el estilo las
  // entierra bajo etiquetas y edificios. Con estilos legacy el prop se omite (no existe el slot).
  const overlaySlotProps = useMemo(
    () => (isStandardSatelliteStyle(mapStyle) || is3DMapStyle(mapStyle) ? ({ slot: 'top' as const } as any) : undefined),
    [mapStyle],
  );

  const isSatelliteStyle = useMemo(() => {
    if (!mapStyle) return false;
    return (
      mapStyle === Mapbox.StyleURL.Satellite ||
      mapStyle.toLowerCase().includes('satellite')
    );
  }, [mapStyle]);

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
        zoomLevel: 18,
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

    const idleCenter = event?.properties?.center;
    if (
      showMeasureButton &&
      Array.isArray(idleCenter) &&
      Number.isFinite(idleCenter[0]) &&
      Number.isFinite(idleCenter[1])
    ) {
      // Asienta el centro (B) al detener el desplazamiento. Solo en mapas con
      // botón de medir.
      setMeasureCenter([Number(idleCenter[0]), Number(idleCenter[1])]);
    }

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
  }, [maxZoomLevel, minZoomLevel, onCameraIdle, showMeasureButton]);

  // Puente entre el getTreeEditState del host (hook useMapTreeEdit) y el editControl que espera el
  // bottom sheet. Sin getTreeEditState o si devuelve 'hidden' → undefined (panel solo lectura).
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
      onDelete: onDeleteTree ? () => onDeleteTree(treeId) : undefined,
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
            onMapIdle={handleMapIdle}
            onPress={showMeasureButton ? handleMapPress : undefined}
            onCameraChanged={showMeasureButton ? handleCameraChanged : undefined}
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
              zoomLevel={is3DStyle && animationMode !== 'none' ? 16 : initialZoom}
              centerCoordinate={initialCenter || tenantCenter || INITIAL_COORDINATE}
              pitch={is3DStyle ? (initialPitch ?? 60) : 0}
              heading={initialBearing ?? 0}
              animationMode={animationMode === 'none' ? 'moveTo' : animationMode}
              animationDuration={animationMode === 'none' ? 0 : 2000}
            />

            {tenantBoundaryGeoJson && (
              <Mapbox.ShapeSource
                id="tenant-boundary"
                shape={tenantBoundaryGeoJson as any}
              >
                <Mapbox.FillLayer
                  {...overlaySlotProps}
                  id="tenantBoundaryFill"
                  style={TENANT_BOUNDARY_LAYER_STYLES.fill}
                />
                <Mapbox.LineLayer
                  {...overlaySlotProps}
                  id="tenantBoundaryLine"
                  style={tenantBoundaryLineStyle}
                />
                <Mapbox.SymbolLayer
                  {...overlaySlotProps}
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
                // Sin registrar el modelo en la fuente, el ModelLayer (modelId: 'tree') no
                // renderiza nada: el .glb existe pero la capa no sabe de dónde sacarlo.
                {...({ models: { tree: TREE_MODEL } } as any)}
              >
                <Mapbox.ModelLayer
                  {...overlaySlotProps}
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
                  {...overlaySlotProps}
                  id="treePoints"
                  key="treePoints"
                  style={treePointStyle}
                />
                <Mapbox.SymbolLayer
                  {...overlaySlotProps}
                  id="treeCodeLabels"
                  key="treeCodeLabels"
                  minZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                  filter={TREE_CODE_LABEL_FILTER}
                  style={TREE_CODE_LABEL_STYLE}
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
                  {...overlaySlotProps}
                  id="userLocationPoint"
                  key="userLocationPoint"
                  style={userPointStyle}
                />
              </Mapbox.ShapeSource>
            )}

            {showMeasureLayer && (
              <MeasureLayer
                references={measureReferences}
                capture={measureCapture}
                onRemovePoint={measureEnabled ? handleRemoveMeasurePoint : undefined}
                showLabels={showMeasureButton && measureEnabled}
              />
            )}
          </Mapbox.MapView>
        )}

        {showMeasureButton && measureEnabled && <MeasureCrosshair />}

        {showMeasureButton
          ? measureEnabled && (
              <DistanceBadge
                items={measureItems}
                hint="Toca árboles o el mapa para fijar puntos"
                onClear={clearMeasurement}
                topInset={insets.top}
              />
            )
          : measureItems.length > 0 &&
            measureCapture &&
            measureItems[0].meters != null && (
              <DistanceBadge meters={measureItems[0].meters} compact topInset={0} />
            )}

        {showMeasureButton && (
          <MeasureToggleButton
            active={measureEnabled}
            onPress={() => toggleMeasure(measureContext)}
            style={measureButtonStyle}
          />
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
          // Solo aparece cuando el host lo define Y no hay controles de edición (modo prueba:
          // árbol real fuera de la sesión de evento) — comunica el porqué de la ausencia de botones.
          readOnlyHint={buildTreeEditControl() ? undefined : treeReadOnlyHint}
        />
      )}
    </View>
  );
}

export type { MapComponentProps, TreeLocation, CameraState };
