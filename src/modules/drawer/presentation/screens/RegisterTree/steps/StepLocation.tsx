import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import MapboxGL from '@rnmapbox/maps';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select, Accordion } from '../components/FormPrimitives';
import MapComponent from '@components/MapComponent';
import { colors, spacing, borderRadius, shadows, globalTextStyles } from '@styles/theme';

// Paso 1: Registro de arbol para Ubicación y Altitud
export default function StepLocation({
  form, setF, setPicker, selectedLocation, setMapVisible, getCurrentLocation
}: any) {
  const previewCenter = useMemo((): [number, number] | undefined => {
    const lat = parseFloat(form.lat);
    const lng = parseFloat(form.lng);
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
      return [lng, lat];
    }
    return undefined;
  }, [form.lat, form.lng]);

  return (
    <SectionCard title="Ubicación Geográfica del Árbol">
      {/* Mini-mapa clickable */}
      <View style={{ marginBottom: spacing.lg }}>
        <Label text="Ubicación en el mapa" help="Toca para seleccionar ubicación en el mapa" />
        <TouchableOpacity onPress={getCurrentLocation} style={{ alignSelf: 'flex-start', paddingVertical: spacing.sm, paddingHorizontal: spacing.md, marginBottom: spacing.lg, borderRadius: borderRadius.base, backgroundColor: colors.primary.green, flexDirection: 'row', alignItems: 'center' }}>
          <MaterialIcons name="emergency-share" size={16} color={colors.primary.dark} />
          <Text style={{ ...globalTextStyles.button, color: colors.primary.dark, marginLeft: spacing.xs }}>Usar GPS actual</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setMapVisible(true)} style={{ height: 200, borderRadius: borderRadius.md, overflow: 'hidden', marginBottom: spacing.md, ...shadows.md }}>
          {previewCenter ? (
            <>
              <MapComponent
                key={`${previewCenter[0]}-${previewCenter[1]}`}
                mapStyle={MapboxGL.StyleURL.Satellite}
                initialCenter={previewCenter}
                initialZoom={18}
                showTreeDetails={false}
                loadTrees={false}
                containerStyle={{ flex: 1 }}
              />
              <View style={{ position: 'absolute', top: '50%', left: '50%', transform: [{ translateX: -12 }, { translateY: -24 }] }} pointerEvents="none">
                <MaterialIcons name="circle" size={18} color={colors.primary.green} />
              </View>
            </>
          ) : (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <View style={{ backgroundColor: colors.primary.green, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.full, flexDirection: 'row', alignItems: 'center' }}>
                <MaterialIcons name="center-focus-strong" size={16} color={colors.primary.dark} />
                <Text style={{ ...globalTextStyles.bodySmall, color: colors.primary.dark, marginLeft: spacing.xs, fontWeight: '600' }}>Seleccionar ubicación</Text>
              </View>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <Row>
        <Col>
          <Label text="Latitud" />
          <Input value={form.lat} onChangeText={(t: string) => setF('lat', t)} placeholder="Ingrese latitud" />
        </Col>
        <Col>
          <Label text="Longitud" />
          <Input value={form.lng} onChangeText={(t: string) => setF('lng', t)} placeholder="Ingrese longitud" />
        </Col>
      </Row>
      <Row>
        <Col><Label text="Altitud (m s.n.m.)" /><Input value={form.altitud} onChangeText={(t: string) => setF('altitud', t)} /></Col>
      </Row>
    </SectionCard>
  );
}