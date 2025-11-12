import React, { useMemo, useEffect } from 'react';
import { View, Text, TouchableOpacity, Animated } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import MapboxGL from '@rnmapbox/maps';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import MapComponent from '@components/MapComponent';
import { colors, spacing, borderRadius, shadows, globalTextStyles } from '@styles/theme';
import { useStep1Selects } from '../hooks/useStep1Selects';

export default function StepLocation({
  form, setF, setPicker, selectedLocation, setMapVisible, getCurrentLocation
}: any) {
  const { parishOptions, siteTypeOptions, siteOptions, sectionOptions, acronymOptions } = useStep1Selects({
    parishId: form.parroquiaId,
    siteName: form.sitio,
    siteType: form.tipoSitio
  });

  // Obtener ubicación automáticamente al montar el componente
  useEffect(() => {
    // Obtener ubicación si no hay coordenadas establecidas
    if (!form.lat || !form.lng || form.lat === '' || form.lng === '') {
      getCurrentLocation();
    }
  }, []);

  const previewCenter = useMemo((): [number, number] | undefined => {
    const lat = parseFloat(form.lat);
    const lng = parseFloat(form.lng);
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) return [lng, lat];
    return undefined;
  }, [form.lat, form.lng]);

  return (
    <View style={{ flex: 1, gap: spacing.lg }}>
      <SectionCard title="Ubicación Geográfica del Árbol">
        {/* --- LABEL Y BOTÓN GPS --- */}
        <View style={{ marginBottom: spacing.xl }}>
          <View style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: spacing.md,
          }}>
            <Label text="Ubicación en el mapa" help="Usa el GPS o selecciona en el mapa" />

            <TouchableOpacity
              onPress={getCurrentLocation}
              activeOpacity={0.85}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: colors.primary.green,
                borderRadius: borderRadius.full,
                paddingVertical: spacing.sm,
                paddingHorizontal: spacing.md,
                ...shadows.sm,
              }}>
              <MaterialIcons name="my-location" size={16} color={colors.primary.dark} />
              <Text style={{
                ...globalTextStyles.button,
                fontSize: spacing.md,
                color: colors.primary.dark,
                marginLeft: spacing.xs,
              }}>
                Usar GPS
              </Text>
            </TouchableOpacity>
          </View>

          {/* --- MINI MAPA --- */}
          <TouchableOpacity
            onPress={() => setMapVisible(true)}
            activeOpacity={0.9}
            style={{
              height: 180,
              borderRadius: borderRadius.sm,
              overflow: 'hidden',
              ...shadows.md,
            }}>
            {previewCenter ? (
              <>
                <MapComponent
                  key={`${previewCenter[0]}-${previewCenter[1]}`}
                  mapStyle={MapboxGL.StyleURL.SatelliteStreet}
                  initialCenter={previewCenter}
                  initialZoom={18}
                  containerStyle={{ flex: 1 }}
                />
                <View
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: [{ translateX: -10 }, { translateY: -20 }],
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                  pointerEvents="none">
                  <MaterialIcons name="circle" size={20} color={colors.primary.green} />
                </View>
              </>
            ) : (
              <View style={{
                flex: 1,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: colors.primary.medium,
              }}>
                <MaterialIcons name="map" size={24} color={colors.primary.green} />
                <Text style={{
                  ...globalTextStyles.bodySmall,
                  color: colors.primary.green,
                  marginTop: spacing.sm,
                  fontWeight: '600',
                }}>
                  Toca para seleccionar ubicación
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
        <Row>
          <Col>
            <Label text="Latitud" />
            <Input
              value={form.lat}
              onChangeText={(t: string) => setF('lat', t)}
              placeholder="Ingresa la latitud"
              keyboardType="numeric"
            />
          </Col>
          <Col>
            <Label text="Longitud" />
            <Input
              value={form.lng}
              onChangeText={(t: string) => setF('lng', t)}
              placeholder="Ingresa la longitud"
              keyboardType="numeric"
            />
          </Col>
        </Row>
        <Row>
          <Col>
            <Label text="Altitud (m s.n.m.)" />
            <Input
              value={form.altitud}
              onChangeText={(t: string) => setF('altitud', t)}
              placeholder="Ingresa la altitud"
              keyboardType="numeric"
            />
          </Col>
        </Row>
        <Row title="Datos del Sitio">
          <Col>
            <Label text="Parroquia" />
            <Select
              value={form.parroquia}
              placeholder="Seleccionar parroquia"
              onPress={() => setPicker({
                open: true,
                field: 'parroquia',
                options: parishOptions,
                relatedFields: ['tipoSitio', 'sitio', 'seccion', 'acronimo']
              })}
            />
          </Col>
          <Col>
            <Label text="Tipo de sitio" />
            <Select
              value={form.tipoSitio}
              placeholder="Seleccionar tipo"
              onPress={() => setPicker({
                open: true,
                field: 'tipoSitio',
                options: siteTypeOptions,
                relatedFields: ['sitio', 'seccion', 'acronimo']
              })}
            />
          </Col>
        </Row>

        <Row>
          <Col>
            <Label text="Sitio" />
            <Select
              value={form.sitio}
              placeholder="Seleccionar sitio"
              onPress={() => setPicker({
                open: true,
                field: 'sitio',
                options: siteOptions,
                relatedFields: ['seccion', 'acronimo']
              })}
            />
          </Col>
          <Col>
            <Label text="Sección" />
            <Select
              value={form.seccion}
              placeholder="Seleccionar sección"
              onPress={() => setPicker({
                open: true,
                field: 'seccion',
                options: sectionOptions
              })}
            />
          </Col>
        </Row>

        <Label text="Código de Árbol" />
        <Select
          value={form.codigoArbol}
          placeholder="Seleccionar código de árbol"
          onPress={() => setPicker({
            open: true,
            field: 'codigoArbol',
            options: [
              ...acronymOptions,
              { label: '+ Agregar nuevo acrónimo', value: '__ADD_NEW__' }
            ]
          })}
        />
      </SectionCard>
    </View>
  );
}