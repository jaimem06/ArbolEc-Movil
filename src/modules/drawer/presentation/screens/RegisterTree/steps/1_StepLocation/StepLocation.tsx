import React, { useMemo, useEffect, useState, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, LayoutChangeEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import SectionCard from '../../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../../components/FormPrimitives';
import MapComponent, { TreeLocation } from '@components/MapComponent';
import { colors, spacing } from '@styles/theme';
import { OFFLINE_MAP_CONFIG, OfflineMapService } from '@utils/offlineMapService';
import { getCurrentTenantMapConfig, getDefaultTenantMapConfig } from '@utils/tenantMapConfig';
import { RegisterTreeForm } from '../../types';
import SliderInput from '../../components/SliderInput';
import { useStepLocationSelects } from '../../hooks/useStepLocationSelects';
import { getLocalTrees } from '../../data/localTreeService';
import { useMapStore } from '@store/slices/mapSlice';

import { useScreenDimensions } from '../../../../hooks/useScreenDimensions'
import { styles } from './StepLocation.styles'

interface StepLocationProps {
  form: RegisterTreeForm;
  setF: (field: string, value: any) => void;
  setPicker: (config: any) => void;
  selectedLocation: any;
  setMapVisible: (visible: boolean) => void;
  mapVisible?: boolean;
  getCurrentLocation: () => void;
  useOnlineCatalogs: boolean;
  isEditMode?: boolean;
  onFieldLayout?: (fieldKey: string, y: number) => void;
}


function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

export default function StepLocation({
  form, setF, setPicker, setMapVisible, mapVisible = false, getCurrentLocation, useOnlineCatalogs = false, isEditMode = false, onFieldLayout
}: StepLocationProps) {
  const { isTablet } = useScreenDimensions();
  const { inventoryCameraState } = useMapStore();
  const { loading: loadingSites, error: errorSites, siteOptions } = useStepLocationSelects(useOnlineCatalogs);

  // Ref para cancelar operaciones async cuando el componente se desmonta
  const isMountedRef = useRef(true)

  useEffect(() => {
    return () => {
      isMountedRef.current = false
    }
  }, [])

  // Estado para mapa offline
  const [hasOfflineMap, setHasOfflineMap] = useState(false)
  const [tenantMapConfig, setTenantMapConfig] = useState(getUnresolvedTenantMapConfig())

  // Árboles locales para mostrar en el minimapa
  const [rawTrees, setRawTrees] = useState<any[]>([]);

  useEffect(() => {
    getLocalTrees(tenantMapConfig.tenantId ?? undefined)
      .then((trees) => {
        if (!isMountedRef.current) return;
        setRawTrees(trees);
      })
      .catch(() => {});
  }, [tenantMapConfig.tenantId]);

  const localTreeData = useMemo((): TreeLocation[] => {
    return rawTrees
      .filter((t) => t.lat && t.lng && parseFloat(t.lat) !== 0 && parseFloat(t.lng) !== 0)
      .map((t) => ({
        id: String(t.id),
        code: t.acronimo || String(t.id),
        treeVerified: t.estadoRegistro === 'Verificado',
        lat: parseFloat(t.lat),
        lng: parseFloat(t.lng),
      }));
  }, [rawTrees]);

  useEffect(() => {
    const check = async () => {
      const exists = await OfflineMapService.checkPackExists(tenantMapConfig.packName)
      if (isMountedRef.current) setHasOfflineMap(exists)
    }
    check()
  }, [tenantMapConfig.packName])

  // Debounce de coordenadas para evitar recrear el mapa en cada keystroke
  const debouncedLat = useDebouncedValue(form.lat, 800)
  const debouncedLng = useDebouncedValue(form.lng, 800)

  const previewCenter = useMemo((): [number, number] | undefined => {
    const lat = parseFloat(debouncedLat)
    const lng = parseFloat(debouncedLng)
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) return [lng, lat]
    return undefined
  }, [debouncedLat, debouncedLng])

  const miniMapHeight = isTablet ? 250 : 200

  const miniMapBorderColor = previewCenter
    ? colors.primary.green
    : 'rgba(160, 230, 126, 0.3)'

  const handleFieldLayout = (fieldKey: string) => (event: LayoutChangeEvent) => {
    onFieldLayout?.(fieldKey, event.nativeEvent.layout.y)
  }

  const openMapModal = () => {
    InteractionManager.runAfterInteractions(() => {
      if (isMountedRef.current) setMapVisible(true)
    })
  }

  return (
    <View style={styles.container}>
      <SectionCard
        title="Ubicación Geográfica"
        icon="location-on"
        subtitle="Coordenadas y datos del sitio">
        {/* --- LABEL Y BOTÓN GPS --- */}
        <View style={styles.locationSection}>
          <View style={styles.headerRow}>
            <Label text="Ubicación en el mapa" help="Usa el GPS o toca el mapa:" />

            <TouchableOpacity
              onPress={getCurrentLocation}
              activeOpacity={0.85}
              style={styles.gpsButton}>
              <MaterialIcons
                name="my-location"
                size={isTablet ? 24 : 16}
                color={colors.primary.dark}
              />
              <Text
                style={[styles.gpsButtonText, { fontSize: isTablet ? 14 : spacing.md }]}>
                Usar GPS
              </Text>
            </TouchableOpacity>
          </View>
          {/* --- MINI MAPA --- */}
          <View
            style={[
              styles.miniMapContainer,
              { height: miniMapHeight, borderColor: miniMapBorderColor },
            ]}>
            {previewCenter ? (
              <>
                <MapComponent
                  mapStyle={OFFLINE_MAP_CONFIG.STYLE_URL}
                  initialCenter={inventoryCameraState?.center || previewCenter}
                  initialZoom={inventoryCameraState?.zoom || 18}
                  initialPitch={inventoryCameraState?.pitch || 0}
                  initialBearing={inventoryCameraState?.bearing || 0}
                  maxZoomLevel={OFFLINE_MAP_CONFIG.MAX_ZOOM}
                  containerStyle={{ flex: 1 }}
                  loadTrees={true}
                  data={localTreeData}
                  showTreeDetails={false}
                  loadingEnabled={false}
                  scrollEnabled={false}
                  zoomEnabled={false}
                  pitchEnabled={false}
                  rotateEnabled={false}
                  animationMode="none"
                />
                <View style={styles.mapMarkerOuter} pointerEvents="none">
                  <View style={styles.mapMarkerInner}></View>
                </View>
                <View style={styles.mapInfoBar} pointerEvents="none">
                  <MaterialIcons
                    name="info-outline"
                    size={16}
                    color={colors.primary.green}
                  />
                  <Text style={styles.mapInfoText}>Toca para ajustar la ubicación.</Text>
                  {hasOfflineMap && (
                    <View style={styles.offlineAvailable}>
                      <MaterialIcons
                        name="check-circle"
                        size={14}
                        color={colors.primary.green}
                      />
                      <Text style={styles.offlineAvailableText}>
                        Mapa Offline Disponible
                      </Text>
                    </View>
                  )}
                </View>
                {/* Overlay transparente para capturar el toque sin conflicto con el mapa */}
                <TouchableOpacity
                  onPress={openMapModal}
                  activeOpacity={0.9}
                  style={StyleSheet.absoluteFillObject}
                />
              </>
            ) : (
              <View style={{ flex: 1 }}>
                <MapComponent
                  mapStyle={OFFLINE_MAP_CONFIG.STYLE_URL}
                  boundaryGeoJson={tenantMapConfig.boundaryGeoJson}
                  initialCenter={inventoryCameraState?.center ?? tenantMapConfig.center}
                  initialZoom={inventoryCameraState?.zoom ?? 14}
                  initialBearing={inventoryCameraState?.bearing}
                  animationMode="none"
                  loadTrees={true}
                  data={localTreeData}
                  showTreeDetails={false}
                  loadingEnabled={false}
                  scrollEnabled={false}
                  zoomEnabled={false}
                  pitchEnabled={false}
                  rotateEnabled={false}
                  containerStyle={{ flex: 1 }}
                />
                <View
                  style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(20, 44, 60, 0.58)' }]}
                  pointerEvents="none"
                />
                <TouchableOpacity
                  onPress={openMapModal}
                  activeOpacity={0.9}
                  style={[StyleSheet.absoluteFillObject, styles.emptyMapContainer]}>
                  <View style={styles.emptyMapIcon}>
                    <MaterialIcons name="map" size={40} color={colors.primary.green} />
                  </View>
                  <Text style={styles.emptyMapTitle}>Sin ubicación seleccionada</Text>
                  <Text style={styles.emptyMapSubtitle}>Toca aquí o usa el botón GPS</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
        <Row>
          <Col onLayout={(e: LayoutChangeEvent) => onFieldLayout?.('lat', e.nativeEvent.layout.y)}>
            <Label text="Latitud" required={true} />
            <Input
              value={form.lat}
              onChangeText={(t: string) => setF('lat', t)}
              placeholder="Ingresa la latitud"
              keyboardType="numeric"
              section="step-1"
            />
          </Col>
          <Col onLayout={(e: LayoutChangeEvent) => onFieldLayout?.('lng', e.nativeEvent.layout.y)}>
            <Label text="Longitud" required={true} />
            <Input
              value={form.lng}
              onChangeText={(t: string) => setF('lng', t)}
              placeholder="Ingresa la longitud"
              keyboardType="numeric"
              section="step-1"
            />
          </Col>
        </Row>
        <Row>
          <Col>
            <Label text="Altitud (m s.n.m.)" />
            <SliderInput
              value={form.altitud}
              onChange={(t: string) => setF('altitud', t)}
              placeholder="Ingresa la altitud"
              min={0}
              max={5000}
              step={1}
            />
          </Col>
        </Row>

        {/* --- DATOS DEL SITIO --- */}
        <Row title="Datos del Sitio">
          <Col onLayout={(e: LayoutChangeEvent) => onFieldLayout?.('sitio', e.nativeEvent.layout.y)}>
            <Label text="Sitio" required={true} />
            <Select
              value={form.sitioLabel || ''}
              placeholder="Seleccionar sitio"
              onPress={() => setPicker({
                open: true,
                field: 'sitio',
                displayName: 'Sitio',
                options: siteOptions,
                allowAddNew: true,
              })}
              section="step-1"
            />
          </Col>
        </Row>

        <Row>
          <Col>
            <Label text="Referencia de Ubicación" />
            <Input
              value={form.referencia_ubicacion || ''}
              onChangeText={(t: string) => setF('referencia_ubicacion', t)}
              placeholder="Dato adicional para ubicar el Árbol"
              multiline
              numberOfLines={2}
              section="step-1"
            />
          </Col>
        </Row>

        {/* Prioridad de atención movida a StepRisks */}
      </SectionCard>
    </View>
  )
}
