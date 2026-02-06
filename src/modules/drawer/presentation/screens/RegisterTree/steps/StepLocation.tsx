import React, { useMemo, useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Animated, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import MapboxGL from '@rnmapbox/maps';
import SectionCard from '../components/SectionCard';
import { Row, Col, Label, Input, Select } from '../components/FormPrimitives';
import MapComponent from '@components/MapComponent';
import { colors, spacing, borderRadius, shadows, globalTextStyles } from '@styles/theme';
import { useStep1Selects } from '../hooks/useStep1Selects';
import { generateTreeCode, getLastSectionForSite } from '../data/treeCodeService';
import { OfflineMapService } from '@utils/offlineMapService';
import { INITIAL_LAT, INITIAL_LNG } from '@env';
import { StorageService } from '@utils/storage';
import { isAdmin } from '@modules/auth/data/authService';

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

  // Estado para loading del código
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);

  // Estado para verificar si el usuario es administrador
  const [isUserAdmin, setIsUserAdmin] = useState(false);

  // Verificar si el usuario es administrador al montar el componente
  useEffect(() => {
    const checkAdminStatus = async () => {
      try {
        const token = await StorageService.getToken();
        if (token) {
          setIsUserAdmin(isAdmin(token));
        }
      } catch (error) {
        console.error('Error checking admin status:', error);
        setIsUserAdmin(false);
      }
    };
    checkAdminStatus();
  }, []);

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

    setIsGeneratingCode(true);
    try {
      const code = await generateTreeCode(form.sitio, form.seccion || '');
      setF('acronimo', code);
    } catch (error) {
      console.error('Error generating tree code:', error);
    } finally {
      setIsGeneratingCode(false);
    }
  }, [form.sitio, form.seccion, setF]);

  // Auto-generar código cuando cambia el sitio o la sección
  useEffect(() => {
    if (form.sitio && form.sitio.trim() !== '') {
      handleGenerateCode();
    }
  }, [form.sitio, form.seccion]);

  // Cargar última sección usada cuando se selecciona un sitio
  useEffect(() => {
    const loadLastSection = async () => {
      if (form.sitio && !form.seccion) {
        const lastSection = await getLastSectionForSite(form.sitio);
        if (lastSection) {
          setF('seccion', lastSection);
        }
      }
    };
    loadLastSection();
  }, [form.sitio]);

  // Estado para descarga de mapa
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string>('');
  const [hasOfflineMap, setHasOfflineMap] = useState(false);

  useEffect(() => {
    checkOfflineMap();
  }, []);

  const checkOfflineMap = async () => {
    const exists = await OfflineMapService.checkPackExists('Loja_Offline');
    setHasOfflineMap(exists);
  };

  const handleDownloadMap = async () => {
    if (downloadProgress !== null) return; // Ya descargando
    const centerLat = parseFloat(INITIAL_LAT || '-3.99313');
    const centerLng = parseFloat(INITIAL_LNG || '-79.20422');

    setDownloadStatus('Iniciando...');
    setDownloadProgress(0);

    try {
      await OfflineMapService.downloadMap(
        'Loja_Offline',
        [centerLng, centerLat],
        (percentage: number, status: string) => {
          setDownloadProgress(percentage);
          setDownloadStatus(status);
          if (percentage === 100) {
            setHasOfflineMap(true);
            setTimeout(() => setDownloadProgress(null), 2000);
          }
        }
      );
    } catch (e) {
      setDownloadStatus('Error descarga');
      setTimeout(() => setDownloadProgress(null), 2000);
    }
  };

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


          {/* --- OFFLINE MAP BUTTON --- */}
          <View style={{ marginBottom: spacing.sm, alignItems: 'flex-start' }}>
            {hasOfflineMap ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                <MaterialIcons name="check-circle" size={16} color={colors.primary.green} />
                <Text style={{ ...globalTextStyles.caption, color: colors.text.secondary }}>Mapa offline disponible</Text>
              </View>
            ) : (
              <TouchableOpacity
                onPress={handleDownloadMap}
                disabled={downloadProgress !== null}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: colors.background.card,
                  borderColor: colors.primary.green,
                  borderWidth: 1,
                  borderRadius: borderRadius.md,
                  paddingVertical: spacing.xs,
                  paddingHorizontal: spacing.md,
                  opacity: downloadProgress !== null ? 0.7 : 1
                }}
              >
                <MaterialIcons
                  name={downloadProgress !== null ? "downloading" : "cloud-download"}
                  size={16}
                  color={colors.primary.green}
                />
                <Text style={{
                  ...globalTextStyles.caption,
                  color: colors.primary.green,
                  marginLeft: spacing.xs,
                  fontWeight: '600'
                }}>
                  {downloadProgress !== null
                    ? `Descargando ${Math.round(downloadProgress)}%`
                    : "Descargar Mapa Offline (Loja)"}
                </Text>
              </TouchableOpacity>
            )}
            {downloadStatus !== '' && downloadProgress !== null && downloadProgress !== 100 && (
              <Text style={{ ...globalTextStyles.caption, color: colors.text.medium, marginTop: 4 }}>
                {downloadStatus}
              </Text>
            )}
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
        <Label text="Código de Árbol:" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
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
            style={{
              backgroundColor: form.sitio ? colors.primary.green : colors.text.medium,
              borderRadius: borderRadius.md,
              padding: spacing.md,
              justifyContent: 'center',
              alignItems: 'center',
              opacity: isGeneratingCode ? 0.7 : 1,
              ...shadows.sm,
            }}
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
      </SectionCard >
    </View >
  );
}