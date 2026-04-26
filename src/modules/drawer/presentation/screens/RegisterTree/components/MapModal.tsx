import React, { useRef, useState, useEffect, useMemo } from 'react';
import type { FeatureCollection } from 'geojson';
import { View, TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Mapbox from '@rnmapbox/maps';
import { colors, spacing, globalTextStyles, shadows, borderRadius } from '@styles/theme';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import { OFFLINE_MAP_CONFIG } from '@utils/offlineMapService';
import {
  getCurrentTenantMapConfig,
  getDefaultTenantMapConfig,
  TENANT_BOUNDARY_LAYER_STYLES,
} from '@utils/tenantMapConfig';
import { getLocalTrees } from '../data/localTreeService';

interface MapModalProps {
  visible: boolean;
  onClose: () => void;
  selectedLocation?: [number, number] | null;
  onConfirm: (location: [number, number]) => void;
  form?: any;
}

export default function MapModal({
  visible, onClose, selectedLocation, onConfirm
}: MapModalProps) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<Mapbox.Camera>(null);
  const [currentCenter, setCurrentCenter] = useState<[number, number] | undefined>(selectedLocation || undefined);
  const [localTreesGeoJSON, setLocalTreesGeoJSON] = useState<FeatureCollection | null>(null);
  const [tenantMapConfig, setTenantMapConfig] = useState(getDefaultTenantMapConfig());
  const isMapReadyRef = useRef(false);
  const initialCenterRef = useRef<[number, number] | undefined>(selectedLocation || undefined);
  const [everOpened, setEverOpened] = useState(false);

  useEffect(() => {
    if (visible && !everOpened) setEverOpened(true);
  }, [visible, everOpened]);

  const defaultCenter: [number, number] = tenantMapConfig.center;

  useEffect(() => {
    let mounted = true;

    (async () => {
      const config = await getCurrentTenantMapConfig();
      if (!mounted) return;
      setTenantMapConfig(config);

      if (!selectedLocation) {
        setCurrentCenter(config.center);
        initialCenterRef.current = config.center;
      }
    })().catch((error) => {
      console.warn('[MapModal] Failed to load tenant map config:', error);
    });

    return () => {
      mounted = false;
    };
  }, [selectedLocation]);

  useEffect(() => {
    if (!selectedLocation || !isMapReadyRef.current) return;
    
    // Solo animar si la ubicación seleccionada es diferente a la actual del mapa
    // (Previene la animación de 'viaje' al abrir si ya está en posición)
    setCurrentCenter(selectedLocation);
    
    if (cameraRef.current) {
      cameraRef.current.setCamera({
        centerCoordinate: selectedLocation,
        zoomLevel: 18,
        animationMode: 'none', // Cambio a none para restauración instantánea
        animationDuration: 0,
      });
    }
  }, [selectedLocation]);

  useEffect(() => {
    const tenantId = tenantMapConfig.tenantId ?? undefined;
    getLocalTrees(tenantId).then((trees) => {
      const features: GeoJSON.Feature[] = trees
        .filter((t) => t.lat && t.lng && Number(t.lat) !== 0 && Number(t.lng) !== 0)
        .map((t) => ({
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [Number(t.lng), Number(t.lat)],
          },
          properties: {
            id: String(t.id),
            verified: t.estadoRegistro === 'Verificado',
          },
        }));
      setLocalTreesGeoJSON({ type: 'FeatureCollection' as const, features });
    }).catch(() => {});
  }, [tenantMapConfig.tenantId]);

  // DEBUG TEMPORAL: verificar bounds efectivos aplicados al modal.
  useEffect(() => {
    if (!visible) return;
    const bounds = tenantMapConfig.bounds;
    const sw = bounds?.[0];
    const ne = bounds?.[1];
    const spanLng =
      sw && ne ? Math.abs(Number(ne[0]) - Number(sw[0])) : null;
    const spanLat =
      sw && ne ? Math.abs(Number(ne[1]) - Number(sw[1])) : null;

    console.log(
      '[MapModal][BoundsDebug]',
      JSON.stringify({
        tenantId: tenantMapConfig.tenantId,
        tenantSlug: tenantMapConfig.tenantSlug,
        center: tenantMapConfig.center,
        bounds,
        sw,
        ne,
        spanLng,
        spanLat,
      })
    );
  }, [visible, tenantMapConfig]);

  const handleConfirm = () => {
    if (currentCenter) {
      const limitedCenter: [number, number] = [
        parseFloat(currentCenter[0].toFixed(6)),
        parseFloat(currentCenter[1].toFixed(6))
      ];
      onConfirm(limitedCenter);
    } else {
      onConfirm(selectedLocation || defaultCenter);
    }
  };

  const handleMapIdle = (event: any) => {
    isMapReadyRef.current = true;
    const center: [number, number] | undefined = event?.properties?.center;
    if (center) setCurrentCenter(center);
  };

  const handleGeolocation = (userLocation: [number, number]) => {
    setCurrentCenter(userLocation);
    cameraRef.current?.setCamera({
      centerCoordinate: userLocation,
      zoomLevel: 18,
      animationMode: 'flyTo',
      animationDuration: 1000,
    });
  };

  const formatCoordinate = (coord: number) => coord.toFixed(6);

  // DEBUG TEMPORAL: polígono visible del bbox aplicado por maxBounds.
  const tenantBoundsDebugGeoJSON = useMemo(() => {
    const bounds = tenantMapConfig.bounds;
    if (!bounds?.[0] || !bounds?.[1]) return null;

    const sw = bounds[0];
    const ne = bounds[1];
    const nw: [number, number] = [sw[0], ne[1]];
    const se: [number, number] = [ne[0], sw[1]];

    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [[sw, se, ne, nw, sw]],
          },
        },
      ],
    } as const;
  }, [tenantMapConfig.bounds]);

  return (
    <View style={[styles.wrapper, { display: visible ? 'flex' : 'none' }]}>
      <View style={styles.container}>
        {/* Full Screen Map — solo se monta tras la primera apertura */}
        {everOpened && <Mapbox.MapView
          style={styles.map}
          styleURL={OFFLINE_MAP_CONFIG.STYLE_URL}
          onMapIdle={handleMapIdle}
          logoEnabled={false}
          attributionEnabled={false}
          scaleBarEnabled={false}
        >
          <Mapbox.Camera
            ref={cameraRef}
            zoomLevel={initialCenterRef.current ? 18 : 14}
            centerCoordinate={initialCenterRef.current || defaultCenter}
            animationMode="moveTo"
            animationDuration={0}
            minZoomLevel={OFFLINE_MAP_CONFIG.MIN_ZOOM}
            maxZoomLevel={OFFLINE_MAP_CONFIG.MAX_ZOOM}
            maxBounds={
              tenantMapConfig.bounds
                ? {
                    sw: tenantMapConfig.bounds[0],
                    ne: tenantMapConfig.bounds[1],
                  }
                : undefined
            }
          />

          {tenantMapConfig.boundaryGeoJson && (
            <Mapbox.ShapeSource id="tenant-boundary-modal" shape={tenantMapConfig.boundaryGeoJson as any}>
              <Mapbox.FillLayer
                id="tenantBoundaryFillModal"
                style={TENANT_BOUNDARY_LAYER_STYLES.fill}
              />
              <Mapbox.LineLayer
                id="tenantBoundaryLineModal"
                style={TENANT_BOUNDARY_LAYER_STYLES.line}
              />
              <Mapbox.SymbolLayer
                id="tenantBoundaryLabelsModal"
                style={TENANT_BOUNDARY_LAYER_STYLES.label}
              />
            </Mapbox.ShapeSource>
          )}

          {tenantBoundsDebugGeoJSON && (
            <Mapbox.ShapeSource id="tenant-bounds-debug-modal" shape={tenantBoundsDebugGeoJSON as any}>
              <Mapbox.FillLayer
                id="tenantBoundsDebugFillModal"
                style={{
                  fillColor: '#FF3B30',
                  fillOpacity: 0.08,
                }}
              />
              <Mapbox.LineLayer
                id="tenantBoundsDebugLineModal"
                style={{
                  lineColor: '#FF3B30',
                  lineWidth: 3,
                  lineOpacity: 0.95,
                }}
              />
            </Mapbox.ShapeSource>
          )}

          {localTreesGeoJSON && localTreesGeoJSON.features.length > 0 && (
            <Mapbox.ShapeSource id="local-trees-modal" shape={localTreesGeoJSON}>
              <Mapbox.CircleLayer
                id="localTreesCircleModal"
                style={{
                  circleRadius: 7,
                  circleColor: [
                    'case',
                    ['==', ['get', 'verified'], true],
                    '#4CAF50',
                    '#A0E67E',
                  ],
                  circleStrokeWidth: 2,
                  circleStrokeColor: '#fff',
                  circleOpacity: 0.9,
                }}
              />
            </Mapbox.ShapeSource>
          )}
        </Mapbox.MapView>}

        {/* --- Floating Back Button --- */}
        <SafeAreaView style={styles.headerContainer} pointerEvents="box-none">
          <TouchableOpacity
            onPress={onClose}
            style={styles.backButton}
            activeOpacity={0.8}
          >
            <MaterialIcons name="arrow-back" size={22} color={colors.primary.white} />
          </TouchableOpacity>
        </SafeAreaView>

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
