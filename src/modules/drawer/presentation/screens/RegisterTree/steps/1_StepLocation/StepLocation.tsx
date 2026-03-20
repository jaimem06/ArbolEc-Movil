import React, { useMemo, useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import SectionCard from '../../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../../components/FormPrimitives';
import MapComponent from '@components/MapComponent';
import { colors, spacing } from '@styles/theme';
import { OFFLINE_MAP_CONFIG, OfflineMapService } from '@utils/offlineMapService';
import { RegisterTreeForm } from '../../types';
import SliderInput from '../../components/SliderInput';
import { useStepLocationSelects } from '../../hooks/useStepLocationSelects';

import { useScreenDimensions } from '../../../../hooks/useScreenDimensions';
import { styles } from './StepLocation.styles';

interface StepLocationProps {
  form: RegisterTreeForm;
  setF: (field: string, value: any) => void;
  setPicker: (config: any) => void;
  selectedLocation: any;
  setMapVisible: (visible: boolean) => void;
  getCurrentLocation: () => void;
  useOnlineCatalogs?: boolean;
}

const OFFLINE_PACK_NAME = 'Loja_Offline';

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export default function StepLocation({
  form, setF, setPicker, setMapVisible, getCurrentLocation, useOnlineCatalogs = false
}: StepLocationProps) {
  const { isTablet } = useScreenDimensions();
  const { loading: loadingSites, error: errorSites, siteOptions } = useStepLocationSelects(useOnlineCatalogs);

  // Ref para cancelar operaciones async cuando el componente se desmonta
  const isMountedRef = useRef(true);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Obtener ubicación automáticamente al montar el componente
  useEffect(() => {
    if (!form.lat || !form.lng || form.lat === '' || form.lng === '') {
      getCurrentLocation();
    }
  }, []);

  // Estado para descarga de mapa
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string>('');
  const [hasOfflineMap, setHasOfflineMap] = useState(false);

  useEffect(() => {
    const check = async () => {
      const exists = await OfflineMapService.checkPackExists(OFFLINE_PACK_NAME);
      if (isMountedRef.current) setHasOfflineMap(exists);
    };
    check();
  }, []);

  const handleDownloadMap = useCallback(async () => {
    if (downloadProgress !== null) return;

    setDownloadStatus('Iniciando...');
    setDownloadProgress(0);

    try {
      await OfflineMapService.downloadMap(
        OFFLINE_PACK_NAME,
        (percentage: number, status: string) => {
          if (!isMountedRef.current) return;

          setDownloadProgress(percentage);
          setDownloadStatus(status);
          if (percentage === 100) {
            setHasOfflineMap(true);
            setTimeout(() => {
              if (isMountedRef.current) setDownloadProgress(null);
            }, 2000);
          }
        }
      );
    } catch (e) {
      if (!isMountedRef.current) return;
      setDownloadStatus('Error descarga');
      setTimeout(() => {
        if (isMountedRef.current) setDownloadProgress(null);
      }, 2000);
    }
  }, [downloadProgress]);

  // Debounce de coordenadas para evitar recrear el mapa en cada keystroke
  const debouncedLat = useDebouncedValue(form.lat, 800);
  const debouncedLng = useDebouncedValue(form.lng, 800);

  const previewCenter = useMemo((): [number, number] | undefined => {
    const lat = parseFloat(debouncedLat);
    const lng = parseFloat(debouncedLng);
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) return [lng, lat];
    return undefined;
  }, [debouncedLat, debouncedLng]);

  // Key estable para el mapa: solo cambia cuando el centro debounced cambia
  const mapKey = useMemo(() => {
    if (!previewCenter) return 'no-location';
    const roundedLng = previewCenter[0].toFixed(7);
    const roundedLat = previewCenter[1].toFixed(7);
    return `${roundedLng}-${roundedLat}`;
  }, [previewCenter]);

  const miniMapHeight = isTablet ? 550 : 200;

  const miniMapBorderColor = previewCenter
    ? colors.primary.green
    : 'rgba(160, 230, 126, 0.3)';

  return (
    <View style={styles.container}>
      <SectionCard title="Ubicación Geográfica" icon="location-on" subtitle="Coordenadas y datos del sitio">
        {/* --- LABEL Y BOTÓN GPS --- */}
        <View style={styles.locationSection}>
          <View style={styles.headerRow}>
            <Label text="Ubicación en el mapa" help="Usa el GPS o toca el mapa:" />

            <TouchableOpacity
              onPress={getCurrentLocation}
              activeOpacity={0.85}
              style={styles.gpsButton}>
              <MaterialIcons name="my-location" size={isTablet ? 24 : 16} color={colors.primary.dark} />
              <Text style={[
                styles.gpsButtonText,
                { fontSize: isTablet ? 14 : spacing.md },
              ]}>
                Usar GPS
              </Text>
            </TouchableOpacity>
          </View>
          {/* --- OFFLINE MAP BUTTON --- */}
          <View style={styles.offlineSection}>
            {hasOfflineMap ? (
              <View style={styles.offlineAvailable}>
                <MaterialIcons name="check-circle" size={16} color={colors.primary.green} />
                <Text style={styles.offlineAvailableText}>Mapa offline disponible</Text>
              </View>
            ) : (
              <TouchableOpacity
                onPress={handleDownloadMap}
                disabled={downloadProgress !== null}
                style={[
                  styles.offlineDownloadButton,
                  { opacity: downloadProgress !== null ? 0.7 : 1 },
                ]}
              >
                <MaterialIcons
                  name={downloadProgress !== null ? "downloading" : "cloud-download"}
                  size={16}
                  color={colors.primary.green}
                />
                <Text style={styles.offlineButtonText}>
                  {downloadProgress !== null
                    ? `Descargando ${Math.round(downloadProgress)}%`
                    : "Descargar Mapa Offline (Loja)"}
                </Text>
              </TouchableOpacity>
            )}
            {downloadStatus !== '' && downloadProgress !== null && downloadProgress !== 100 && (
              <Text style={styles.downloadStatusText}>
                {downloadStatus}
              </Text>
            )}
          </View>

          {/* --- MINI MAPA --- */}
          <TouchableOpacity
            onPress={() => setMapVisible(true)}
            activeOpacity={0.9}
            style={[
              styles.miniMapContainer,
              { height: miniMapHeight, borderColor: miniMapBorderColor },
            ]}>
            {previewCenter ? (
              <>
                <MapComponent
                  key={mapKey}
                  mapStyle={OFFLINE_MAP_CONFIG.STYLE_URL}
                  initialCenter={previewCenter}
                  initialZoom={18}
                  maxZoomLevel={OFFLINE_MAP_CONFIG.MAX_ZOOM}
                  containerStyle={{ flex: 1 }}
                  loadTrees={false}
                  loadingEnabled={false}
                  scrollEnabled={false}
                  zoomEnabled={false}
                  pitchEnabled={false}
                  rotateEnabled={false}
                />
                <View
                  style={styles.mapMarkerOuter}
                  pointerEvents="none">
                  <View style={styles.mapMarkerInner}>
                  </View>
                </View>
                <View style={styles.mapInfoBar}>
                  <MaterialIcons name="info-outline" size={16} color={colors.primary.green} />
                  <Text style={styles.mapInfoText}>
                    Toca para ajustar la ubicación.
                  </Text>
                </View>
              </>
            ) : (
              <View style={styles.emptyMapContainer}>
                <View style={styles.emptyMapIcon}>
                  <MaterialIcons name="map" size={40} color={colors.primary.green} />
                </View>
                <Text style={styles.emptyMapTitle}>
                  Sin ubicación seleccionada
                </Text>
                <Text style={styles.emptyMapSubtitle}>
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
          <Col>
            <Label text="Sitio" required={true} />
            <Select
              value={form.sitio}
              placeholder="Seleccionar sitio"
              onPress={() => setPicker({
                open: true,
                field: 'sitio',
                options: siteOptions,
              })}
            />
          </Col>
        </Row>

        <Row>
          <Col>
            <Label text="Referencia de ubicación" />
            <Input
              value={form.referencia_ubicacion || ''}
              onChangeText={(t: string) => setF('referencia_ubicacion', t)}
              placeholder="Ej: Frente al parque central, lado norte"
              multiline
              numberOfLines={2}
            />
          </Col>
        </Row>

        <Row>
          <Col>
            <Label text="Prioridad de atención" />
            <Select
              value={form.prioridadAtencion || ''}
              placeholder="Seleccionar prioridad"
              onPress={() => setPicker({
                open: true,
                field: 'prioridadAtencion',
                options: [
                  { label: 'Baja', value: 'baja' },
                  { label: 'Media', value: 'media' },
                  { label: 'Alta', value: 'alta' },
                  { label: 'Urgente', value: 'urgente' },
                ],
              })}
            />
          </Col>
        </Row>
      </SectionCard>
    </View>
  );
}
