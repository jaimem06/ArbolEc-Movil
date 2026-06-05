import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import type { FeatureCollection } from 'geojson';
import { View, TouchableOpacity, Text, StyleSheet, Platform, Modal } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Mapbox from '@rnmapbox/maps';
import { colors, spacing, globalTextStyles, shadows, borderRadius } from '@styles/theme';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import { OFFLINE_MAP_CONFIG } from '@utils/offlineMapService';
import {
  getCurrentTenantMapConfig,
  getUnresolvedTenantMapConfig,
  syncTenantBoundaryFromApi,
  TENANT_BOUNDARY_LAYER_STYLES,
} from '@utils/tenantMapConfig';
import { isPointInsideBoundary, isValidLngLat } from '@utils/geoBoundaryUtils';
import { getRegisterMapTreeLocations, type RegisterMapTreeLocation } from '../data/registerMapTreeLocationService';
import { useMapStore, CameraState } from '@store/index';
import { showAlert } from '@components/Alerts/alertService';

interface MapModalProps {
  visible: boolean;
  onClose: () => void;
  selectedLocation?: [number, number] | null;
  onConfirm: (location: [number, number]) => void | Promise<void>;
  form?: any;
}

// --- Utilidades Estáticas ---
const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

const areCoordsEqual = (a?: [number, number], b?: [number, number]) => {
  if (!a || !b) return false;
  return Math.abs(a[0] - b[0]) < 0.000001 && Math.abs(a[1] - b[1]) < 0.000001;
};

const MapModalComponent = ({
  visible, onClose, selectedLocation, onConfirm
}: MapModalProps) => {
  const insets = useSafeAreaInsets();
  const { inventoryCameraState, setInventoryCameraState } = useMapStore();
  const mapRef = useRef<Mapbox.MapView>(null);
  const cameraRef = useRef<Mapbox.Camera>(null);
  const [currentCenter, setCurrentCenter] = useState<[number, number] | undefined>(selectedLocation || undefined);
  const [mapTreesGeoJSON, setMapTreesGeoJSON] = useState<FeatureCollection | null>(null);
  const [tenantMapConfig, setTenantMapConfig] = useState(getUnresolvedTenantMapConfig());
  const [isBoundaryValidationReady, setIsBoundaryValidationReady] = useState(false);
  const isMapReadyRef = useRef(false);
  const initialCenterRef = useRef<[number, number] | undefined>(selectedLocation || undefined);
  const initialCameraStateRef = useRef<CameraState | null>(inventoryCameraState ?? null);
  const latestCameraStateRef = useRef<CameraState | null>(inventoryCameraState ?? null);
  const lastSyncedLocationRef = useRef<[number, number] | null>(null);
  const [everOpened, setEverOpened] = useState(false);
  const defaultCenter: [number, number] = tenantMapConfig.center;

  // Clamping utility memoizada solo por los linderos del tenant
  const clampCoords = useCallback((coords: [number, number]): [number, number] => {
    if (!tenantMapConfig.bounds) return coords;
    const [sw, ne] = tenantMapConfig.bounds;
    return [
      clamp(coords[0], sw[0], ne[0]),
      clamp(coords[1], sw[1], ne[1])
    ];
  }, [tenantMapConfig.bounds]);

  // 1. Sincronización de Apertura y Posición Inicial
  useEffect(() => {
    if (!visible) {
      lastSyncedLocationRef.current = null;
      return;
    }

    const target = selectedLocation || inventoryCameraState?.center || tenantMapConfig.center;
    const clamped = clampCoords(target);

    if (!everOpened) {
      setCurrentCenter(clamped);
      initialCenterRef.current = clamped;
      lastSyncedLocationRef.current = clamped;
      initialCameraStateRef.current = {
        center: clamped,
        zoom: inventoryCameraState?.zoom ?? (selectedLocation ? 18 : 14),
        pitch: inventoryCameraState?.pitch ?? 0,
        bearing: inventoryCameraState?.bearing ?? 0,
      };
      setEverOpened(true);
      return;
    }

    // Solo sincronizar si hay un cambio real externo en selectedLocation
    const isNewExternalLocation = selectedLocation && !areCoordsEqual(selectedLocation, lastSyncedLocationRef.current ?? undefined);

    if (isNewExternalLocation && isMapReadyRef.current && cameraRef.current) {
      lastSyncedLocationRef.current = clamped;
      setCurrentCenter(clamped);
      cameraRef.current.setCamera({
        centerCoordinate: clamped,
        zoomLevel: latestCameraStateRef.current?.zoom ?? inventoryCameraState?.zoom ?? 18,
        animationMode: 'easeTo',
        animationDuration: 600,
      });
    }
  }, [visible, selectedLocation, tenantMapConfig.center, clampCoords]);

  // 2. Carga de configuración de Tenant (Solo al abrir o si cambia el tenant global)
  useEffect(() => {
    if (!visible) return;

    let mounted = true;
    setIsBoundaryValidationReady(false);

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
          resolvedConfig = { ...config, boundaryGeoJson: boundaryFromApi };
        }
      }

      if (!resolvedConfig.tenantId) {
        resolvedConfig = { ...resolvedConfig, boundaryGeoJson: null };
      }

      setTenantMapConfig(resolvedConfig);
      setIsBoundaryValidationReady(true);

      // Si es la primera carga y no hay ubicación, usamos el centro del tenant
      if (!selectedLocation && !initialCenterRef.current) {
        const fallback = inventoryCameraState?.center || resolvedConfig.center;
        setCurrentCenter(fallback);
        initialCenterRef.current = fallback;
      }
    })().catch((error) => {
      console.warn('[MapModal] Failed to load tenant map config:', error);
      if (mounted) {
        setTenantMapConfig(getUnresolvedTenantMapConfig());
        setIsBoundaryValidationReady(true);
      }
    });

    return () => { mounted = false; };
  }, [visible]); // IMPORTANTE: Solo depende de la visibilidad para evitar bucles con clampCoords

  useEffect(() => {
    if (!visible) return;

    let mounted = true;
    const tenantId = tenantMapConfig.tenantId ?? undefined;
    getRegisterMapTreeLocations(tenantId).then((trees: RegisterMapTreeLocation[]) => {
      if (!mounted) return;

      const features: GeoJSON.Feature[] = trees.map((tree) => ({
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
        return clampCoords([Number(center[0]), Number(center[1])]);
      }
    } catch (error) {
      console.warn('[MapModal] Failed to read map center:', error);
    }

    return currentCenter || selectedLocation || defaultCenter;
  }, [currentCenter, selectedLocation, defaultCenter, clampCoords]);

  const handleConfirm = async () => {
    if (!isBoundaryValidationReady) {
      showAlert({
        variant: 'warning',
        title: 'Validando límites',
        message: 'Espera un momento mientras se cargan los límites permitidos para el registro.',
      });
      return;
    }

    if (!tenantMapConfig.tenantId) {
      showAlert({
        variant: 'error',
        title: 'Tenant no disponible',
        message: 'No hay un tenant activo válido para validar la ubicación.',
      });
      return;
    }

    if (!tenantMapConfig.boundaryGeoJson) {
      showAlert({
        variant: 'error',
        title: 'Límites no disponibles',
        message: 'No se pudo validar la ubicación porque el tenant activo no tiene un boundary_geojson poligonal configurado.',
      });
      return;
    }

    const centerToValidate = await getFreshMapCenter();
    if (!centerToValidate || !isValidLngLat(centerToValidate)) {
      showAlert({
        variant: 'error',
        title: 'Coordenadas inválidas',
        message: 'La ubicación seleccionada no tiene coordenadas válidas.',
      });
      return;
    }

    if (!isPointInsideBoundary(centerToValidate, tenantMapConfig.boundaryGeoJson)) {
      showAlert({
        variant: 'warning',
        title: 'Ubicación fuera de límite',
        message: 'Solo puedes capturar coordenadas dentro del límite institucional permitido.',
      });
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
        return clampCoords([Number(candidate[0]), Number(candidate[1])]);
      }
    }

    return undefined;
  }, [clampCoords]);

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

    // Validación rigurosa: Evita que el mapa guarde estados "corruptos" al desmontarse 
    // (zoom 0 o cerca a 0, y coordenadas en el océano Atlántico [0,0])
    if (
      !center || 
      typeof zoom !== 'number' || 
      zoom < 4 || // Si baja de 4, es un bug de Mapbox al desmontar
      (Math.abs(center[0]) < 0.1 && Math.abs(center[1]) < 0.1) // Evita las coordenadas [0,0]
    ) {
      return undefined;
    }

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
    // Solo registrar si el modal está visible para evitar lecturas "fantasma" al cerrarse
    if (!visible) return;
    
    const center = extractCenter(event);
    if (center) setCurrentCenter(center);
    const nextCameraState = extractCameraState(event);
    if (nextCameraState) {
      latestCameraStateRef.current = nextCameraState;
    }
  }, [extractCenter, extractCameraState, visible]);

  const handleGeolocation = (userLocation: [number, number]) => {
    const clampedLocation = clampCoords(userLocation);
    setCurrentCenter(clampedLocation);
    const nextZoom = latestCameraStateRef.current?.zoom ?? inventoryCameraState?.zoom ?? 18;
    const nextPitch = latestCameraStateRef.current?.pitch ?? inventoryCameraState?.pitch ?? 0;
    const nextBearing = latestCameraStateRef.current?.bearing ?? inventoryCameraState?.bearing ?? 0;

    cameraRef.current?.setCamera({
      centerCoordinate: clampedLocation,
      zoomLevel: nextZoom,
      pitch: nextPitch,
      heading: nextBearing,
      animationMode: 'flyTo',
      animationDuration: 1000,
    });

    const nextCameraState: CameraState = {
      center: clampedLocation,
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
    const styleUrl = String(style ?? '');
    if (!styleUrl) return false;
    return (
      style === Mapbox.StyleURL.Satellite ||
      styleUrl.toLowerCase().includes('satellite')
    );
  }, []);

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
          {/* Full Screen Map — solo se monta tras la primera apertura */}
          {everOpened && (
            <Mapbox.MapView
              ref={mapRef}
              style={styles.map}
              styleURL={OFFLINE_MAP_CONFIG.STYLE_URL}
              onMapIdle={handleMapIdle}
              onCameraChanged={handleCameraChanged}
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
                minZoomLevel={OFFLINE_MAP_CONFIG.MIN_ZOOM}
                maxZoomLevel={OFFLINE_MAP_CONFIG.MAX_ZOOM}
              />

              {tenantMapConfig.boundaryGeoJson && (
                <Mapbox.ShapeSource id="tenant-boundary-modal" shape={tenantMapConfig.boundaryGeoJson as any}>
                  <Mapbox.FillLayer
                    id="tenantBoundaryFillModal"
                    style={TENANT_BOUNDARY_LAYER_STYLES.fill}
                  />
                  <Mapbox.LineLayer
                    id="tenantBoundaryLineModal"
                    style={tenantBoundaryLineStyle}
                  />
                  <Mapbox.SymbolLayer
                    id="tenantBoundaryLabelsModal"
                    style={TENANT_BOUNDARY_LAYER_STYLES.label}
                  />
                </Mapbox.ShapeSource>
              )}

              {mapTreesGeoJSON && mapTreesGeoJSON.features.length > 0 && (
                <Mapbox.ShapeSource id="local-trees-modal" shape={mapTreesGeoJSON}>
                  <Mapbox.CircleLayer
                    id="localTreesCircleModal"
                    style={{
                      circleRadius: [
                        'case',
                        ['==', ['get', 'isNewRegistration'], true],
                        6,
                        ['==', ['get', 'isLocalDraft'], true],
                        5,
                        4,
                      ] as any,
                      circleColor: [
                        'case',
                        ['==', ['get', 'isNewRegistration'], true],
                        colors.status.warning,
                        ['==', ['get', 'isLocalDraft'], true],
                        colors.accent.orange,
                        ['==', ['get', 'verified'], true],
                        colors.pointsMap.verified,
                        colors.pointsMap.unverified,
                      ] as any,
                      circleStrokeWidth: [
                        'case',
                        ['==', ['get', 'isNewRegistration'], true],
                        2,
                        ['==', ['get', 'isLocalDraft'], true],
                        1.5,
                        0.8,
                      ] as any,
                      circleStrokeColor: [
                        'case',
                        ['==', ['get', 'isNewRegistration'], true],
                        colors.primary.dark,
                        ['==', ['get', 'isLocalDraft'], true],
                        colors.primary.dark,
                        colors.pointsMap.circleStroke,
                      ] as any,
                      circleOpacity: 0.9,
                    }}
                  />
                </Mapbox.ShapeSource>
              )}
            </Mapbox.MapView>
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

          {/* --- Center Target Indicator --- */}
          <View style={styles.centerTargetContainer} pointerEvents="none">
            <View style={[styles.crosshairVertical, isOutsideBoundary && styles.crosshairError]} />
            <View style={[styles.crosshairHorizontal, isOutsideBoundary && styles.crosshairError]} />
            <View style={[styles.targetRing, isOutsideBoundary && styles.targetRingError]} />
            <View style={[styles.targetDot, isOutsideBoundary && styles.targetDotError]} />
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
                    Estás capturando fuera del límite permitido.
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
};

export const MapModal = React.memo(MapModalComponent);
export default MapModal;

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
  targetRingError: {
    borderColor: '#FF3B30',
    backgroundColor: 'rgba(255, 59, 48, 0.15)',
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
  targetDotError: {
    backgroundColor: '#FF3B30',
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
  crosshairError: {
    backgroundColor: '#FF3B30',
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
