import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { View, Text, StyleProp, ViewStyle, useWindowDimensions } from 'react-native';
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
  MeasureMarkers,
  MeasureCenterMarker,
  MeasureHeadingCompass,
  MeasurePanel,
  MeasureToggleButton,
  useDeviceHeading,
} from '@components/MapMeasure';
import { MEASURE_SNAP_METERS } from '@config/measureStyle';
import type { MeasurePointInput } from '@store/index';
import {
  TREE_CODE_LABEL_MIN_ZOOM,
  TREE_CODE_LABEL_FILTER,
  TREE_CODE_LABEL_STYLE,
  TREE_CIRCLE_RADIUS,
  TREE_CIRCLE_STROKE_WIDTH,
} from './treeLayerStyles';
import MapLegend from '@components/MapLegend/MapLegend';
import MapUnavailableNotice from '@components/MapUnavailableNotice/MapUnavailableNotice';
import { isMapboxAvailable } from '@config/mapbox';
import { is3DMapStyle, isStandardSatelliteStyle } from '@utils/mapStyles';
import { MapComponentStyles as styles } from './MapComponentStyles';
import { MAP_FAB_SLOT, getMapFabColumnBoxStyle, getMapFabMetrics, useMapFabInsets } from './mapFabLayout';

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
  // Medición de distancia. `showMeasureButton` muestra el FAB de medir (solo mapas completos).
  showMeasureButton?: boolean;
  measureContext?: MeasureContext;
  // Override de posición del FAB de medir para evitar choques con otros controles
  // del host (p. ej. GeolocationButton/leyenda).
  measureButtonStyle?: StyleProp<ViewStyle>;
  /**
   * Distancia desde el borde superior del mapa hasta donde termina la barra superior del host.
   * El panel de medición se coloca debajo para no taparla. Sin definir: el inset superior seguro.
   */
  measureOverlayTop?: number;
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
  measureButtonStyle,
  measureOverlayTop,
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
  const mapRef = useRef<Mapbox.MapView>(null);
  const mapReadyOnceRef = useRef(false);
  const initialCenterSetRef = useRef(false);
  const onTreeCountChangeRef = useRef(onTreeCountChange);

  useEffect(() => {
    onTreeCountChangeRef.current = onTreeCountChange;
  }, [onTreeCountChange]);

  // --- Medición de distancia (dos fases: mira → marcadores) ---
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const fabInsets = useMapFabInsets();
  const fabMetrics = getMapFabMetrics(windowWidth, fabInsets);
  const {
    enabled: measureEnabled,
    referenceFixed: measureFixed,
    points: measurePoints,
    segments: measureSegments,
    linkFrom: measureLinkFrom,
    dragArmedId: measureDragArmedId,
  } = useMeasurement(measureContext);
  const toggleMeasure = useMeasureStore((s) => s.toggleMeasure);
  const fixReference = useMeasureStore((s) => s.fixReference);
  const addPoint = useMeasureStore((s) => s.addPoint);
  const updatePoint = useMeasureStore((s) => s.updatePoint);
  const setLinkFrom = useMeasureStore((s) => s.setLinkFrom);
  const connectPoints = useMeasureStore((s) => s.connectPoints);
  const unlinkPoint = useMeasureStore((s) => s.unlinkPoint);
  const removePoint = useMeasureStore((s) => s.removePoint);
  const removeMeasureGroup = useMeasureStore((s) => s.removeMeasureGroup);
  const toggleGroupLock = useMeasureStore((s) => s.toggleGroupLock);
  const armDrag = useMeasureStore((s) => s.armDrag);

  // Centro vivo de la cámara: lo que "Fijar" captura.
  const [measureCenter, setMeasureCenter] = useState<[number, number] | null>(
    initialCenter ?? null
  );
  const treePressGuardRef = useRef(0);
  const cameraThrottleRef = useRef(0);

  // Modo medición interactivo: solo en mapas completos con el FAB de medir activo (y con mapa: sin
  // token público de Mapbox no hay nada que medir).
  const measureInteractive = isMapboxAvailable && showMeasureButton && measureEnabled;

  // Con un punto "armado" para mover, se bloquean los gestos del mapa: el arrastre del pin no
  // debe competir con el desplazamiento del mapa.
  const measureMapLocked = measureInteractive && measureDragArmedId != null;

  // Dibuja las uniones de la medición solo en el modo interactivo (mapa completo activo).
  const showMeasureLayer = measureInteractive && measurePoints.length > 0;

  // Rumbo físico del dispositivo para la brújula global (activa mientras se mide).
  const deviceHeading = useDeviceHeading(measureInteractive);

  // "Fijar": congela el centro vivo de la cámara como punto de referencia. Desde aquí el
  // punto queda anclado al terreno (desplazar/rotar/zoom ya no lo mueve).
  const handleFixReference = useCallback(() => {
    if (measureCenter) fixReference({ coord: measureCenter, kind: 'free' });
  }, [measureCenter, fixReference]);

  // Resuelve la coordenada soltada por un pin: si cae dentro del snap de un árbol, se
  // engancha a él (kind 'tree'); si no, queda como punto libre en la coordenada soltada.
  const resolveMeasureDrop = useCallback(
    (coord: [number, number]): MeasurePointInput => {
      let nearestMeters = MEASURE_SNAP_METERS;
      let nearest: MeasurePointInput | null = null;
      for (const tree of trees) {
        const meters = haversineMeters(coord, [tree.lng, tree.lat]);
        if (meters <= nearestMeters) {
          nearestMeters = meters;
          nearest = { coord: [tree.lng, tree.lat], kind: 'tree', treeId: tree.id, code: tree.code };
        }
      }
      return nearest ?? { coord, kind: 'free' };
    },
    [trees]
  );

  const handleMarkerDragEnd = useCallback(
    (id: number, coord: [number, number]) => {
      treePressGuardRef.current = Date.now();
      updatePoint(id, resolveMeasureDrop(coord));
    },
    [updatePoint, resolveMeasureDrop]
  );

  // Toggle de unión: 1.er punto selecciona origen; 2.º une; repetir el mismo cancela.
  const handlePointLink = useCallback(
    (id: number) => {
      treePressGuardRef.current = Date.now();
      if (measureLinkFrom == null) setLinkFrom(id);
      else if (measureLinkFrom === id) setLinkFrom(null);
      else connectPoints(measureLinkFrom, id);
    },
    [measureLinkFrom, setLinkFrom, connectPoints]
  );

  // Semilla del centro al activar el modo si aún no hay lectura de cámara.
  useEffect(() => {
    if (measureEnabled && !measureCenter) {
      setMeasureCenter(initialCenter ?? null);
    }
  }, [measureEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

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

        // Modo medición: tocar un árbol en su coordenada exacta. En fase mira fija la
        // referencia; en fase marcadores agrega un punto nuevo, en vez de abrir el detalle.
        if (measureInteractive) {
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
            const input: MeasurePointInput = {
              coord,
              kind: 'tree',
              treeId: treeIdStr,
              code: tree?.code ?? feature?.properties?.code,
            };
            if (measureFixed) addPoint(input);
            else fixReference(input);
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
    [onTreePress, showTreeDetails, onTreeDetailOpened, measureInteractive, measureFixed, trees, addPoint, fixReference]
  );

  // Toque sobre el mapa vacío en modo medición: en fase marcadores agrega un punto libre.
  // En fase mira no fija nada (se usa "Fijar" o un árbol). El guard evita doble-disparo.
  const handleMapPress = useCallback(
    (e: any) => {
      if (!measureInteractive || !measureFixed) return;
      if (Date.now() - treePressGuardRef.current < 300) return;
      const coords = e?.geometry?.coordinates;
      if (
        Array.isArray(coords) &&
        Number.isFinite(coords[0]) &&
        Number.isFinite(coords[1])
      ) {
        addPoint({ coord: [Number(coords[0]), Number(coords[1])], kind: 'free' });
      }
    },
    [measureInteractive, measureFixed, addPoint]
  );

  // Long-press sobre el mapa en modo medición: arma para mover el pin más cercano (≤ ~40 px).
  const handleMapLongPress = useCallback(
    async (feature: any) => {
      if (!measureInteractive || !measureFixed || measurePoints.length === 0) return;
      const coord = feature?.geometry?.coordinates;
      if (!Array.isArray(coord)) return;
      try {
        const pressPt = await mapRef.current?.getPointInView([
          Number(coord[0]),
          Number(coord[1]),
        ]);
        if (!Array.isArray(pressPt)) return;
        let bestId: number | null = null;
        let bestDist = 40;
        for (const p of measurePoints) {
          if (p.locked) continue;
          const pt = await mapRef.current?.getPointInView(p.coord);
          if (!Array.isArray(pt)) continue;
          const d = Math.hypot(Number(pt[0]) - Number(pressPt[0]), Number(pt[1]) - Number(pressPt[1]));
          if (d < bestDist) {
            bestDist = d;
            bestId = p.id;
          }
        }
        if (bestId != null) armDrag(bestId);
      } catch {
        // getPointInView puede fallar en transiciones; sin efecto.
      }
    },
    [measureInteractive, measureFixed, measurePoints, armDrag]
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

        {/* Sin token público de Mapbox no se monta el MapView: el SDK nativo cerraría la app. */}
        {layoutReady && !isMapboxAvailable && <MapUnavailableNotice />}

        {layoutReady && isMapboxAvailable && (
          <Mapbox.MapView
            ref={mapRef}
            style={styles.map}
            styleURL={mapStyle}
            scrollEnabled={scrollEnabled && !measureMapLocked}
            zoomEnabled={zoomEnabled}
            rotateEnabled={rotateEnabled}
            pitchEnabled={pitchEnabled ?? is3DStyle}
            logoEnabled={false}
            attributionEnabled={false}
            onMapIdle={handleMapIdle}
            onPress={showMeasureButton ? handleMapPress : undefined}
            onLongPress={measureInteractive ? handleMapLongPress : undefined}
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
                points={measurePoints}
                segments={measureSegments}
                slotProps={overlaySlotProps}
                showLabels
              />
            )}

            {measureInteractive && measurePoints.length > 0 && (
              <MeasureMarkers
                points={measurePoints}
                linkFrom={measureLinkFrom}
                armedId={measureDragArmedId}
                onSelect={handlePointLink}
                onDragEnd={handleMarkerDragEnd}
              />
            )}
          </Mapbox.MapView>
        )}

        {/* Leyenda abajo-izquierda, a la altura del primer FAB (incluye el margen del sistema que
            provea el host): la derecha es la columna de FAB. Se oculta al medir para dejar libre el
            mapa bajo el pin y los marcadores. */}
        {isMapboxAvailable && showLegend && !measureInteractive && (
          <MapLegend
            containerStyle={{
              left: fabMetrics.left,
              right: undefined,
              bottom: fabMetrics.bottom,
              alignItems: 'flex-start',
            }}
          />
        )}

        {/* Brújula de rumbo del dispositivo: en la columna de FAB, sobre el botón de medir, para
            que no choque con el panel ni con los controles superiores del host. */}
        {measureInteractive && (
          <View
            style={[getMapFabColumnBoxStyle(MAP_FAB_SLOT.measureCompass, windowWidth, fabInsets), { zIndex: 20 }]}
            pointerEvents="none"
          >
            <MeasureHeadingCompass heading={deviceHeading} />
          </View>
        )}

        {/* Fase mira: pin central; su punta marca lo que "Fijar" captura. */}
        {measureInteractive && !measureFixed && <MeasureCenterMarker />}

        {measureInteractive && (
          <MeasurePanel
            referenceFixed={measureFixed}
            points={measurePoints}
            segments={measureSegments}
            linkFrom={measureLinkFrom}
            onLink={handlePointLink}
            onUnlinkPoint={unlinkPoint}
            onRemovePoint={removePoint}
            onFixReference={handleFixReference}
            onRemoveGroup={removeMeasureGroup}
            onToggleGroupLock={toggleGroupLock}
            onArmDrag={armDrag}
            topInset={measureOverlayTop ?? insets.top}
          />
        )}

        {isMapboxAvailable && showMeasureButton && (
          <MeasureToggleButton
            active={measureEnabled}
            onPress={() => toggleMeasure(measureContext)}
            style={measureButtonStyle}
          />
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
