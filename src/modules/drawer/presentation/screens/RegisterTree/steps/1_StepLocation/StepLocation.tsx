import React, { useMemo, useEffect, useState, useRef, useCallback } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, LayoutChangeEvent, InteractionManager, ActivityIndicator, Platform } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useMapStore } from '@store/index'
import { MaterialIcons } from '@expo/vector-icons'
import SectionCard from '../../components/SectionCard'
import { Row, Col, Label, Input, Select } from '../../components/FormPrimitives'
import MapComponent, { TreeLocation } from '@components/MapComponent'
import { colors, spacing } from '@styles/theme'
import {
  OFFLINE_MAP_CONFIG,
  OfflineMapService,
  getOfflineMapPackVersion,
} from '@utils/offlineMapService'
import {
  getCurrentTenantMapConfig,
  getUnresolvedTenantMapConfig,
  syncTenantBoundaryFromApi,
} from '@utils/tenantMapConfig'
import { isPointInsideBoundary, isValidLngLat } from '@utils/geoBoundaryUtils'
import { RegisterTreeForm } from '../../types'
import SliderInput from '../../components/SliderInput'
import { useStepLocationSelects } from '../../hooks/useStepLocationSelects'
import { getRegisterMapTreeLocations } from '../../data/registerMapTreeLocationService'

import { useScreenDimensions } from '../../../../hooks/useScreenDimensions'
import { styles } from './StepLocation.styles'

interface StepLocationProps {
  form: RegisterTreeForm
  setF: (field: string, value: any) => void
  setPicker: (config: any) => void
  selectedLocation: any
  setMapVisible: (visible: boolean) => void
  mapVisible?: boolean
  getCurrentLocation: () => void
  onCoordinateManualChange: () => void
  onAltitudeChange: (value: string) => void
  altitudeStatus: 'idle' | 'loading' | 'offline' | 'error'
  isEditMode?: boolean
  onFieldLayout?: (fieldKey: string, y: number) => void
  isResolvingCode?: boolean
  codeConfirmedOnline?: boolean
  codeConflictWarning?: string | null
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
  form,
  setF,
  setPicker,
  setMapVisible,
  mapVisible = false,
  getCurrentLocation,
  onCoordinateManualChange,
  onAltitudeChange,
  altitudeStatus,
  isEditMode = false,
  onFieldLayout,
  isResolvingCode = false,
  codeConfirmedOnline = false,
  codeConflictWarning = null,
}: StepLocationProps) {
  const { isTablet } = useScreenDimensions()
  const { inventoryCameraState } = useMapStore()
  const {
    loading: loadingSites,
    error: errorSites,
    siteOptions,
    zoneTypeOptions,
    siteTypeOptions,
  } = useStepLocationSelects()
  const selectedSiteEstadoValidacion = useMemo(() => {
    if (form.sitioEstadoValidacion) return form.sitioEstadoValidacion

    const siteValue = (form.sitioLabel || form.sitio || '').trim().toLowerCase()
    if (!siteValue) return undefined

    return siteOptions.find(option => option.label.trim().toLowerCase() === siteValue)
      ?.estadoValidacion
  }, [form.sitio, form.sitioEstadoValidacion, form.sitioLabel, siteOptions])

  const normalizeCoordinateText = (text: string) => {
    const compact = text.replace(/\s+/g, '').replace(/,/g, '.')
    const sign = compact.startsWith('-') ? '-' : ''
    const unsigned = compact.replace(/-/g, '').replace(/[^0-9.]/g, '')
    const [integerPart, ...decimalParts] = unsigned.split('.')

    if (decimalParts.length === 0) return `${sign}${integerPart}`
    return `${sign}${integerPart}.${decimalParts.join('')}`
  }

  const coordinateKeyboardType = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'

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

  // Árboles del tenant + registros locales para mostrar en el minimapa
  const [localTreeData, setLocalTreeData] = useState<TreeLocation[]>([])

  const loadTenantMapConfig = useCallback(() => {
    let active = true
    ;(async () => {
      const config = await getCurrentTenantMapConfig({ allowDefaultFallback: false })
      if (!active || !isMountedRef.current) return
      let resolvedConfig = config
      if (!config.boundaryGeoJson && config.tenantId) {
        const boundaryFromApi = await syncTenantBoundaryFromApi(config.tenantId, {
          requireAreaBoundary: true,
        })
        if (!active || !isMountedRef.current) return
        if (boundaryFromApi) {
          resolvedConfig = {
            ...config,
            boundaryGeoJson: boundaryFromApi,
          }
        }
      }
      setTenantMapConfig(resolvedConfig)
    })().catch(error => {
      console.warn('[StepLocation] Failed to load tenant map config:', error)
    })

    return () => {
      active = false
    }
  }, [])

  useFocusEffect(loadTenantMapConfig)

  const loadRegisterMapTrees = useCallback(() => {
    let active = true
    ;(async () => {
      const locations = await getRegisterMapTreeLocations(tenantMapConfig.tenantId ?? undefined)
      if (!active || !isMountedRef.current) return
      setLocalTreeData(locations)
    })().catch(() => {
      if (active && isMountedRef.current) {
        setLocalTreeData([])
      }
    })

    return () => {
      active = false
    }
  }, [tenantMapConfig.tenantId])

  useFocusEffect(loadRegisterMapTrees)

  useEffect(() => {
    const check = async () => {
      const exists = await OfflineMapService.checkPackExists(
        tenantMapConfig.packName,
        getOfflineMapPackVersion(tenantMapConfig.mapVersion),
        OFFLINE_MAP_CONFIG.STYLE_URL,
      )
      if (isMountedRef.current) setHasOfflineMap(exists)
    }
    check()
  }, [tenantMapConfig.mapVersion, tenantMapConfig.packName])

  // Debounce de coordenadas para evitar recrear el mapa en cada keystroke
  const debouncedLat = useDebouncedValue(form.lat, 800)
  const debouncedLng = useDebouncedValue(form.lng, 800)

  const previewCenter = useMemo((): [number, number] | undefined => {
    const lat = parseFloat(debouncedLat)
    const lng = parseFloat(debouncedLng)
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) return [lng, lat]
    return undefined
  }, [debouncedLat, debouncedLng])

  const currentCoordinate = useMemo((): [number, number] | null => {
    const latRaw = String(form.lat ?? '').trim()
    const lngRaw = String(form.lng ?? '').trim()
    if (!latRaw || !lngRaw) return null

    const lat = Number(latRaw)
    const lng = Number(lngRaw)
    const coordinate: [number, number] = [lng, lat]

    return isValidLngLat(coordinate) ? coordinate : null
  }, [form.lat, form.lng])

  const isOutsideTenantBoundary = useMemo(() => {
    if (!currentCoordinate || !tenantMapConfig.boundaryGeoJson) return false
    return !isPointInsideBoundary(currentCoordinate, tenantMapConfig.boundaryGeoJson)
  }, [currentCoordinate, tenantMapConfig.boundaryGeoJson])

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
                  key={
                    previewCenter
                      ? `${previewCenter[0].toFixed(4)}_${previewCenter[1].toFixed(4)}`
                      : 'no-location'
                  }
                  mapStyle={OFFLINE_MAP_CONFIG.STYLE_URL}
                  boundaryGeoJson={tenantMapConfig.boundaryGeoJson}
                  initialCenter={previewCenter}
                  initialZoom={inventoryCameraState?.zoom ?? 18}
                  initialBearing={inventoryCameraState?.bearing}
                  initialPitch={inventoryCameraState?.pitch}
                  minZoomLevel={OFFLINE_MAP_CONFIG.MIN_ZOOM}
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
                  animationMode={inventoryCameraState ? 'none' : 'moveTo'}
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
                  minZoomLevel={OFFLINE_MAP_CONFIG.MIN_ZOOM}
                  maxZoomLevel={OFFLINE_MAP_CONFIG.MAX_ZOOM}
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
          <View style={styles.temporaryCodeField}>
            <View style={styles.temporaryCodeLabelRow}>
              <MaterialIcons
                name="tag"
                size={isTablet ? 22 : 16}
                color={colors.primary.dark}
              />
              <Text style={[styles.temporaryCodeLabel, isTablet && styles.temporaryCodeLabelTablet]}>
                Código del Árbol
              </Text>
              <View style={{ flex: 1 }} />
              {isResolvingCode ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <ActivityIndicator size="small" color={colors.primary.dark} />
                  <Text style={[styles.temporaryCodeLabel, { fontWeight: '400', textTransform: 'none' }]}>
                    Verificando...
                  </Text>
                </View>
              ) : codeConfirmedOnline ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <MaterialIcons name="cloud-done" size={isTablet ? 18 : 14} color={colors.primary.dark} />
                  <Text style={[styles.temporaryCodeLabel, { fontWeight: '400', textTransform: 'none' }]}>
                    Confirmado
                  </Text>
                </View>
              ) : form.codigoFinal ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <MaterialIcons name="cloud-off" size={isTablet ? 18 : 14} color={colors.text.medium} />
                  <Text style={[styles.temporaryCodeLabel, { fontWeight: '400', textTransform: 'none', color: colors.text.medium }]}>
                    Calculado offline
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              style={[styles.temporaryCodeValue, isTablet && styles.temporaryCodeValueTablet]}
              numberOfLines={1}
            >
              {form.codigoFinal || 'Se generará al elegir ubicación'}
            </Text>
            {codeConflictWarning ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 6 }}>
                <MaterialIcons name="warning" size={14} color="#e67e22" style={{ marginTop: 2 }} />
                <Text style={[styles.temporaryCodeLabel, { fontWeight: '400', textTransform: 'none', color: '#e67e22', flex: 1 }]}>
                  {codeConflictWarning}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <Row>
          <Col onLayout={handleFieldLayout('lat')}>
            <Label text="Latitud" required={true} />
            <Input
              value={form.lat}
              onChangeText={(t: string) => {
                setF('lat', normalizeCoordinateText(t))
                onCoordinateManualChange()
              }}
              placeholder="Ingresa la latitud"
              keyboardType={coordinateKeyboardType}
            />
          </Col>
          <Col onLayout={handleFieldLayout('lng')}>
            <Label text="Longitud" required={true} />
            <Input
              value={form.lng}
              onChangeText={(t: string) => {
                setF('lng', normalizeCoordinateText(t))
                onCoordinateManualChange()
              }}
              placeholder="Ingresa la longitud"
              keyboardType={coordinateKeyboardType}
            />
          </Col>
        </Row>
        {isOutsideTenantBoundary ? (
          <View style={styles.coordinateBoundaryAlert}>
            <MaterialIcons name="warning" size={16} color={colors.status.warning || '#e67e22'} />
            <Text style={styles.coordinateBoundaryAlertText}>
              Fuera de límites permitidos.
            </Text>
          </View>
        ) : null}
        <Row>
          <Col>
            <Label text="Altitud (m s.n.m.)" />
            <SliderInput
              value={form.altitud}
              onChange={onAltitudeChange}
              placeholder="Ingresa la altitud"
              min={0}
              max={5000}
              step={1}
            />
            {altitudeStatus === 'loading' ? (
              <View style={styles.altitudeHintRow}>
                <ActivityIndicator size="small" color={colors.text.medium} />
                <Text style={styles.altitudeHintText}>Calculando altitud…</Text>
              </View>
            ) : altitudeStatus === 'offline' ? (
              <View style={styles.altitudeHintRow}>
                <MaterialIcons name="cloud-off" size={14} color={colors.status.warningDark} />
                <Text style={[styles.altitudeHintText, styles.altitudeHintTextWarning]}>
                  Sin conexión: altitud no actualizada
                </Text>
              </View>
            ) : altitudeStatus === 'error' ? (
              <View style={styles.altitudeHintRow}>
                <MaterialIcons name="error-outline" size={14} color={colors.status.warningDark} />
                <Text style={[styles.altitudeHintText, styles.altitudeHintTextWarning]}>
                  No se pudo obtener la altitud
                </Text>
              </View>
            ) : null}
          </Col>
        </Row>

        {/* --- DATOS DEL SITIO --- */}
        <Row title="Datos del Sitio">
          <Col onLayout={handleFieldLayout('sitio')}>
            <Label text="Sitio" required={true} />
            <Select
              value={form.sitioLabel || ''}
              placeholder="Seleccionar sitio"
              badgeLabel={selectedSiteEstadoValidacion === 'pendiente' ? 'Nuevo' : undefined}
              onPress={() =>
                setPicker({
                  open: true,
                  field: 'sitio',
                  displayName: 'Sitio',
                  options: siteOptions,
                  allowAddNew: true,
                  addNewLabel: 'Agregar nuevo sitio',
                })
              }
            />
          </Col>
        </Row>

        <Row>
          <Col onLayout={handleFieldLayout('referencia_ubicacion')}>
            <Label text="Referencia de Ubicación" required={true} />
            <Input
              value={form.referencia_ubicacion || ''}
              onChangeText={(t: string) => setF('referencia_ubicacion', t)}
              placeholder="Dato adicional para ubicar el Árbol"
              multiline
              numberOfLines={2}
            />
          </Col>
        </Row>

      </SectionCard>

      {/* Clasificación del Sitio */}
      <SectionCard
        title="Clasificación del Sitio"
        icon="category"
        subtitle="Tipo de eje verde y emplazamiento">
        <Row>
          <Col onLayout={handleFieldLayout('ejeVerde')}>
            <Label text="Eje Verde" required={true} />
            <Select
              value={form.ejeVerde || ''}
              placeholder="Seleccionar eje verde"
              onPress={() =>
                setPicker({
                  open: true,
                  field: 'ejeVerde',
                  displayName: 'Eje Verde',
                  options: zoneTypeOptions,
                  hideSearch: true,
                })
              }
            />
          </Col>
          <Col onLayout={handleFieldLayout('emplazamiento')}>
            <Label text="Emplazamiento" required={true} />
            <Select
              value={form.emplazamiento || ''}
              placeholder="Seleccionar emplazamiento"
              onPress={() =>
                setPicker({
                  open: true,
                  field: 'emplazamiento',
                  displayName: 'Emplazamiento',
                  options: siteTypeOptions,
                })
              }
            />
          </Col>
        </Row>
      </SectionCard>
    </View>
  )
}
