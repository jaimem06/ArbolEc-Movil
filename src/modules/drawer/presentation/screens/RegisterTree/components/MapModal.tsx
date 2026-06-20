import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import type { FeatureCollection } from 'geojson';
import { View, TouchableOpacity, Text, StyleSheet, Platform, Alert, Modal } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import MapboxGL from '@rnmapbox/maps';
import { colors, spacing, globalTextStyles, shadows, borderRadius } from '@styles/theme';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import { OFFLINE_MAP_CONFIG } from '@utils/offlineMapService';
import {
  isSatelliteStyle as isSatelliteMapStyle,
  isStandardSatelliteStyle,
} from '@utils/mapStyles';
import {
  getCurrentTenantMapConfig,
  getUnresolvedTenantMapConfig,
  syncTenantBoundaryFromApi,
  TENANT_BOUNDARY_LAYER_STYLES,
} from '@utils/tenantMapConfig';
import { isPointInsideBoundary, isValidLngLat } from '@utils/geoBoundaryUtils';
import { getRegisterMapTreeLocations } from '../data/registerMapTreeLocationService';
import { useMapStore, CameraState } from '@store/index';
import MapLegend from '@components/MapLegend/MapLegend';
import {
  TREE_CODE_LABEL_FILTER,
  TREE_CODE_LABEL_MIN_ZOOM,
  TREE_CODE_LABEL_STYLE,
  TREE_FIXED_CIRCLE_VIEWPORT_STYLE,
  TREE_HIGH_ZOOM_FILTERS,
  TREE_HIGH_ZOOM_STYLE_BY_KIND,
} from '@components/MapComponent/treeLayerStyles';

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
  const mapRef = useRef<MapboxGL.MapView>(null);
  const cameraRef = useRef<MapboxGL.Camera>(null);
  const [currentCenter, setCurrentCenter] = useState<[number, number] | undefined>(selectedLocation || undefined);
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
            estadoRegistro: (tree as any).estadoRegistro ?? null,
            correccionAplicada: !!(tree as any).correccionAplicada,
            isRegisterDraft: !!(tree as any).isRegisterDraft,
            isLastFinished: !!(tree as any).isLastFinished,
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

  const isOutsideBoundary = useMemo(() => {
    if (!currentCenter) return false;
    if (!tenantMapConfig.boundaryGeoJson) return false;
    return !isPointInsideBoundary(currentCenter, tenantMapConfig.boundaryGeoJson);
  }, [currentCenter, tenantMapConfig.boundaryGeoJson]);

  const isSatelliteStyle = useMemo(() => {
    const style = OFFLINE_MAP_CONFIG.STYLE_URL;
    return isSatelliteMapStyle(style);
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

  const registerTreePointStyles = useMemo(() => {
    const baseStyle = {
      circleRadius: [
        'case',
        ['==', ['get', 'isLastFinished'], true],
        7,
        ['==', ['get', 'isRegisterDraft'], true],
        6,
        4,
      ] as any,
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
        // Fallback por verificación si no llega estado.
        ['==', ['get', 'verified'], true],
        colors.treeMarkers.verified,
        colors.treeMarkers.unverified,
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
  }, []);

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
        {/* Full Screen Map — solo se monta tras la primera apertura */}
        {everOpened && <MapboxGL.MapView
          ref={mapRef}
          style={styles.map}
          styleURL={OFFLINE_MAP_CONFIG.STYLE_URL}
          onMapIdle={handleMapIdle}
          onCameraChanged={handleCameraChanged}
          logoEnabled={false}
          attributionEnabled={false}
          scaleBarEnabled={false}
        >
          <MapboxGL.Camera
            ref={cameraRef}
            zoomLevel={initialCameraStateRef.current?.zoom ?? (initialCenterRef.current ? 18 : 14)}
            centerCoordinate={initialCameraStateRef.current?.center || initialCenterRef.current || defaultCenter}
            pitch={initialCameraStateRef.current?.pitch ?? 0}
            heading={initialCameraStateRef.current?.bearing ?? 0}
            animationMode="moveTo"
            animationDuration={0}
            minZoomLevel={OFFLINE_MAP_CONFIG.MIN_ZOOM}
            maxZoomLevel={OFFLINE_MAP_CONFIG.OFFLINE_MAX_ZOOM}
          />

          {tenantMapConfig.boundaryGeoJson && (
            <MapboxGL.ShapeSource id="tenant-boundary-modal" shape={tenantMapConfig.boundaryGeoJson as any}>
              <MapboxGL.FillLayer
                id="tenantBoundaryFillModal"
                style={TENANT_BOUNDARY_LAYER_STYLES.fill}
                {...overlaySlotProps}
              />
              <MapboxGL.LineLayer
                id="tenantBoundaryLineModal"
                style={tenantBoundaryLineStyle}
                {...overlaySlotProps}
              />
              <MapboxGL.SymbolLayer
                id="tenantBoundaryLabelsModal"
                style={TENANT_BOUNDARY_LAYER_STYLES.label}
                {...overlaySlotProps}
              />
            </MapboxGL.ShapeSource>
          )}

          {mapTreesGeoJSON && mapTreesGeoJSON.features.length > 0 && (
            <MapboxGL.ShapeSource id="register-trees-modal" shape={mapTreesGeoJSON}>
              <MapboxGL.CircleLayer
                id="registerTreesCircleModal"
                maxZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                {...overlaySlotProps}
                style={registerTreePointStyles.baseStyle}
              />
              <MapboxGL.CircleLayer
                id="registerTreesCircleFixedDefaultModal"
                minZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                filter={TREE_HIGH_ZOOM_FILTERS.default}
                {...overlaySlotProps}
                style={registerTreePointStyles.fixedStyles.default}
              />
              <MapboxGL.CircleLayer
                id="registerTreesCircleFixedDraftModal"
                minZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                filter={TREE_HIGH_ZOOM_FILTERS.registerDraft}
                {...overlaySlotProps}
                style={registerTreePointStyles.fixedStyles.registerDraft}
              />
              <MapboxGL.CircleLayer
                id="registerTreesCircleFixedLastModal"
                minZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                filter={TREE_HIGH_ZOOM_FILTERS.lastFinished}
                {...overlaySlotProps}
                style={registerTreePointStyles.fixedStyles.lastFinished}
              />
              <MapboxGL.SymbolLayer
                id="registerTreeCodeLabelsModal"
                minZoomLevel={TREE_CODE_LABEL_MIN_ZOOM}
                filter={TREE_CODE_LABEL_FILTER}
                style={TREE_CODE_LABEL_STYLE}
                {...overlaySlotProps}
              />
            </MapboxGL.ShapeSource>
          )}
        </MapboxGL.MapView>}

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

        {/* --- Leyenda de colores (arriba-derecha, no choca con el botón atrás ni el panel) --- */}
        <MapLegend containerStyle={{ top: insets.top + spacing.md, right: spacing.md, bottom: undefined }} />

        {/* --- Center Target Indicator --- */}
        <View style={styles.centerTargetContainer} pointerEvents="none">
          <View style={styles.crosshairVertical} />
          <View style={styles.crosshairHorizontal} />
          <View style={styles.targetRing} />
          <View style={styles.targetDot} />
        </View>

        {/* --- Bottom Action Panel --- */}
        <View style={styles.bottomSheetContainer} pointerEvents="box-none">

          {/* Coordinate Info & Confirm Button */}
          <View style={[styles.panelContent, { paddingBottom: Math.max(spacing.lg, insets.bottom) }]}>
            <View style={styles.dragHandle} />

            {/* Instruction message */}
            <View style={styles.instructionRow}>
              <MaterialIcons name="touch-app" size={18} color={colors.primary.green} />
              <Text style={styles.instructionText}>Mueve el mapa para ajustar la Ubicación.</Text>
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
                      {currentCenter ? formatCoordinate(currentCenter[1]) : '...'}
                    </Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.coordBlock}>
                    <Text style={styles.coordLabel}>LONGITUD</Text>
                    <Text style={styles.coordValue}>
                      {currentCenter ? formatCoordinate(currentCenter[0]) : '...'}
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
              style={styles.confirmButton}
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
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
  },
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  map: {
    flex: 1,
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
