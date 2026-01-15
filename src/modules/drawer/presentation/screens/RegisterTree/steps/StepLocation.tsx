import React, { useMemo, useEffect } from 'react';
import { View, Text, TouchableOpacity, Animated } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import MapboxGL from '@rnmapbox/maps';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import MapComponent from '@components/MapComponent';
import { colors, spacing, borderRadius, shadows, globalTextStyles } from '@styles/theme';
import { useStep1Selects } from '../hooks/useStep1Selects';

import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

export default function StepLocation({
  form, setF, setPicker, selectedLocation, setMapVisible, getCurrentLocation
}: any) {
  const { parishOptions, siteTypeOptions, siteOptions, sectionOptions, acronymOptions } = useStep1Selects({
    parishId: form.parroquiaId,
    siteName: form.sitio,
    siteType: form.tipoSitio
  });
  const { isTablet } = useScreenDimensions();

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
      <SectionCard title="Ubicación Geográfica" icon="location-on" subtitle="Coordenadas y datos del sitio">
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
              <MaterialIcons name="my-location" size={isTablet ? 24 : 16} color={colors.primary.dark} />
              <Text style={{
                ...globalTextStyles.button,
                fontSize: isTablet ? 14 : spacing.md,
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
              height: isTablet ? 550 : 200,
              borderRadius: borderRadius.md,
              overflow: 'hidden',
              ...shadows.md,
              borderWidth: 1.5,
              borderColor: previewCenter ? colors.primary.green : 'rgba(160, 230, 126, 0.3)',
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
                    transform: [{ translateX: -12 }, { translateY: -24 }],
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                  pointerEvents="none">
                  <View style={{
                    borderRadius: borderRadius.full,
                    borderWidth: 2,
                    borderColor: colors.primary.white,
                    backgroundColor: colors.primary.green,
                  }}>
                    <MaterialIcons name="circle" size={16} color={colors.primary.green} />
                  </View>
                </View>
                <View style={{
                  position: 'absolute',
                  bottom: spacing.sm,
                  left: spacing.sm,
                  right: spacing.sm,
                  backgroundColor: 'rgba(30, 59, 79, 0.9)',
                  borderRadius: borderRadius.sm,
                  padding: spacing.sm,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}>
                  <MaterialIcons name="info-outline" size={16} color={colors.primary.green} />
                  <Text style={{
                    ...globalTextStyles.caption,
                    color: colors.primary.green,
                    marginLeft: spacing.xs,
                    flex: 1,
                  }}>
                    Toca para ajustar la ubicación.
                  </Text>
                </View>
              </>
            ) : (
              <View style={{
                flex: 1,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: colors.primary.medium,
              }}>
                <View style={{
                  width: 80,
                  height: 80,
                  borderRadius: borderRadius.full,
                  backgroundColor: 'rgba(160, 230, 126, 0.15)',
                  justifyContent: 'center',
                  alignItems: 'center',
                  marginBottom: spacing.md,
                }}>
                  <MaterialIcons name="map" size={40} color={colors.primary.green} />
                </View>
                <Text style={{
                  ...globalTextStyles.bodyMedium,
                  color: colors.primary.green,
                  fontWeight: '700',
                  marginBottom: spacing.xs,
                }}>
                  Sin ubicación seleccionada
                </Text>
                <Text style={{
                  ...globalTextStyles.bodySmall,
                  color: colors.text.secondary,
                  textAlign: 'center',
                  paddingHorizontal: spacing.lg,
                }}>
                  Toca aquí o usa el botón GPS
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
        <Row>
          <Col>
            <Label text="Latitud" required={true} />
            <Input
              value={form.lat}
              onChangeText={(t: string) => setF('lat', t)}
              placeholder="Ingresa la latitud"
              keyboardType="numeric"
            />
          </Col>
          <Col>
            <Label text="Longitud" required={true} />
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
            <Label text="Parroquia" required={true} />
            <Select
              value={form.parroquia}
              placeholder="Seleccionar parroquia"
              onPress={() => setPicker({
                open: true,
                field: 'parroquia',
                options: [
                  ...parishOptions,
                  { label: '+ Agregar nueva parroquia', value: '__ADD_NEW__' }
                ],
                relatedFields: ['tipoSitio', 'sitio', 'seccion', 'acronimo'],
                allowAddNew: true,
              })}
            />
          </Col>
          <Col>
            <Label text="Tipo de sitio" required={true} />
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
            <Label text="Sitio" required={true} />
            <Select
              value={form.sitio}
              placeholder="Seleccionar sitio"
              onPress={() => setPicker({
                open: true,
                field: 'sitio',
                options: [
                  ...siteOptions,
                  { label: '+ Agregar nuevo sitio', value: '__ADD_NEW__' }
                ],
                relatedFields: ['seccion', 'acronimo'],
                allowAddNew: true,
                parentId: form.parroquiaId,
                extraData: { tipoSitio: form.tipoSitio },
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
                options: [
                  ...sectionOptions,
                  { label: '+ Agregar nueva sección', value: '__ADD_NEW__' }
                ],
                allowAddNew: true,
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