import React from 'react';
import { Modal, View, TouchableOpacity, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import MapboxGL from '@rnmapbox/maps';
import MapComponent from '@components/MapComponent';
import { colors, spacing, globalTextStyles, globalComponentStyles } from '@styles/theme';

export default function MapModal({
  visible, onClose, selectedLocation, onConfirm, form
}: any) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <SafeAreaView edges={['top']} style={{ backgroundColor: colors.primary.dark }}>
          <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
            <Text style={[globalTextStyles.heading3, { color: colors.primary.green }]}>Seleccionar Ubicación</Text>
            <TouchableOpacity onPress={onClose}><MaterialIcons name="close" size={24} color="#fff" /></TouchableOpacity>
          </View>
        </SafeAreaView>

        <View style={{ flex:1, position:'relative' }}>
          <MapComponent
            mapStyle={MapboxGL.StyleURL.Satellite}
            initialCenter={selectedLocation || undefined}
            initialZoom={18}
            showTreeDetails={false}
            onTreePress={() => {}}
            containerStyle={{ flex:1 }}
          />
          <View style={{ position:'absolute', top:'50%', left:'50%', transform:[{translateX:-12},{translateY:-12}] }}>
            <MaterialIcons name="center-focus-strong" size={24} color={colors.primary.green} />
          </View>

          <View style={{ position:'absolute', bottom: spacing.xl, left: spacing.lg, right: spacing.lg }}>
            <TouchableOpacity onPress={onConfirm} style={[globalComponentStyles.primaryButton, { backgroundColor: colors.primary.green }]}>
              <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark }]}>Confirmar Ubicación</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}