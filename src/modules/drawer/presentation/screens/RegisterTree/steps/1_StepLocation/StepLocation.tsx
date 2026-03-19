import React, { useMemo, useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import SectionCard from '../../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../../components/FormPrimitives';
import MapComponent from '@components/MapComponent';
import { colors, spacing } from '@styles/theme';
import { useStep1Selects } from '../../hooks/useStep1Selects';
import { generateTreeCode, getLastSectionForSite } from '../../data/treeCodeService';
import { OFFLINE_MAP_CONFIG, OfflineMapService } from '@utils/offlineMapService';
import { findParroquiaByCoordinates } from '@utils/geoUtils';
import { showAlert } from '@components/Alerts';
import { StorageService } from '@utils/storage';
import { isAdmin } from '@modules/auth/data/authService';
import { RegisterTreeForm } from '../../types';
import SliderInput from '../../components/SliderInput';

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
  const { parishOptions, siteTypeOptions, siteOptions, sectionOptions } = useStep1Selects({
    parishId: form.parroquiaId,
    siteName: form.sitio,
    siteType: form.tipoSitio
  }, useOnlineCatalogs);
  const { isTablet } = useScreenDimensions();

  // Estado para loading del código
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);

  // Estado para verificar si el usuario es administrador
  const [isUserAdmin, setIsUserAdmin] = useState(false);

  // Ref para cancelar operaciones async cuando el componente se desmonta
  const isMountedRef = useRef(true);
  // Ref para cancelar generación de código (race condition)
  const codeGenerationRef = useRef(0);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Verificar si el usuario es administrador al montar el componente
  useEffect(() => {
    const checkAdminStatus = async () => {
      try {
        const token = await StorageService.getToken();
        if (token && isMountedRef.current) {
          setIsUserAdmin(isAdmin(token));
        }
      } catch (error) {
        console.error('Error checking admin status:', error);
        if (isMountedRef.current) setIsUserAdmin(false);
      }
    };
    checkAdminStatus();
  }, []);

  // Auto-detectar parroquia basándose en coordenadas GPS y polígonos GeoJSON
  const lastDetectedCoordsRef = useRef<string>('');

  useEffect(() => {
    const lat = parseFloat(form.lat);
    const lng = parseFloat(form.lng);
    if (isNaN(lat) || isNaN(lng) || lat === 0 || lng === 0) return;
    if (parishOptions.length === 0) return;

    // Evitar recalcular si las coordenadas no cambiaron
    const coordsKey = `${lat.toFixed(6)},${lng.toFixed(6)}`;
    if (coordsKey === lastDetectedCoordsRef.current) return;
    lastDetectedCoordsRef.current = coordsKey;

    const parroquiaName = findParroquiaByCoordinates(lat, lng);

    if (!parroquiaName) {
      showAlert({
        title: 'Ubicación fuera del área',
        message: 'Las coordenadas actuales no se encuentran dentro de ninguna parroquia en el mapa. Seleccionar parroquia manualmente.',
        variant: 'warning',
        buttonText: 'Entendido',
      });
      return;
    }

    const match = parishOptions.find(
      (opt) => opt.label.toLowerCase() === parroquiaName.toLowerCase()
    );
    if (match) {
      // Solo actualizar si la parroquia cambió
      if (form.parroquia !== match.label) {
        setF('parroquiaId', match.value);
        setF('parroquia', match.label);
      }
    }
  }, [form.lat, form.lng, parishOptions, setF, form.parroquia]);

  // Obtener ubicación automáticamente al montar el componente
  useEffect(() => {
    // Obtener ubicación si no hay coordenadas establecidas
    if (!form.lat || !form.lng || form.lat === '' || form.lng === '') {
      getCurrentLocation();
    }
  }, []);

  // Función para generar el código automáticamente
  const handleGenerateCode = useCallback(async () => {
    if (!form.sitio) return;

    const currentGeneration = ++codeGenerationRef.current;
    setIsGeneratingCode(true);
    try {
      const code = await generateTreeCode(form.sitio, form.seccion || '');
      // Solo actualizar si esta es la generación más reciente y el componente sigue montado
      if (currentGeneration === codeGenerationRef.current && isMountedRef.current) {
        setF('acronimo', code);
      }
    } catch (error) {
      console.error('Error generating tree code:', error);
    } finally {
      if (currentGeneration === codeGenerationRef.current && isMountedRef.current) {
        setIsGeneratingCode(false);
      }
    }
  }, [form.sitio, form.seccion, setF]);

  // Auto-generar código cuando cambia el sitio o la sección
  useEffect(() => {
    if (form.sitio && form.sitio.trim() !== '') {
      handleGenerateCode();
    }
  }, [form.sitio, form.seccion, handleGenerateCode]);

  // Cargar última sección usada cuando se selecciona un sitio
  useEffect(() => {
    const loadLastSection = async () => {
      if (form.sitio && !form.seccion) {
        const lastSection = await getLastSectionForSite(form.sitio);
        if (lastSection && isMountedRef.current) {
          setF('seccion', lastSection);
        }
      }
    };
    loadLastSection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.sitio]); // Intencional: solo cuando cambia sitio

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
    if (downloadProgress !== null) return; // Ya descargando

    setDownloadStatus('Iniciando...');
    setDownloadProgress(0);

    try {
      await OfflineMapService.downloadMap(
        OFFLINE_PACK_NAME,
        (percentage: number, status: string) => {
          if (!isMountedRef.current) return; // Guard contra setState en componente desmontado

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
    // Redondear a 7 decimales (~1.1 centímetros precisión) para evitar re-mount por micro cambios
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
        <Label text="Código de Árbol:" />
        <View style={styles.codeRow}>
          <View style={styles.codeInputWrapper}>
            <Input
              value={form.acronimo || ''}
              onChangeText={(t: string) => setF('acronimo', t)}
              placeholder={isGeneratingCode ? 'Generando...' : 'Código del árbol'}
              editable={!isGeneratingCode}
            />
          </View>
          <TouchableOpacity
            onPress={handleGenerateCode}
            disabled={isGeneratingCode || !form.sitio}
            activeOpacity={0.7}
            style={[
              styles.refreshButton,
              {
                backgroundColor: form.sitio ? colors.primary.green : colors.text.medium,
                opacity: isGeneratingCode ? 0.7 : 1,
              },
            ]}
          >
            {isGeneratingCode ? (
              <ActivityIndicator size="small" color={colors.primary.dark} />
            ) : (
              <MaterialIcons name="refresh" size={20} color={colors.primary.dark} />
            )}
          </TouchableOpacity>
        </View>
        <Row title="Datos del Sitio">
          <Col>
            <Label text="Parroquia" required={true} />
            <Select
              value={form.parroquia}
              placeholder="Seleccionar parroquia"
              onPress={() => setPicker({
                open: true,
                field: 'parroquia',
                options: isUserAdmin
                  ? [...parishOptions, { label: '+ Agregar nueva parroquia', value: '__ADD_NEW__' }]
                  : parishOptions,
                relatedFields: ['tipoSitio', 'sitio', 'seccion', 'acronimo'],
                isAdminField: isUserAdmin,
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
      </SectionCard>
    </View>
  );
}