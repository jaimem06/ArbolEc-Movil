import React, { useMemo, useEffect, useState, useRef, useCallback } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, LayoutChangeEvent, ActivityIndicator, Platform } from 'react-native'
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
import { isValidLngLat, isPointInsideBoundary } from '@utils/geoBoundaryUtils'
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
  useOnlineCatalogs?: boolean
  onCoordinateManualChange?: () => void
  onAltitudeChange?: (value: string) => void
  altitudeStatus?: 'idle' | 'loading' | 'offline' | 'error'
  isEditMode?: boolean
  onFieldLayout?: (fieldKey: string, y: number) => void
  isResolvingCode?: boolean
  codeConfirmedOnline?: boolean
  codeConflictWarning?: string | null
}

// Cache en memoria del boundary por tenant (scope de sesión, no se persiste en AsyncStorage). Evita
// re-pedirlo a la API en cada visita al step. `null` = ya se intentó y no vino (no reintentar en sesión).
const boundaryCacheByTenant = new Map<number, any>()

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
  useOnlineCatalogs = false,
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
  } = useStepLocationSelects(useOnlineCatalogs)

  // Estado de validación del sitio seleccionado, resuelto por nombre contra el catálogo:
  // alimenta el badge "Nuevo" cuando el sitio fue creado offline y aún no llegó al servidor.
  const selectedSiteEstadoValidacion = useMemo(() => {
    const siteValue = (form.sitioLabel || form.sitio || '').trim().toLowerCase()
    if (!siteValue) return undefined
    return siteOptions.find(option => option.label.trim().toLowerCase() === siteValue)
      ?.estadoValidacion
  }, [form.sitio, form.sitioLabel, siteOptions])

  // Ref para cancelar operaciones async cuando el componente se desmonta
  const isMountedRef = useRef(true)

  useEffect(() => {
    return () => {
      isMountedRef.current = false
    }
  }, [])

  // Montaje diferido del mini-mapa: el Mapbox (GL + estilo + tiles) es lo más caro de este step y
  // montarlo en el primer commit retrasa el paint de los campos. Se difiere hasta que el hilo JS queda
  // libre (requestIdleCallback), así el step aparece de inmediato y el mapa entra un momento después.
  const [mapMountEnabled, setMapMountEnabled] = useState(false)
  useEffect(() => {
    // requestIdleCallback (con timeout de respaldo) en vez de InteractionManager (deprecado): monta el
    // mapa cuando el hilo JS queda libre tras la transición de entrada, o a los 500ms como máximo.
    const handle = requestIdleCallback(
      () => {
        if (isMountedRef.current) setMapMountEnabled(true)
      },
      { timeout: 500 },
    )
    return () => cancelIdleCallback(handle)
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
        // Cache en memoria por tenant: getCurrentTenantMapConfig no siempre trae el boundary y
        // useFocusEffect dispara en cada visita al step → sin esto se pedía a la API repetidamente.
        // Se cachea el resultado (o el fallo) para no repetir la llamada de red en la sesión.
        const cached = boundaryCacheByTenant.get(config.tenantId)
        if (cached !== undefined) {
          if (cached) resolvedConfig = { ...config, boundaryGeoJson: cached }
        } else {
          const boundaryFromApi = await syncTenantBoundaryFromApi(config.tenantId, {
            requireAreaBoundary: true,
          })
          if (!active || !isMountedRef.current) return
          boundaryCacheByTenant.set(config.tenantId, boundaryFromApi ?? null)
          if (boundaryFromApi) {
            resolvedConfig = {
              ...config,
              boundaryGeoJson: boundaryFromApi,
            }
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
        tenantMapConfig.packName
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
    if (isNaN(lat) || isNaN(lng) || lat === 0 || lng === 0) return undefined
    // Guard de rango (lng ∈ [-180,180], lat ∈ [-90,90]): una coordenada malformada (p.ej. un decimal
    // perdido: -4.03 → -40352185) haría crashear el flyTo del mapa nativo (Mapbox valida el rango).
    // Al no ser válida, se trata como "sin ubicación" y no se pasa al mapa.
    if (!isValidLngLat([lng, lat])) return undefined
    return [lng, lat]
  }, [debouncedLat, debouncedLng])

  // Center de fallback validado para el mapa: nunca pasar una coordenada fuera de rango a la cámara
  // (inventoryCameraState o tenantMapConfig podrían venir corruptos). Solo se usa cuando no hay preview.
  const fallbackMapCenter = useMemo((): [number, number] | undefined => {
    const candidates = [inventoryCameraState?.center, tenantMapConfig.center]
    return candidates.find(c => isValidLngLat(c)) as [number, number] | undefined
  }, [inventoryCameraState?.center, tenantMapConfig.center])

  // Validación de límites: avisa si la coordenada (válida) cae fuera del boundary del tenant. No bloquea
  // aquí (el registro valida contra el boundary al enviar); es una señal temprana para el técnico.
  const isOutsideTenantBoundary = useMemo(() => {
    if (!previewCenter || !tenantMapConfig.boundaryGeoJson) return false
    return !isPointInsideBoundary(previewCenter, tenantMapConfig.boundaryGeoJson)
  }, [previewCenter, tenantMapConfig.boundaryGeoJson])

  // Normaliza la entrada de coordenadas: coma → punto, solo dígitos y punto, colapsa puntos dobles y
  // preserva el signo. Evita caracteres inválidos y coordenadas malformadas (paridad con el source).
  const normalizeCoordinateText = (text: string) => {
    const compact = text.replace(/\s+/g, '').replace(/,/g, '.')
    const sign = compact.startsWith('-') ? '-' : ''
    const unsigned = compact.replace(/-/g, '').replace(/[^0-9.]/g, '')
    const [integerPart, ...decimalParts] = unsigned.split('.')
    if (decimalParts.length === 0) return `${sign}${integerPart}`
    return `${sign}${integerPart}.${decimalParts.join('')}`
  }

  // iOS 'numeric' no ofrece punto/menos con fiabilidad; 'numbers-and-punctuation' sí. Android 'numeric' ok.
  const coordinateKeyboardType = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'

  const miniMapHeight = isTablet ? 250 : 200

  const miniMapBorderColor = previewCenter
    ? colors.primary.green
    : 'rgba(160, 230, 126, 0.3)'

  const handleFieldLayout = (fieldKey: string) => (event: LayoutChangeEvent) => {
    onFieldLayout?.(fieldKey, event.nativeEvent.layout.y)
  }

  const openMapModal = () => {
    setTimeout(() => {
      if (isMountedRef.current) setMapVisible(true)
    }, 0)
  }

  return (
    <View style={styles.container}>
      <SectionCard
        section="step-0"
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
            {!mapMountEnabled ? (
              // Montaje diferido del Mapbox: el step pinta sus campos al instante y el mapa (costoso:
              // GL + estilo + tiles) se monta cuando el hilo JS queda libre (requestIdleCallback), no en
              // el mismo commit. Placeholder liviano mientras tanto.
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <ActivityIndicator color={colors.primary.green} />
              </View>
            ) : (
              // UN SOLO MapComponent (vista previa). Al aparecer/cambiar la coordenada NO se remonta:
              // recentra la cámara vía initialCenter (cameraRef.setCamera). Antes había dos instancias
              // (sin-ubicación / ubicado) → cambiar entre ellas remontaba el mapa en el momento del GPS.
              // El tap sobre toda el área abre el mapa COMPLETO (MapModal), manteniendo esto como preview.
              <>
                <MapComponent
                  mapStyle={OFFLINE_MAP_CONFIG.STYLE_URL}
                  boundaryGeoJson={tenantMapConfig.boundaryGeoJson}
                  initialCenter={previewCenter ?? fallbackMapCenter}
                  initialZoom={inventoryCameraState?.zoom ?? (previewCenter ? 18 : 14)}
                  initialBearing={inventoryCameraState?.bearing}
                  initialPitch={previewCenter ? inventoryCameraState?.pitch : undefined}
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
                  animationMode={previewCenter ? (inventoryCameraState ? 'none' : 'moveTo') : 'none'}
                />
                {previewCenter ? (
                  <>
                    <View style={styles.mapMarkerOuter} pointerEvents="none">
                      <View style={styles.mapMarkerInner}></View>
                    </View>
                    <View style={styles.mapInfoBar} pointerEvents="none">
                      <MaterialIcons name="info-outline" size={16} color={colors.primary.green} />
                      <Text style={styles.mapInfoText}>Toca para ajustar la ubicación.</Text>
                      {hasOfflineMap && (
                        <View style={styles.offlineAvailable}>
                          <MaterialIcons name="check-circle" size={14} color={colors.primary.green} />
                          <Text style={styles.offlineAvailableText}>Mapa Offline Disponible</Text>
                        </View>
                      )}
                    </View>
                  </>
                ) : (
                  <>
                    <View
                      style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20, 44, 60, 0.58)' }]}
                      pointerEvents="none"
                    />
                    <View style={[StyleSheet.absoluteFill, styles.emptyMapContainer]} pointerEvents="none">
                      <View style={styles.emptyMapIcon}>
                        <MaterialIcons name="map" size={40} color={colors.primary.green} />
                      </View>
                      <Text style={styles.emptyMapTitle}>Sin ubicación seleccionada</Text>
                      <Text style={styles.emptyMapSubtitle}>Toca aquí o usa el botón GPS</Text>
                    </View>
                  </>
                )}
                {/* Expandir a mapa completo: captura el toque en toda el área del mini-mapa. */}
                <TouchableOpacity onPress={openMapModal} activeOpacity={0.9} style={StyleSheet.absoluteFill} />
              </>
            )}
          </View>
          <View style={styles.temporaryCodeField}>
            <View style={styles.temporaryCodeLabelRow}>
              <Text style={[styles.temporaryCodeLabel, isTablet && styles.temporaryCodeLabelTablet]}>
                Código del Árbol
              </Text>
              {isResolvingCode ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <ActivityIndicator size="small" color={colors.primary.dark} />
                  <Text style={[styles.temporaryCodeLabel, { fontWeight: '400', textTransform: 'none' }]}>
                    Verificando...
                  </Text>
                </View>
              ) : codeConfirmedOnline ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <MaterialIcons name="cloud-done" size={isTablet ? 18 : 14} color={colors.primary.green} />
                  <Text style={[styles.temporaryCodeLabel, { fontWeight: '400', textTransform: 'none' }]}>
                    Confirmado
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              style={[
                styles.temporaryCodeValue, 
                isTablet && styles.temporaryCodeValueTablet,
                !form.codigoFinal && { fontSize: 16, letterSpacing: 0, color: 'rgba(255,255,255,0.6)', fontWeight: '500' }
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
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
                onCoordinateManualChange?.()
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
                onCoordinateManualChange?.()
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
              onChange={(value) => onAltitudeChange?.(value)}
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
              // "Nuevo" = sitio creado offline aún sin pushear (estado 'pendiente' del catálogo).
              badgeLabel={selectedSiteEstadoValidacion === 'pendiente' ? 'Nuevo' : undefined}
              placeholder="Seleccionar sitio"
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
        section="step-0"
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
