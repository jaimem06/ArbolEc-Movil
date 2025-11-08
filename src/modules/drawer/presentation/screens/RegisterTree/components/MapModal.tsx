import React, { useRef, useState } from 'react';
import { Modal, View, TouchableOpacity, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import MapboxGL from '@rnmapbox/maps';
import { colors, spacing, globalTextStyles, globalComponentStyles } from '@styles/theme';
import { INITIAL_LNG, INITIAL_LAT } from '@env';

export default function MapModal({
  visible, onClose, selectedLocation, onConfirm, form
}: any) {
  const cameraRef = useRef<MapboxGL.Camera>(null);
  const [currentCenter, setCurrentCenter] = useState<[number, number] | undefined>(selectedLocation || undefined);

  const defaultCenter: [number, number] = [
    parseFloat(INITIAL_LNG),
    parseFloat(INITIAL_LAT)
  ];

  const handleConfirm = () => {
    if (currentCenter) {
      const limitedCenter: [number, number] = [
        parseFloat(currentCenter[0].toFixed(12)),
        parseFloat(currentCenter[1].toFixed(12))
      ];
      onConfirm(limitedCenter);
    }
  };

  const handleRegionDidChange = async (event: any) => {
    if (event?.geometry?.coordinates) {
      setCurrentCenter(event.geometry.coordinates);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <SafeAreaView edges={['top']} style={{ backgroundColor: colors.primary.dark }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
            <Text style={[globalTextStyles.heading3, { color: colors.primary.green }]}>Seleccionar Ubicación</Text>
            <TouchableOpacity onPress={onClose}><MaterialIcons name="close" size={24} color="#fff" /></TouchableOpacity>
          </View>
        </SafeAreaView>

        <View style={{ flex: 1, position: 'relative' }}>
          <MapboxGL.MapView
            style={{ flex: 1 }}
            styleURL={MapboxGL.StyleURL.Satellite}
            onRegionDidChange={handleRegionDidChange}
          >
            <MapboxGL.Camera
              ref={cameraRef}
              zoomLevel={13}
              centerCoordinate={selectedLocation || defaultCenter}
              animationMode="flyTo"
              animationDuration={1000}
            />
          </MapboxGL.MapView>

          {/* Indicador del centro del mapa */}
          <View style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: [{ translateX: -16 }, { translateY: -32 }],
            pointerEvents: 'none'
          }}>
            <MaterialIcons name="location-pin" size={32} color={colors.primary.green} />
          </View>

          {/* Coordenadas actuales */}
          {currentCenter && (
            <View style={{
              position: 'absolute',
              top: spacing.lg,
              left: spacing.lg,
              right: spacing.lg,
              backgroundColor: 'rgba(0,0,0,0.7)',
              padding: spacing.md,
              borderRadius: spacing.sm,
            }}>
              <Text style={[globalTextStyles.bodySmall, { color: colors.text.white }]}>
                Lat: {currentCenter[1].toFixed(12).substring(0, 12)}, Lng: {currentCenter[0].toFixed(12).substring(0, 12)}
              </Text>
            </View>
          )}

          <View style={{ position: 'absolute', bottom: spacing.xl, left: spacing.lg, right: spacing.lg }}>
            <TouchableOpacity onPress={handleConfirm} style={[globalComponentStyles.primaryButton, { backgroundColor: colors.primary.green }]}>
              <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark }]}>Confirmar Ubicación</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}