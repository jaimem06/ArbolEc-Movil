import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ImageBackground,
  Modal,
  Animated as RNAnimated,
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
  fetchLocalDraftLocations,
  fetchLocalDraftStats,
  getCachedDashboardData,
  isTenantDashboardLocalReady,
} from '@utils/mapService';
import { 
  PublicMapSelectorData, 
  PublicMapSelectorService,
  PublicCountryOption,
  PublicCantonOption,
  PublicTenantOption 
} from '@modules/map/data/publicMapSelectorService';
import PublicMapSelectorBar from '@modules/map/presentation/components/PublicMapSelectorBar';
import { StorageService } from '@utils/storage';
import MapComponent from '@components/MapComponent/MapComponent';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import { WarningAlert, ErrorAlert, showConfirm } from '@components/Alerts';
import { useTransientUserLocation } from '../../hooks/useTransientUserLocation';
import { useMapTreeEdit } from '../../hooks/useMapTreeEdit';
import Loader from '@components/Loader/Loader';
import Mapbox from '@rnmapbox/maps';
import { createStyles, lightStyles } from './InicioScreen.styles';
import { useMapStore, CameraState, useMeasureStore } from '@store/index';
import StatsDonutSection from '@components/StatsDonutSection';
// Removed react-native-reanimated



interface InicioScreenProps {
  navigation: any;
  onToggleDrawer: () => void;
}

const MAP_STYLES = [
  { id: '3d', name: 'Mapa 3D', url: 'mapbox://styles/j4ime06/cmhyammdp00gi01schuoo5t3f' },
  { id: 'satellite', name: 'Satelite', url: Mapbox.StyleURL.Satellite },
  { id: 'street', name: 'Calle', url: Mapbox.StyleURL.Street },
];


function AccordionItem({
  isExpanded,
  children,
  viewKey,
  style,
  duration = 500,
}: any) {
  const [contentHeight, setContentHeight] = useState(0);
  const animatedHeight = useRef(new RNAnimated.Value(0)).current;

  useEffect(() => {
    RNAnimated.timing(animatedHeight, {
      toValue: isExpanded ? contentHeight : 0,
      duration,
      useNativeDriver: false,
    }).start();
  }, [isExpanded, contentHeight, duration]);

  return (
    <RNAnimated.View
      key={`accordionItem_${viewKey}`}
      style={[{ height: animatedHeight, overflow: 'hidden' }, style]}>
      <View
        onLayout={(e) => {
          setContentHeight(e.nativeEvent.layout.height);
        }}
        style={{ width: '100%', position: 'absolute' }}>
        {children}
      </View>
    </RNAnimated.View>
  );
}

export default function InicioScreen({ onToggleDrawer, navigation }: InicioScreenProps) {
  const { isTablet } = useScreenDimensions();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tenantName, setTenantName] = useState<string | null>(null);

  const [localDraftLocations, setLocalDraftLocations] = useState<TreeLocation[]>([]);
  const [localDraftStats, setLocalDraftStats] = useState<LocalDraftStats | null>(null);
  const [currentMapStyle, setCurrentMapStyle] = useState(MAP_STYLES[0].url);
  const [mapInteractive, setMapInteractive] = useState(false);
  // Modo público (mapa sin tenant/sesión). En modo prueba el mapa muestra TODOS los árboles del
  // tenant pero solo los de la sesión de evento son editables/eliminables; los reales sirven de guía.
  const [publicMode, setPublicMode] = useState(false);
  const [sessionEventId, setSessionEventId] = useState<number | null>(null);

  // Punto de ubicación efímero del mapa expandido (botón "mi ubicación"): vuelo + parpadeo + guard
  // de límites del tenant. La lógica de timers/validación vive en el hook (screen delgada).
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

  // Limpia el punto efímero al cerrar el mapa expandido (no arrastrarlo a la siguiente apertura).
  useEffect(() => {
    if (!mapInteractive) resetUserLocation();
  }, [mapInteractive, resetUserLocation]);

  const { inventoryCameraState, setInventoryCameraState } = useMapStore();
  const modalInitialCameraRef = useRef<CameraState | null>(null);
  const dashboardDataRef = useRef<DashboardData | null>(null);

  // Selector state
  const [isPublicMapMode, setIsPublicMapMode] = useState(false);
  const [selectorData, setSelectorData] = useState<PublicMapSelectorData>({ countries: [], cantons: [] });
  const [selectorLoading, setSelectorLoading] = useState(false);
  const [selectedCountryIso2, setSelectedCountryIso2] = useState<string | null>(null);
  const [selectedCantonSlug, setSelectedCantonSlug] = useState<string | null>(null);
  const [selectedTenantSlug, setSelectedTenantSlug] = useState<string | null>(null);



  const [isMapOpen, setIsMapOpen] = useState(false);
  const styles = useMemo(() => createStyles(isTablet), [isTablet]);

  // Índice id→eventId de los marcadores, en ref: `mapLocations` se define más abajo y meterlo en las
  // deps del hook sería un TDZ. La ref también mantiene estable la identidad de getTreeEventId, así
  // que isEditable no se recalcula en cada refresco del mapa.
  const eventIdByTreeIdRef = useRef<Map<string, number | null>>(new Map());
  const getTreeEventId = useCallback(
    (treeId: string): number | null => eventIdByTreeIdRef.current.get(treeId) ?? null,
    [],
  );

  // Descargar/editar un árbol desde el detalle del mapa (cualquier árbol del tenant). onBeforeEditNavigate
  // cierra el mapa fullscreen (Modal RN) antes de navegar para que no tape la pantalla de edición.
  const { getEditState, checkReadiness, prepare, edit, disable, errorAlert, setErrorAlert } =
    useMapTreeEdit(navigation, publicMode, sessionEventId, getTreeEventId, () => setMapInteractive(false));

  const loadData = useCallback(async (showLoader: boolean = true, forceRefresh: boolean = false) => {
    try {
      const [selectedTenant, publicMode] = await Promise.all([
        StorageService.getSelectedTenant(),
        StorageService.getPublicMode(),
      ]);
      setTenantName(selectedTenant?.tenantName ?? null);
      setPublicMode(publicMode);
      // Sesión de prueba activa: discrimina qué árboles del mapa son editables/eliminables.
      setSessionEventId(publicMode ? await StorageService.getEventId() : null);
      const tenantId = selectedTenant?.tenantId ?? null;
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
        fetchLocalDraftLocations(tenantId),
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
  }, [selectedCantonSlug, selectedTenantSlug]);

  // Modo prueba: eliminar un árbol de la sesión desde el detalle del mapa. El gating por eventId lo
  // aplica el hook (isEditable); aquí solo se confirma y se refresca. Offline queda encolado.
  const handleDeleteMapTree = useCallback(async (treeId: string) => {
    const confirmed = await showConfirm({
      title: 'Eliminar árbol de prueba',
      message: 'Se deshabilitará este árbol de la sesión. Si aún no se sincronizó, se borra del dispositivo.',
      confirmText: 'Eliminar',
      variant: 'error',
    });
    if (!confirmed) return;
    const removed = await disable(treeId);
    if (removed) await loadData(false, true);
  }, [disable, loadData]);

  const loadPublicSelectorData = useCallback(async () => {
    setSelectorLoading(true);
    try {
      const [data, selection] = await Promise.all([
        PublicMapSelectorService.fetchSelectorData(),
        StorageService.getInicioTenantSelection(),
      ]);
      setSelectorData(data);
      let initialIso2 = 'EC';
      if (selection && selection.countryId) {
        initialIso2 = data.countries.find(c => c.id === selection.countryId)?.iso2 || 'EC';
      }
      setSelectedCountryIso2(initialIso2);
      setSelectedCantonSlug(selection?.cantonSlug || 'loja');
      setSelectedTenantSlug(selection?.tenantSlug || null);
    } catch (error) {
      console.warn('[InicioScreen] No se pudieron cargar selectores públicos:', error);
    } finally {
      setSelectorLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      (async () => {
        const publicMode = await StorageService.getPublicMode();
        const selectedTenant = await StorageService.getSelectedTenant();
        if (mounted && (publicMode || !selectedTenant)) {
          await loadPublicSelectorData();
        }
        if (mounted) {
          void loadData();
        }
      })();
      return () => { mounted = false; };
    }, [loadData, loadPublicSelectorData])
  );

  // La medición de distancia es efímera: se limpia al salir de la pantalla para
  // no arrastrarla entre navegaciones ni al mapa del tab.
  useFocusEffect(
    useCallback(() => {
      return () => {
        useMeasureStore.getState().clearMeasurement();
      };
    }, [])
  );

  const handlePublicCountrySelect = useCallback((country: PublicCountryOption) => {
    setSelectedCountryIso2(country.iso2);
    const nextCantons = PublicMapSelectorService.getCantonsByCountry(selectorData.cantons, country.iso2);
    const nextCanton = PublicMapSelectorService.findDefaultCanton(nextCantons) || nextCantons[0];
    if (nextCanton) {
      handlePublicCantonSelect(nextCanton);
    }
  }, [selectorData.cantons]);

  const handlePublicCantonSelect = useCallback((canton: PublicCantonOption) => {
    setSelectedCantonSlug(canton.slug);
    setSelectedTenantSlug(null);
    const countryId = selectorData.countries.find(c => c.iso2 === selectedCountryIso2)?.id ?? null;
    void StorageService.saveInicioTenantSelection({
      countryId,
      cantonSlug: canton.slug,
      tenantSlug: null,
    });
  }, [selectedCountryIso2, selectorData.countries]);

  const handlePublicTenantSelect = useCallback((tenant: PublicTenantOption | null) => {
    setSelectedTenantSlug(tenant?.slug ?? null);
    const countryId = selectorData.countries.find(c => c.iso2 === selectedCountryIso2)?.id ?? null;
    void StorageService.saveInicioTenantSelection({
      countryId,
      cantonSlug: selectedCantonSlug || 'loja',
      tenantSlug: tenant?.slug ?? null,
    });
  }, [selectedCountryIso2, selectedCantonSlug, selectorData.countries]);

  const publicCantons = useMemo(() =>
    PublicMapSelectorService.getCantonsByCountry(selectorData.cantons, selectedCountryIso2),
  [selectorData.cantons, selectedCountryIso2]);

  const publicTenants = useMemo(() =>
    PublicMapSelectorService.getTenantsForCanton(selectorData.cantons, selectedCantonSlug),
  [selectorData.cantons, selectedCantonSlug]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData(false, true);
    setRefreshing(false);
  };

  const toggleMap = () => {
    setIsMapOpen(prev => !prev);
  };

  const hasStats = Boolean(
    data !== null &&
    ((data.meta?.totalTrees ?? 0) + (localDraftStats?.totalTrees ?? 0)) > 0
  );

  const mapLocations = useMemo<TreeLocation[]>(
    () => [...(data?.locations ?? []), ...localDraftLocations],
    [data?.locations, localDraftLocations]
  );

  // Índice para el gating de modo prueba (lo consume getTreeEventId, definido arriba con la ref).
  useEffect(() => {
    eventIdByTreeIdRef.current = new Map(mapLocations.map(loc => [loc.id, loc.eventId ?? null]));
  }, [mapLocations]);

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
          onPress={() => setMapInteractive(false)}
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
    <View style={{ flex: 1, backgroundColor: '#F0F4F8' }}>
      <View style={[globalComponentStyles.container, { backgroundColor: 'transparent' }]}>
        <ScreenHeader
          title={tenantName ? `Bienvenido a Árbol EC - ${tenantName}` : 'Bienvenido a Árbol EC'}
          onToggleDrawer={onToggleDrawer}
          icon="park"
        />

        {isPublicMapMode && (
          <PublicMapSelectorBar
            countries={selectorData.countries}
            cantons={publicCantons}
            tenants={publicTenants}
            selectedCountryIso2={selectedCountryIso2}
            selectedCantonSlug={selectedCantonSlug}
            selectedTenantSlug={selectedTenantSlug}
            loading={selectorLoading}
            onSelectCountry={handlePublicCountrySelect}
            onSelectCanton={handlePublicCantonSelect}
            onSelectTenant={handlePublicTenantSelect}
          />
        )}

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
          onRequestClose={() => setMapInteractive(false)}
        >
          <View style={lightStyles.mapFullscreenModal}>
            <View style={lightStyles.mapFullscreenContainer}>
              <MapComponent
                loadTrees={true}
                showTreeDetails={true}
                data={mapLocations}
                mapStyle={currentMapStyle}
                initialCenter={modalInitialCameraRef.current?.center}
                initialZoom={modalInitialCameraRef.current?.zoom ?? 15}
                initialBearing={modalInitialCameraRef.current?.bearing}
                initialPitch={modalInitialCameraRef.current?.pitch}
                animationMode={modalInitialCameraRef.current ? 'none' : 'flyTo'}
                onCameraIdle={setInventoryCameraState}
                showMeasureButton
                measureContext="inventory"
                showLegend
                getTreeEditState={getEditState}
                onTreeDetailOpened={checkReadiness}
                onPrepareTreeEdit={prepare}
                onEditTree={edit}
                // Solo con sesión de prueba activa; si no, el detalle no muestra Eliminar.
                onDeleteTree={publicMode && sessionEventId != null ? handleDeleteMapTree : undefined}
                userLocation={userLocation}
                userLocationOpacity={dotOpacity}
                flyToLocation={flyToUser}
                loadingEnabled={false}
                scrollEnabled={true}
                zoomEnabled={true}
                rotateEnabled={true}
                pitchEnabled={true}
              />

              {geoButtonVisible && (
                <GeolocationButton onLocationReceived={handleLocationFound} />
              )}
            </View>

            <SafeAreaView edges={['top']} style={lightStyles.mapFullscreenTopBar} pointerEvents="box-none">
              {renderMapStyleSelector(true)}
            </SafeAreaView>

            <WarningAlert
              visible={!!geoWarning}
              title="Fuera de límites"
              message={geoWarning ?? ''}
              onClose={dismissWarning}
            />

            <ErrorAlert
              visible={!!errorAlert}
              title="No se pudo editar"
              message={errorAlert ?? ''}
              onClose={() => setErrorAlert(null)}
            />
          </View>
        </Modal>
      </View>
    </View>
  );
}
