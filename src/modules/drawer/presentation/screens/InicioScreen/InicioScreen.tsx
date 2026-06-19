import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ImageBackground,
  Modal,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, globalComponentStyles } from '@styles/theme';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';
import ScreenHeader from '@components/ScreenHeader';
import {
  DashboardData,
  DashboardFilters,
  TreeLocation,
  LocalDraftStats,
  fetchDashboardData,
  fetchLocalTreeMarkers,
  fetchLocalDraftStats,
  getCachedDashboardData,
  isTenantDashboardLocalReady,
  mergeTreeLocationsWithLocalMarkers,
} from '@utils/mapService';
import { StorageService } from '@utils/storage';
import MapComponent from '@components/MapComponent/MapComponent';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import Loader from '@components/Loader/Loader';
import { ErrorAlert, WarningAlert } from '@components/Alerts';
import { useMapTreeEdit } from '../../hooks/useMapTreeEdit';
import { useTransientUserLocation } from '../../hooks/useTransientUserLocation';
import { OFFLINE_MAP_CONFIG } from '@utils/offlineMapService';
import { createStyles, lightStyles } from './InicioScreen.styles';
import { useMapStore, CameraState } from '@store/index';
import StatsDonutSection from '@components/StatsDonutSection';
import {
  MAPBOX_3D_STYLE,
  MAPBOX_LEGACY_SATELLITE_STYLE,
  MAPBOX_STANDARD_SATELLITE_STYLE,
} from '@utils/mapStyles';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

const backgroundImage = require('@assets/backgrounds/screen_home.png');

interface InicioScreenProps {
  navigation: any;
  onToggleDrawer: () => void;
}

const MAP_STYLES = [
  { id: '3d', name: 'Mapa 3D', url: MAPBOX_3D_STYLE },
  { id: 'satellite', name: 'Satélite', url: MAPBOX_STANDARD_SATELLITE_STYLE },
  { id: 'satellite-legacy', name: 'Satélite legacy', url: MAPBOX_LEGACY_SATELLITE_STYLE },
  { id: 'street', name: 'Calle', url: 'mapbox://styles/mapbox/streets-v11' },
];


function AccordionItem({
  isExpanded,
  children,
  viewKey,
  style,
  duration = 500,
}: any) {
  const height = useSharedValue(0);

  const derivedHeight = useDerivedValue(() =>
    withTiming(height.value * Number(isExpanded.value), {
      duration,
    })
  );
  const bodyStyle = useAnimatedStyle(() => ({
    height: derivedHeight.value,
    overflow: 'hidden',
  }));

  return (
    <Animated.View
      key={`accordionItem_${viewKey}`}
      style={[bodyStyle, style]}>
      <View
        onLayout={(e) => {
          height.value = e.nativeEvent.layout.height;
        }}
        style={{ width: '100%', position: 'absolute' }}>
        {children}
      </View>
    </Animated.View>
  );
}

export default function InicioScreen({ navigation, onToggleDrawer }: InicioScreenProps) {
  const { isTablet } = useScreenDimensions();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tenantName, setTenantName] = useState<string | null>(null);
  const [publicMode, setPublicMode] = useState(false);
  const [localDraftLocations, setLocalDraftLocations] = useState<TreeLocation[]>([]);
  const [localDraftStats, setLocalDraftStats] = useState<LocalDraftStats | null>(null);
  const [currentMapStyle, setCurrentMapStyle] = useState(MAP_STYLES[0].url);
  const [mapInteractive, setMapInteractive] = useState(false);
  // Punto de ubicación efímero del mapa expandido (botón "mi ubicación"): vuelo + parpadeo +
  // guard de límites. La lógica vive en el hook para mantener la pantalla delgada.
  const {
    userLocation,
    flyTo: flyToUser,
    dotOpacity,
    buttonVisible: geoButtonVisible,
    warning: geoWarning,
    handleLocationFound,
    dismissWarning,
    reset: resetUserLocation,
  } = useTransientUserLocation();

  // Edición offline-first del árbol seleccionado en el mapa (botón nube → lápiz del detalle).
  const { getEditState, checkReadiness, prepare, edit, errorAlert, setErrorAlert } =
    useMapTreeEdit(navigation, publicMode, () => setMapInteractive(false));

  const { inventoryCameraState, setInventoryCameraState } = useMapStore();
  const modalInitialCameraRef = useRef<CameraState | null>(null);
  const dashboardDataRef = useRef<DashboardData | null>(null);

  const isMapOpen = useSharedValue(false);
  const styles = useMemo(() => createStyles(isTablet), [isTablet]);

  const loadData = useCallback(async (showLoader: boolean = true, forceRefresh: boolean = false) => {
    try {
      const [selectedTenant, tenantContext, publicMode] = await Promise.all([
        StorageService.getSelectedTenant(),
        StorageService.getSelectedTenantContext(),
        StorageService.getPublicMode(),
      ]);
      setTenantName(selectedTenant?.tenantName ?? null);
      setPublicMode(publicMode);
      // Resolver unificado: el mapa de Inicio y "Mis Registros" deben usar el MISMO tenantId
      // para no divergir (mapa muestra borradores que la lista no encuentra).
      const tenantId = tenantContext.tenantId;
      const localTenantReady = tenantId ? await isTenantDashboardLocalReady(tenantId) : false;
      const cachedDashboardData = forceRefresh || publicMode || (tenantId && !localTenantReady)
        ? null
        : getCachedDashboardData(tenantId);
      if (cachedDashboardData) {
        dashboardDataRef.current = cachedDashboardData;
        setData(cachedDashboardData);
      } else if (showLoader && !dashboardDataRef.current) {
        setLoading(true);
      }

      const filters: DashboardFilters = {
        countryId: null,
        cantonSlug: null,
        tenantSlug: selectedTenant?.tenantSlug ?? null,
        tenantId,
      };
      const [dashboardData, draftLocations, draftStats] = await Promise.all([
        fetchDashboardData(filters, { forceRefresh }),
        fetchLocalTreeMarkers(tenantId),
        fetchLocalDraftStats(tenantId),
      ]);
      dashboardDataRef.current = dashboardData;
      setData(dashboardData);
      setLocalDraftLocations(draftLocations);
      setLocalDraftStats(draftStats);
    } catch (error) {
      console.error('Error loading dashboard:', error);
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData(false, true);
    setRefreshing(false);
  };

  const toggleMap = () => {
    isMapOpen.value = !isMapOpen.value;
  };

  // Cierra el mapa expandido limpiando timers/estado del punto efímero (evita timers colgados).
  const closeFullscreenMap = useCallback(() => {
    resetUserLocation();
    setMapInteractive(false);
  }, [resetUserLocation]);

  const hasStats = Boolean(
    data !== null &&
    ((data.meta?.totalTrees ?? 0) + (localDraftStats?.totalTrees ?? 0)) > 0
  );

  const mapLocations = useMemo<TreeLocation[]>(
    () => mergeTreeLocationsWithLocalMarkers(data?.locations ?? [], localDraftLocations),
    [data?.locations, localDraftLocations]
  );

  const mergedSpeciesCounts = useMemo(() => {
    const counts: Record<string, number> = { ...(data?.meta?.speciesCounts ?? {}) };
    for (const [species, count] of Object.entries(localDraftStats?.speciesCounts ?? {})) {
      counts[species] = (counts[species] ?? 0) + count;
    }
    return counts;
  }, [data?.meta?.speciesCounts, localDraftStats?.speciesCounts]);

  const statsData = useMemo(() => {
    const serverMeta = data?.meta;
    const localStats = localDraftStats;
    const localTotal = localStats?.totalTrees ?? 0;
    if (!serverMeta && localTotal === 0) return null;

    return {
      totalTrees: (serverMeta?.totalTrees ?? 0) + localTotal,
      aliveTrees: (serverMeta?.aliveTrees ?? 0) + (localStats?.aliveTrees ?? 0),
      deadTrees: (serverMeta?.deadTrees ?? 0) + (localStats?.deadTrees ?? 0),
      verifiedTrees: (serverMeta?.verifiedTrees ?? 0) + (localStats?.verifiedTrees ?? 0),
      unverifiedTrees: (serverMeta?.unverifiedTrees ?? 0) + (localStats?.unverifiedTrees ?? 0),
      totalSpecies: Object.keys(mergedSpeciesCounts).length,
    };
  }, [data?.meta, localDraftStats, mergedSpeciesCounts]);

  const topSpeciesData = useMemo(() => {
    if (Object.keys(mergedSpeciesCounts).length === 0 || !hasStats) return undefined;

    return Object.entries(mergedSpeciesCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([label, value], index) => {
        const palette = [
          colors.primary.green,
          colors.status.info,
          colors.primary.medium,
          colors.status.warning,
          colors.pointsMap.unverified,
        ];
        return { label, value, color: palette[index % palette.length] };
      });
  }, [mergedSpeciesCounts, hasStats]);

  const renderMapStyleSelector = (isFullscreen: boolean = false) => (
    <View style={[lightStyles.mapHeader, isFullscreen && lightStyles.mapHeaderFullscreen]}>
      <View style={[lightStyles.styleSelector, isFullscreen && lightStyles.styleSelectorFullscreen]}>
        {MAP_STYLES.map((style) => (
          <TouchableOpacity
            key={style.id}
            onPress={() => setCurrentMapStyle(style.url)}
            style={[
              lightStyles.styleButton,
              currentMapStyle === style.url && lightStyles.styleButtonActive,
            ]}
          >
            <Text style={[
              lightStyles.styleButtonText,
              currentMapStyle === style.url && lightStyles.styleButtonTextActive,
            ]}>
              {style.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {isFullscreen && (
        <TouchableOpacity
          onPress={closeFullscreenMap}
          style={lightStyles.mapCloseButtonFullscreen}
        >
          <MaterialIcons name="close" size={22} color={colors.primary.white} />
        </TouchableOpacity>
      )}
    </View>
  );

  const mapContent = (
    <>
      {renderMapStyleSelector()}

      <View style={[styles.mapContainer, lightStyles.mapContainerShadow]}>
        <MapComponent
          loadTrees={true}
          showTreeDetails={true}
          data={mapLocations}
          mapStyle={currentMapStyle}
          initialCenter={inventoryCameraState?.center}
          initialZoom={inventoryCameraState?.zoom ?? 15}
          initialBearing={inventoryCameraState?.bearing}
          initialPitch={inventoryCameraState?.pitch}
          minZoomLevel={OFFLINE_MAP_CONFIG.MIN_ZOOM}
          maxZoomLevel={OFFLINE_MAP_CONFIG.MAX_ZOOM}
          animationMode="none"
          loadingEnabled={false}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
        />

        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => {
            modalInitialCameraRef.current = inventoryCameraState;
            setMapInteractive(true);
          }}
          style={lightStyles.mapOverlay}
        >
          <View style={lightStyles.mapActivateButton}>
            <MaterialIcons name="touch-app" size={22} color={colors.primary.white} />
            <Text style={lightStyles.mapActivateText}>Activar Mapa</Text>
          </View>
        </TouchableOpacity>
      </View>
    </>
  );

  return (
    <ImageBackground source={backgroundImage} style={{ flex: 1 }} resizeMode="cover">
      <View style={[globalComponentStyles.container, { backgroundColor: 'transparent' }]}>
        <ScreenHeader
          title={tenantName ? `Bienvenido a Árbol EC - ${tenantName}` : 'Bienvenido a Árbol EC'}
          onToggleDrawer={onToggleDrawer}
          icon="park"
        />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary.dark} />}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!mapInteractive}
        >
          {loading && !refreshing && !data ? (
            <View style={lightStyles.loadingContainer}>
              <Loader />
              <Text style={lightStyles.loadingText}>Cargando datos...</Text>
            </View>
          ) : hasStats ? (
            <>
              <StatsDonutSection
                data={statsData}
                isTablet={isTablet}
                icon="bar-chart"
              />

              <View style={styles.mapSection}>
                <TouchableOpacity onPress={toggleMap} activeOpacity={0.7}>
                  <View style={lightStyles.sectionTitleContainer}>
                    <View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <MaterialIcons name="map" size={22} color="#fff" />
                        <Text style={lightStyles.sectionTitle}>Mapa del Inventario:</Text>
                      </View>
                      <Text style={lightStyles.sectionSubtitle}>Toca aquí para ver el mapa</Text>
                    </View>
                    <MaterialIcons name="keyboard-arrow-down" size={28} color={colors.primary.white} />
                  </View>
                </TouchableOpacity>

                <AccordionItem isExpanded={isMapOpen} viewKey="mapAccordion">
                  <View style={{ paddingTop: 10 }}>
                    {mapContent}
                  </View>
                </AccordionItem>
              </View>

              {topSpeciesData && (
                <StatsDonutSection
                  isTablet={isTablet}
                  title="Top 5 Especies:"
                  icon="tree"
                  iconType="community"
                  layout="column"
                  centerLabel="En el Top5"
                  cols={1}
                  showTotalBadge={false}
                  genericData={topSpeciesData}
                />
              )}
            </>
          ) : (
            <View style={styles.mapSection}>
              <View style={lightStyles.sectionTitleContainer}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialIcons name="map" size={22} color="#fff" />
                  <Text style={lightStyles.sectionTitle}>Mapa del Inventario</Text>
                </View>
              </View>
              <View style={{ paddingTop: 10 }}>
                {mapContent}
              </View>
            </View>
          )}
        </ScrollView>

        <Modal
          visible={mapInteractive}
          animationType="fade"
          transparent={false}
          onRequestClose={closeFullscreenMap}
        >
          <View style={lightStyles.mapFullscreenModal}>
            <View style={lightStyles.mapFullscreenContainer}>
              <MapComponent
                loadTrees={true}
                showTreeDetails={true}
                showLegend={true}
                data={mapLocations}
                mapStyle={currentMapStyle}
                initialCenter={modalInitialCameraRef.current?.center}
                initialZoom={modalInitialCameraRef.current?.zoom ?? 15}
                initialBearing={modalInitialCameraRef.current?.bearing}
                initialPitch={modalInitialCameraRef.current?.pitch}
                minZoomLevel={OFFLINE_MAP_CONFIG.MIN_ZOOM}
                maxZoomLevel={OFFLINE_MAP_CONFIG.MAX_ZOOM}
                animationMode={modalInitialCameraRef.current ? 'none' : 'flyTo'}
                onCameraIdle={setInventoryCameraState}
                loadingEnabled={false}
                scrollEnabled={true}
                zoomEnabled={true}
                rotateEnabled={true}
                pitchEnabled={true}
                userLocation={userLocation}
                userLocationOpacity={dotOpacity}
                flyToLocation={flyToUser}
                getTreeEditState={getEditState}
                onTreeDetailOpened={checkReadiness}
                onPrepareTreeEdit={prepare}
                onEditTree={edit}
              />

              {geoButtonVisible && (
                <GeolocationButton
                  onLocationReceived={handleLocationFound}
                  style={lightStyles.geolocationButton}
                />
              )}
            </View>

            <SafeAreaView edges={['top']} style={lightStyles.mapFullscreenTopBar} pointerEvents="box-none">
              {renderMapStyleSelector(true)}
            </SafeAreaView>

            <ErrorAlert
              visible={!!errorAlert}
              title="Atención"
              message={errorAlert ?? ''}
              onClose={() => setErrorAlert(null)}
            />

            <WarningAlert
              visible={!!geoWarning}
              title="Fuera de límites"
              message={geoWarning ?? ''}
              onClose={dismissWarning}
            />
          </View>
        </Modal>
      </View>
    </ImageBackground>
  );
}
