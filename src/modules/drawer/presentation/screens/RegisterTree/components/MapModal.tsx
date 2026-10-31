import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import type { FeatureCollection } from 'geojson';
import { View, TouchableOpacity, Text, StyleSheet, Platform, Alert, Modal } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Mapbox from '@rnmapbox/maps';
import { colors, spacing, globalTextStyles, shadows, borderRadius } from '@styles/theme';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import { OFFLINE_MAP_CONFIG } from '@utils/offlineMapService';
import { isSatelliteStyle as isSatelliteMapStyle, isStandardSatelliteStyle } from '@utils/mapStyles';
import {
  getCurrentTenantMapConfig,
  getUnresolvedTenantMapConfig,
  syncTenantBoundaryFromApi,
  TENANT_BOUNDARY_LAYER_STYLES,
} from '@utils/tenantMapConfig';
import { isPointInsideBoundary, isValidLngLat } from '@utils/geoBoundaryUtils';
import { getRegisterMapTreeLocations } from '../data/registerMapTreeLocationService';
import { useMapStore, CameraState, useMeasureStore, useMeasurement } from '@store/index';
import { haversineMeters } from '@utils/distanceUtils';
import {
  MeasureLayer,
  MeasureMarkers,
  MeasureHeadingCompass,
  MeasurePanel,
  MeasureToggleButton,
  useDeviceHeading,
} from '@components/MapMeasure';
import { MEASURE_SNAP_METERS } from '@config/measureStyle';
import type { MeasurePointInput } from '@store/index';
import { TREE_CIRCLE_RADIUS, TREE_CIRCLE_STROKE_WIDTH } from '@components/MapComponent/treeLayerStyles';
import MapUnavailableNotice from '@components/MapUnavailableNotice/MapUnavailableNotice';
import { isMapboxAvailable } from '@config/mapbox';
import { canConfirmLocation } from '../data/mapLessLocationPolicy';

interface MapModalProps {
  visible: boolean;
  onClose: () => void;
  selectedLocation?: [number, number] | null;
  onConfirm: (location: [number, number]) => void | Promise<void>;
  form?: any;
}

export default function MapModal({
  visible, onClose, selectedLocation, onConfirm
}: MapModalProps) {
  const insets = useSafeAreaInsets();
  const { inventoryCameraState, setInventoryCameraState } = useMapStore();
  const mapRef = useRef<Mapbox.MapView>(null);
  const cameraRef = useRef<Mapbox.Camera>(null);
  const [currentCenter, setCurrentCenter] = useState<[number, number] | undefined>(selectedLocation || undefined);
  const [gpsFixTaken, setGpsFixTaken] = useState(false);
  const [mapTreesGeoJSON, setMapTreesGeoJSON] = useState<FeatureCollection | null>(null);
  const [tenantMapConfig, setTenantMapConfig] = useState(getUnresolvedTenantMapConfig());
  const [isBoundaryValidationReady, setIsBoundaryValidationReady] = useState(false);
  const isMapReadyRef = useRef(false);
  const initialCenterRef = useRef<[number, number] | undefined>(selectedLocation || undefined);
  const initialCameraStateRef = useRef<CameraState | null>(inventoryCameraState ?? null);
  const latestCameraStateRef = useRef<CameraState | null>(inventoryCameraState ?? null);
  const [everOpened, setEverOpened] = useState(false);

  useEffect(() => {
    if (visible && !everOpened) setEverOpened(true);
  }, [visible, everOpened]);

  const defaultCenter: [number, number] = tenantMapConfig.center;

  // --- Medición v2 (dos fases: mira → marcadores). La mira es el propio indicador central
  // del modal; "Fijar" captura el centro vivo (la ubicación pendiente del pin). ---
  const {
    enabled: measureEnabled,
    referenceFixed: measureFixed,
    points: measurePoints,
    segments: measureSegments,
    linkFrom: measureLinkFrom,
    dragArmedId: measureDragArmedId,
  } = useMeasurement('register');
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
  const treePressGuardRef = useRef(0);

  // "Fijar": congela el centro vivo como punto de referencia (queda anclado al terreno).
  const handleFixReference = useCallback(() => {
    if (currentCenter) fixReference({ coord: currentCenter, kind: 'free' });
  }, [currentCenter, fixReference]);

  // Con un punto armado para mover, se bloquean los gestos del mapa (arrastre vs desplazamiento).
  const measureMapLocked = measureEnabled && measureDragArmedId != null;
  // Rumbo físico del dispositivo para la brújula (activa mientras se mide con el modal abierto).
  const deviceHeading = useDeviceHeading(visible && measureEnabled);

  // Snap del arrastre a un árbol cercano usando las features del mapa del modal.
  const resolveMeasureDrop = useCallback(
    (coord: [number, number]): MeasurePointInput => {
      let nearestMeters = MEASURE_SNAP_METERS;
      let nearest: MeasurePointInput | null = null;
      for (const feature of mapTreesGeoJSON?.features ?? []) {
        const c = (feature.geometry as any)?.coordinates;
        if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
        const treeCoord: [number, number] = [Number(c[0]), Number(c[1])];
        const meters = haversineMeters(coord, treeCoord);
        if (meters <= nearestMeters) {
          nearestMeters = meters;
          nearest = {
            coord: treeCoord,
            kind: 'tree',
            treeId: String(feature.properties?.id ?? ''),
            code: feature.properties?.code,
          };
        }
      }
      return nearest ?? { coord, kind: 'free' };
    },
    [mapTreesGeoJSON]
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

  const handleMeasureMapPress = useCallback(
    (e: any) => {
      // Fase mira: el mapa vacío no fija nada (se usa "Fijar" o un árbol).
      if (!measureEnabled || !measureFixed) return;
      if (Date.now() - treePressGuardRef.current < 300) return;
      const coords = e?.geometry?.coordinates;
      if (Array.isArray(coords) && Number.isFinite(coords[0]) && Number.isFinite(coords[1])) {
        addPoint({ coord: [Number(coords[0]), Number(coords[1])], kind: 'free' });
      }
    },
    [measureEnabled, measureFixed, addPoint]
  );

  // Long-press sobre el mapa: arma para mover el pin de medición más cercano (≤ ~40 px).
  const handleMeasureMapLongPress = useCallback(
    async (feature: any) => {
      if (!measureEnabled || !measureFixed || measurePoints.length === 0) return;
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
    [measureEnabled, measureFixed, measurePoints, armDrag]
  );

  const handleMeasureTreePress = useCallback(
    (e: any) => {
      if (!measureEnabled) return;
      if (Date.now() - treePressGuardRef.current < 300) return;
      const feature = e?.features?.[0];
      const coords = feature?.geometry?.coordinates;
      if (Array.isArray(coords) && Number.isFinite(coords[0]) && Number.isFinite(coords[1])) {
        const input: MeasurePointInput = {
          coord: [Number(coords[0]), Number(coords[1])],
          kind: 'tree',
          treeId: String(feature?.properties?.id ?? ''),
          code: feature?.properties?.code,
        };
        // Fase mira: el primer árbol fija la referencia; luego cada árbol agrega un punto.
        if (measureFixed) addPoint(input);
        else fixReference(input);
        treePressGuardRef.current = Date.now();
      }
    },
    [measureEnabled, measureFixed, addPoint, fixReference]
  );

  useEffect(() => {
    if (!visible) return;

    let mounted = true;
    setIsBoundaryValidationReady(false);
    setTenantMapConfig(getUnresolvedTenantMapConfig());

    (async () => {
      const config = await getCurrentTenantMapConfig({ allowDefaultFallback: false });
      if (!mounted) return;
      let resolvedConfig = config;
      if (!config.boundaryGeoJson && config.tenantId) {
        const boundaryFromApi = await syncTenantBoundaryFromApi(config.tenantId, {
          requireAreaBoundary: true,
        });
        if (!mounted) return;
        if (boundaryFromApi) {
          resolvedConfig = {
            ...config,
            boundaryGeoJson: boundaryFromApi,
          };
        }
      }

      if (!resolvedConfig.tenantId) {
        resolvedConfig = {
          ...resolvedConfig,
          boundaryGeoJson: null,
        };
      }

      setTenantMapConfig(resolvedConfig);
      setIsBoundaryValidationReady(true);

      if (!selectedLocation) {
        const fallbackCenter =
          inventoryCameraState?.center || resolvedConfig.center;
        setCurrentCenter(fallbackCenter);
        initialCenterRef.current = fallbackCenter;
      }
    })().catch((error) => {
      console.warn('[MapModal] Failed to load tenant map config:', error);
      if (mounted) {
        setTenantMapConfig((prev) => ({ ...prev, tenantId: null, boundaryGeoJson: null }));
        setIsBoundaryValidationReady(true);
      }
    });

    return () => {
      mounted = false;
    };
  }, [visible, selectedLocation, inventoryCameraState?.center]);

  useEffect(() => {
    if (!selectedLocation) return;
    setCurrentCenter(selectedLocation);
    initialCenterRef.current = selectedLocation;
    const zoomLevel = latestCameraStateRef.current?.zoom ?? inventoryCameraState?.zoom ?? 18;
    const pitchValue = latestCameraStateRef.current?.pitch ?? inventoryCameraState?.pitch ?? 0;
    const bearingValue = latestCameraStateRef.current?.bearing ?? inventoryCameraState?.bearing ?? 0;
    if (isMapReadyRef.current && cameraRef.current) {
      cameraRef.current.setCamera({
        centerCoordinate: selectedLocation,
        zoomLevel,
        pitch: pitchValue,
        heading: bearingValue,
        animationMode: 'easeTo',
        animationDuration: 600,
      });
    }
  }, [selectedLocation]);

  useEffect(() => {
    if (visible) setGpsFixTaken(false);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;

    const targetCenter =
      selectedLocation ||
      currentCenter ||
      inventoryCameraState?.center ||
      defaultCenter;

    setCurrentCenter(targetCenter);
    initialCenterRef.current = targetCenter;
    const snapshotCameraState: CameraState = {
      center: targetCenter,
      zoom: inventoryCameraState?.zoom ?? (selectedLocation ? 18 : 14),
      pitch: inventoryCameraState?.pitch ?? 0,
      bearing: inventoryCameraState?.bearing ?? 0,
    };
    initialCameraStateRef.current = snapshotCameraState;
    latestCameraStateRef.current = snapshotCameraState;

    if (isMapReadyRef.current && cameraRef.current) {
      cameraRef.current.setCamera({
        centerCoordinate: targetCenter,
        zoomLevel: snapshotCameraState.zoom,
        pitch: snapshotCameraState.pitch,
        heading: snapshotCameraState.bearing,
        animationMode: 'moveTo',
        animationDuration: 0,
      });
    }
  }, [visible, selectedLocation, defaultCenter, inventoryCameraState?.zoom, inventoryCameraState?.pitch, inventoryCameraState?.bearing]);

  useEffect(() => {
    if (!visible) return;

    let mounted = true;
    const tenantId = tenantMapConfig.tenantId ?? undefined;
    getRegisterMapTreeLocations(tenantId).then((trees) => {
      if (!mounted) return;

      const features: GeoJSON.Feature[] = trees
        .map((tree) => ({
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [Number(tree.lng), Number(tree.lat)],
          },
          properties: {
            id: tree.id,
            code: tree.code,
            verified: tree.treeVerified,
            isNewRegistration: !!tree.isNewRegistration,
            isLocalDraft: !!(tree as any).isLocalDraft,
            source: (tree as any).source,
          },
        }));
      setMapTreesGeoJSON({ type: 'FeatureCollection' as const, features });
    }).catch(() => {
      if (mounted) {
        setMapTreesGeoJSON({ type: 'FeatureCollection' as const, features: [] });
      }
    });

    return () => {
      mounted = false;
    };
  }, [visible, tenantMapConfig.tenantId]);

  const getFreshMapCenter = useCallback(async (): Promise<[number, number] | undefined> => {
    try {
      const center = await mapRef.current?.getCenter();
      if (
        Array.isArray(center) &&
        center.length >= 2 &&
        Number.isFinite(center[0]) &&
        Number.isFinite(center[1])
      ) {
        return [Number(center[0]), Number(center[1])];
      }
    } catch (error) {
      console.warn('[MapModal] Failed to read map center:', error);
    }

    return currentCenter || selectedLocation || defaultCenter;
  }, [currentCenter, selectedLocation, defaultCenter]);

  const handleConfirm = async () => {
    if (!isBoundaryValidationReady) {
      Alert.alert(
        'Validando límites',
        'Espera un momento mientras se cargan los límites permitidos para el registro.'
      );
      return;
    }

    if (!tenantMapConfig.tenantId) {
      Alert.alert(
        'Tenant no disponible',
        'No hay un tenant activo válido para validar la ubicación.'
      );
      return;
    }

    if (!tenantMapConfig.boundaryGeoJson) {
      Alert.alert(
        'Límites no disponibles',
        'No se pudo validar la ubicación porque el tenant activo no tiene un boundary_geojson poligonal configurado.'
      );
      return;
    }

    const centerToValidate = await getFreshMapCenter();
    if (!centerToValidate || !isValidLngLat(centerToValidate)) {
      Alert.alert(
        'Coordenadas inválidas',
        'La ubicación seleccionada no tiene coordenadas válidas.'
      );
      return;
    }

    if (__DEV__) {
      console.log('[MapModal] Boundary validation payload', {
        tenantId: tenantMapConfig.tenantId,
        tenantSlug: tenantMapConfig.tenantSlug,
        point: centerToValidate,
        boundaryType: (tenantMapConfig.boundaryGeoJson as any)?.type ?? typeof tenantMapConfig.boundaryGeoJson,
        featureCount: Array.isArray((tenantMapConfig.boundaryGeoJson as any)?.features)
          ? (tenantMapConfig.boundaryGeoJson as any).features.length
          : undefined,
      });
    }

    if (!isPointInsideBoundary(centerToValidate, tenantMapConfig.boundaryGeoJson)) {
      Alert.alert(
        'Ubicación fuera de límite',
        'Solo puedes capturar coordenadas dentro del boundary_geojson.'
      );
      return;
    }

    const limitedCenter: [number, number] = [
      parseFloat(centerToValidate[0].toFixed(6)),
      parseFloat(centerToValidate[1].toFixed(6))
    ];
    setInventoryCameraState({
      center: limitedCenter,
      zoom: latestCameraStateRef.current?.zoom ?? inventoryCameraState?.zoom ?? (selectedLocation ? 18 : 14),
      pitch: latestCameraStateRef.current?.pitch ?? inventoryCameraState?.pitch ?? 0,
      bearing: latestCameraStateRef.current?.bearing ?? inventoryCameraState?.bearing ?? 0,
    });
    await onConfirm(limitedCenter);
  };

  const extractCenter = useCallback((event: any): [number, number] | undefined => {
    const candidates = [
      event?.properties?.center,
      event?.geometry?.coordinates,
      event?.payload?.center,
      event?.payload?.centerCoordinate,
    ];

    for (const candidate of candidates) {
      if (
        Array.isArray(candidate) &&
        candidate.length >= 2 &&
        Number.isFinite(candidate[0]) &&
        Number.isFinite(candidate[1])
      ) {
        return [Number(candidate[0]), Number(candidate[1])];
      }
    }

    return undefined;
  }, []);

  const extractCameraState = useCallback((event: any): CameraState | undefined => {
    const center = extractCenter(event);

    const zoomCandidates = [
      event?.properties?.zoom,
      event?.zoom,
      event?.payload?.zoom,
      event?.payload?.zoomLevel,
    ];
    const pitchCandidates = [
      event?.properties?.pitch,
      event?.pitch,
      event?.payload?.pitch,
    ];
    const bearingCandidates = [
      event?.properties?.heading,
      event?.properties?.bearing,
      event?.heading,
      event?.bearing,
      event?.payload?.heading,
      event?.payload?.bearing,
    ];

    const zoom = zoomCandidates.find((value) => typeof value === 'number');
    const pitch = pitchCandidates.find((value) => typeof value === 'number');
    const bearing = bearingCandidates.find((value) => typeof value === 'number');

    if (!center || typeof zoom !== 'number') return undefined;

    return {
      center,
      zoom,
      pitch: typeof pitch === 'number' ? pitch : 0,
      bearing: typeof bearing === 'number' ? bearing : 0,
    };
  }, [extractCenter]);

  const handleMapIdle = useCallback((event: any) => {
    isMapReadyRef.current = true;
    const center = extractCenter(event);
    if (center) setCurrentCenter(center);
    const nextCameraState = extractCameraState(event);
    if (nextCameraState) {
      latestCameraStateRef.current = nextCameraState;
    }
  }, [extractCenter, extractCameraState]);

  const handleCameraChanged = useCallback((event: any) => {
    const center = extractCenter(event);
    if (center) setCurrentCenter(center);
    const nextCameraState = extractCameraState(event);
    if (nextCameraState) {
      latestCameraStateRef.current = nextCameraState;
    }
  }, [extractCenter, extractCameraState]);

  const handleGeolocation = (userLocation: [number, number]) => {
    setGpsFixTaken(true);
    setCurrentCenter(userLocation);
    const nextZoom = latestCameraStateRef.current?.zoom ?? inventoryCameraState?.zoom ?? 18;
    const nextPitch = latestCameraStateRef.current?.pitch ?? inventoryCameraState?.pitch ?? 0;
    const nextBearing = latestCameraStateRef.current?.bearing ?? inventoryCameraState?.bearing ?? 0;

    cameraRef.current?.setCamera({
      centerCoordinate: userLocation,
      zoomLevel: nextZoom,
      pitch: nextPitch,
      heading: nextBearing,
      animationMode: 'flyTo',
      animationDuration: 1000,
    });

    const nextCameraState: CameraState = {
      center: userLocation,
      zoom: nextZoom,
      pitch: nextPitch,
      bearing: nextBearing,
    };
    latestCameraStateRef.current = nextCameraState;
  };

  const handleClose = useCallback(() => {
    if (latestCameraStateRef.current) {
      setInventoryCameraState(latestCameraStateRef.current);
    }
    onClose();
  }, [onClose, setInventoryCameraState]);

  const formatCoordinate = (coord: number) => coord.toFixed(6);
  const isConfirmEnabled = canConfirmLocation({
    mapAvailable: isMapboxAvailable,
    gpsFixTaken,
    hasSelectedLocation: Boolean(selectedLocation),
  });

  const isOutsideBoundary = useMemo(() => {
    if (!currentCenter) return false;
    if (!tenantMapConfig.boundaryGeoJson) return false;
    return !isPointInsideBoundary(currentCenter, tenantMapConfig.boundaryGeoJson);
  }, [currentCenter, tenantMapConfig.boundaryGeoJson]);

  const isSatelliteStyle = useMemo(() => {
    return isSatelliteMapStyle(OFFLINE_MAP_CONFIG.STYLE_URL);
  }, []);

  const overlaySlotProps = useMemo(
    () => (isStandardSatelliteStyle(OFFLINE_MAP_CONFIG.STYLE_URL) ? ({ slot: 'top' as const } as any) : undefined),
    []
  );

  const tenantBoundaryLineStyle = useMemo(
    () => ({
      ...TENANT_BOUNDARY_LAYER_STYLES.line,
      lineColor: isSatelliteStyle ? '#FFD60A' : TENANT_BOUNDARY_LAYER_STYLES.line.lineColor,
    }),
    [isSatelliteStyle]
  );

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.wrapper}>
        <View style={styles.container}>
        {/* Sin token público de Mapbox no se monta el MapView (el SDK nativo cerraría la app): el
            aviso queda bajo los botones superiores y la ubicación se toma con el GPS. */}
        {everOpened && !isMapboxAvailable && (
          <MapUnavailableNotice
            style={[styles.mapUnavailableNotice, { paddingTop: insets.top + spacing['4xl'] + spacing.lg }]}
          />
        )}

        {/* Full Screen Map — solo se monta tras la primera apertura */}
        {everOpened && isMapboxAvailable && <Mapbox.MapView
          ref={mapRef}
          style={styles.map}
          styleURL={OFFLINE_MAP_CONFIG.STYLE_URL}
          onMapIdle={handleMapIdle}
          onCameraChanged={handleCameraChanged}
          scrollEnabled={!measureMapLocked}
          onPress={handleMeasureMapPress}
          onLongPress={measureEnabled ? handleMeasureMapLongPress : undefined}
          logoEnabled={false}
          attributionEnabled={false}
          scaleBarEnabled={false}
        >
          <Mapbox.Camera
            ref={cameraRef}
            zoomLevel={initialCameraStateRef.current?.zoom ?? (initialCenterRef.current ? 18 : 14)}
            centerCoordinate={initialCameraStateRef.current?.center || initialCenterRef.current || defaultCenter}
            pitch={initialCameraStateRef.current?.pitch ?? 0}
            heading={initialCameraStateRef.current?.bearing ?? 0}
            animationMode="moveTo"
            animationDuration={0}
            minZoomLevel={OFFLINE_MAP_CONFIG.OFFLINE_MIN_ZOOM}
            maxZoomLevel={OFFLINE_MAP_CONFIG.OFFLINE_MAX_ZOOM}
          />

          {tenantMapConfig.boundaryGeoJson && (
            <Mapbox.ShapeSource id="tenant-boundary-modal" shape={tenantMapConfig.boundaryGeoJson as any}>
              <Mapbox.FillLayer
                id="tenantBoundaryFillModal"
                {...overlaySlotProps}
                style={TENANT_BOUNDARY_LAYER_STYLES.fill}
              />
              <Mapbox.LineLayer
                id="tenantBoundaryLineModal"
                {...overlaySlotProps}
                style={tenantBoundaryLineStyle}
              />
              <Mapbox.SymbolLayer
                id="tenantBoundaryLabelsModal"
                {...overlaySlotProps}
                style={TENANT_BOUNDARY_LAYER_STYLES.label}
              />
            </Mapbox.ShapeSource>
          )}

          {mapTreesGeoJSON && mapTreesGeoJSON.features.length > 0 && (
            <Mapbox.ShapeSource
              id="register-trees-modal"
              shape={mapTreesGeoJSON}
              onPress={handleMeasureTreePress}
            >
              <Mapbox.CircleLayer
                id="registerTreesCircleModal"
                {...overlaySlotProps}
                style={{
                  // Mismo crecimiento por zoom que el mapa principal (treeLayerStyles): aquí importa
                  // más todavía, porque colocar el pin se hace con el mapa muy acercado.
                  circleRadius: TREE_CIRCLE_RADIUS,
                  circleColor: [
                    'case',
                    ['==', ['get', 'isNewRegistration'], true],
                    colors.status.warning,
                    ['==', ['get', 'isLocalDraft'], true],
                    colors.pointsMap.localDraft,
                    ['==', ['get', 'verified'], true],
                    colors.pointsMap.verified,
                    colors.pointsMap.unverified,
                  ] as any,
                  circleStrokeWidth: TREE_CIRCLE_STROKE_WIDTH,
                  circleStrokeColor: [
                    'case',
                    ['==', ['get', 'isNewRegistration'], true],
                    colors.primary.dark,
                    ['==', ['get', 'isLocalDraft'], true],
                    colors.primary.dark,
                    colors.pointsMap.circleStroke,
                  ] as any,
                }}
              />
            </Mapbox.ShapeSource>
          )}

          {measureEnabled && measurePoints.length > 0 && (
            <MeasureLayer
              points={measurePoints}
              segments={measureSegments}
              slotProps={overlaySlotProps}
              idPrefix="measure-modal"
              showLabels
            />
          )}

          {measureEnabled && measurePoints.length > 0 && (
            <MeasureMarkers
              points={measurePoints}
              linkFrom={measureLinkFrom}
              armedId={measureDragArmedId}
              idPrefix="measure-modal-marker"
              onSelect={handlePointLink}
              onDragEnd={handleMarkerDragEnd}
            />
          )}
        </Mapbox.MapView>}

        {/* --- Panel de medición (top-center, debajo del botón atrás) --- */}
        {everOpened && measureEnabled && (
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
            topInset={insets.top + spacing['3xl']}
          />
        )}

        {/* Brújula del dispositivo mientras se mide. */}
        {everOpened && measureEnabled && (
          <View
            style={{
              position: 'absolute',
              top: insets.top + spacing.md,
              right: spacing.md + 52,
              zIndex: 20,
              alignItems: 'center',
            }}
          >
            <MeasureHeadingCompass heading={deviceHeading} />
          </View>
        )}

        {/* --- FAB Medir distancia (arriba-izquierda, bajo el botón atrás; el
                bottom-sheet ocupa todo el borde inferior) --- */}
        {everOpened && isMapboxAvailable && (
          <MeasureToggleButton
            active={measureEnabled}
            onPress={() => toggleMeasure('register')}
            style={{ top: insets.top + spacing['4xl'] + spacing.lg, left: spacing.lg, bottom: undefined, right: undefined }}
          />
        )}

        {/* --- Floating Back Button --- */}
        <SafeAreaView style={styles.headerContainer} pointerEvents="box-none">
          <TouchableOpacity
            onPress={handleClose}
            style={styles.backButton}
            activeOpacity={0.8}
          >
            <MaterialIcons name="arrow-back" size={22} color={colors.primary.white} />
          </TouchableOpacity>
        </SafeAreaView>

        {/* --- Center Target Indicator (solo sobre el mapa) --- */}
        {isMapboxAvailable && (
          <View style={styles.centerTargetContainer} pointerEvents="none">
            <View style={styles.crosshairVertical} />
            <View style={styles.crosshairHorizontal} />
            <View style={styles.targetRing} />
            <View style={styles.targetDot} />
          </View>
        )}

        {/* --- Bottom Action Panel --- */}
        <View style={styles.bottomSheetContainer} pointerEvents="box-none">

          {/* Coordinate Info & Confirm Button */}
          <View style={[styles.panelContent, { paddingBottom: Math.max(spacing.lg, insets.bottom) }]}>
            <View style={styles.dragHandle} />

            {/* Instruction message */}
            <View style={styles.instructionRow}>
              <MaterialIcons name="touch-app" size={18} color={colors.primary.green} />
              <Text style={styles.instructionText}>
                {isMapboxAvailable ? 'Mueve el mapa para ajustar la Ubicación.' : 'Usa el GPS para fijar la ubicación.'}
              </Text>
            </View>

            {isOutsideBoundary && (
              <View style={styles.boundaryAlertRow}>
                <MaterialIcons name="warning-amber" size={18} color="#FFD166" />
                <Text style={styles.boundaryAlertText}>
                  Estás capturando fuera del límite del área.
                </Text>
              </View>
            )}

            {/* Coordinates + GPS Row */}
            <View style={styles.coordGpsRow}>
              <View style={styles.coordsContainer}>
                <View style={styles.infoRow}>
                  <View style={styles.coordBlock}>
                    <Text style={styles.coordLabel}>LATITUD</Text>
                    <Text style={styles.coordValue}>
                      {currentCenter && isConfirmEnabled ? formatCoordinate(currentCenter[1]) : '...'}
                    </Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.coordBlock}>
                    <Text style={styles.coordLabel}>LONGITUD</Text>
                    <Text style={styles.coordValue}>
                      {currentCenter && isConfirmEnabled ? formatCoordinate(currentCenter[0]) : '...'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* GPS Button */}
              <View style={styles.gpsButtonContainer}>
                <GeolocationButton
                  onLocationReceived={handleGeolocation}
                  style={{ position: 'relative', bottom: 'auto', right: 'auto' }}
                  buttonStyle={styles.gpsButton}
                  iconColor={colors.primary.dark}
                />
                <Text style={styles.gpsLabel}>Usar GPS</Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={handleConfirm}
              disabled={!isConfirmEnabled}
              style={[styles.confirmButton, !isConfirmEnabled && styles.confirmButtonDisabled]}
              activeOpacity={0.8}
            >
              <MaterialIcons name="check-circle" size={22} color={colors.primary.dark} />
              <Text style={styles.confirmButtonText}>Confirmar Ubicación</Text>
            </TouchableOpacity>
          </View>
        </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
  },
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  map: {
    flex: 1,
  },
  // Sin mapa: el aviso arriba, libre del panel inferior.
  mapUnavailableNotice: {
    justifyContent: 'flex-start',
  },

  // Header
  headerContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    zIndex: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.primary.medium,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Center Target
  centerTargetContainer: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  targetRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#fff',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  targetDot: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary.green,
    borderWidth: 1,
    borderColor: '#fff',
  },
  crosshairVertical: {
    position: 'absolute',
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
  crosshairHorizontal: {
    position: 'absolute',
    width: 24,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },

  // Bottom Sheet
  bottomSheetContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'flex-end',
    zIndex: 10,
  },
  panelContent: {
    backgroundColor: colors.primary.medium,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: spacing.md,
    ...shadows.lg,
    borderTopWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.15)',
  },
  dragHandle: {
    width: 32,
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  instructionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: spacing.md,
  },
  instructionText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
    fontWeight: '500',
  },
  boundaryAlertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 59, 48, 0.2)',
    borderColor: 'rgba(255, 59, 48, 0.7)',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  boundaryAlertText: {
    flex: 1,
    color: '#FFE5E0',
    fontSize: 12,
    fontWeight: '600',
  },
  coordGpsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
  },
  coordsContainer: {
    flex: 1,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  coordBlock: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginHorizontal: spacing.sm,
  },
  coordLabel: {
    ...globalTextStyles.caption,
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 4,
    fontSize: 9,
    letterSpacing: 1.5,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  coordValue: {
    ...globalTextStyles.bodyMedium,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: colors.text.white,
    fontWeight: '600',
    fontSize: 15,
  },
  gpsButtonContainer: {
    marginLeft: spacing.md,
    alignItems: 'center',
  },
  gpsLabel: {
    color: colors.primary.green,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    marginTop: 4,
    textTransform: 'uppercase',
  },
  gpsButton: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: colors.primary.green,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.md,
  },
  confirmButtonDisabled: {
    opacity: 0.5,
  },
  confirmButton: {
    backgroundColor: colors.primary.green,
    borderRadius: 13,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
    ...shadows.sm,
  },
  confirmButtonText: {
    ...globalTextStyles.button,
    color: colors.primary.dark,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
