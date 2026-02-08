import React, { useRef, useState, useEffect } from 'react';
import { Modal, View, TouchableOpacity, Text, StyleSheet, Platform, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import MapboxGL from '@rnmapbox/maps';
import { colors, spacing, globalTextStyles, shadows, borderRadius } from '@styles/theme';
import { INITIAL_LNG, INITIAL_LAT } from '@env';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';

interface MapModalProps {
  visible: boolean;
  onClose: () => void;
  selectedLocation?: [number, number];
  onConfirm: (location: [number, number]) => void;
  form?: any;
}

export default function MapModal({
  visible, onClose, selectedLocation, onConfirm
}: MapModalProps) {
  const cameraRef = useRef<MapboxGL.Camera>(null);
  const [currentCenter, setCurrentCenter] = useState<[number, number] | undefined>(selectedLocation || undefined);
  const [isMapLoaded, setIsMapLoaded] = useState(false);

  const defaultCenter: [number, number] = [
    parseFloat(INITIAL_LNG || '-79.20422'),
    parseFloat(INITIAL_LAT || '-3.99313')
  ];

  // Actualizar currentCenter cuando selectedLocation cambia desde afuera
  useEffect(() => {
    if (selectedLocation) {
      setCurrentCenter(selectedLocation);
    }
  }, [selectedLocation]);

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
    if (event?.properties?.center) {
      setCurrentCenter(event.properties.center);
    }
  };

  const handleGeolocation = (userLocation: [number, number]) => {
    setCurrentCenter(userLocation);
    cameraRef.current?.setCamera({
      centerCoordinate: userLocation,
      zoomLevel: 18,
      animationDuration: 1000,
    });
  };

  const formatCoordinate = (coord: number) => coord.toFixed(6);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
      statusBarTranslucent
    >
      <View style={styles.container}>
        {/* Full Screen Map */}
        <MapboxGL.MapView
          style={styles.map}
          styleURL={MapboxGL.StyleURL.SatelliteStreet}
          onMapIdle={handleMapIdle}
          onDidFinishLoadingMap={() => setIsMapLoaded(true)}
          logoEnabled={false}
          attributionEnabled={false}
          scaleBarEnabled={false}
        >
          <MapboxGL.Camera
            ref={cameraRef}
            zoomLevel={selectedLocation ? 18 : 14}
            centerCoordinate={selectedLocation || defaultCenter}
            animationMode="flyTo"
            animationDuration={800}
          />
        </MapboxGL.MapView>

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
          <View style={styles.panelContent}>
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
    </Modal>
  );
}

const styles = StyleSheet.create({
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
    paddingBottom: Platform.OS === 'ios' ? 36 : spacing.lg,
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