import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ImageBackground,
  Modal,
  TextInput,
  Animated as RNAnimated,
} from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { colors, globalComponentStyles } from '@styles/theme';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';
import ScreenHeader from '@components/ScreenHeader';
import {
  DashboardData,
  DashboardFilters,
  TreeLocation,
  LocalDraftStats,
  fetchDashboardData,
  fetchLocalDraftLocations,
  mergeTreeLocationsWithLocalMarkers,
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
import { MapFabInsets, MapFabInsetsContext } from '@components/MapComponent/mapFabLayout';
import MapStyleSegmented, { MapStyleOption } from './components/MapStyleSegmented';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import { WarningAlert, ErrorAlert, ConfirmationAlert } from '@components/Alerts';
import { styles as alertStyles } from '@components/Alerts/CustomAlerts.styles';
import { DEFAULT_DISABLE_REASON } from '../RegisterTree/data/treeStatusService';
import { useTransientUserLocation } from '../../hooks/useTransientUserLocation';
import { useMapTreeEdit } from '../../hooks/useMapTreeEdit';
import { useFieldDataRefresh } from '../../hooks/useFieldDataRefresh';
import { OFFLINE_MAP_CONFIG } from '@utils/offlineMapService';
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

const MAP_STYLES: readonly MapStyleOption[] = [
  { id: '3d', name: '3D', icon: 'cube-outline', url: 'mapbox://styles/j4ime06/cmhyammdp00gi01schuoo5t3f' },
  { id: 'satellite', name: 'Satélite', icon: 'satellite-variant', url: Mapbox.StyleURL.Satellite },
  { id: 'street', name: 'Calle', icon: 'road-variant', url: Mapbox.StyleURL.Street },
];

/** 1245 → "1.245" (sin depender de Intl). */
const formatCount = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');


function AccordionItem({
  isExpanded,
  children,
  viewKey,
  style,
  duration = 300,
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
  // El mapa a pantalla completa (Modal edge-to-edge) llega a los bordes: sus controles deben salvar
  // la barra de navegación del sistema (abajo, o a un costado en horizontal).
  const insets = useSafeAreaInsets();
  const fullscreenMapInsets = useMemo<MapFabInsets>(
    () => ({ bottom: insets.bottom, left: insets.left, right: insets.right }),
    [insets.bottom, insets.left, insets.right],
  );
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tenantName, setTenantName] = useState<string | null>(null);

  const [localDraftLocations, setLocalDraftLocations] = useState<TreeLocation[]>([]);
  const [localDraftStats, setLocalDraftStats] = useState<LocalDraftStats | null>(null);
  const [currentMapStyle, setCurrentMapStyle] = useState(MAP_STYLES[0].url);
  const [mapInteractive, setMapInteractive] = useState(false);
  // Alto de la barra superior del mapa a pantalla completa (estilos + cerrar): el panel de medición
  // se coloca debajo para no taparla.
  const [fullscreenTopBarHeight, setFullscreenTopBarHeight] = useState<number | undefined>(undefined);
  // Modo público (mapa sin tenant/sesión). En modo prueba el mapa muestra TODOS los árboles del
  // tenant pero solo los de la sesión de evento son editables/eliminables; los reales sirven de guía.
  const [publicMode, setPublicMode] = useState(false);
  const [sessionEventId, setSessionEventId] = useState<number | null>(null);
  // Diálogo de eliminación con motivo (modo prueba): árbol pendiente + texto del motivo.
  const [deleteTreeId, setDeleteTreeId] = useState<string | null>(null);
  const [deleteReason, setDeleteReason] = useState(DEFAULT_DISABLE_REASON);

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
  // El mapa del acordeón se monta la primera vez que se abre y se queda montado. Antes se montaba
  // oculto desde el primer render (MapView de Mapbox + miles de puntos + estilo 3D) aunque el
  // usuario nunca lo abriera: era lo que frenaba la pantalla al iniciar sesión.
  const [mapMounted, setMapMounted] = useState(false);
  const styles = useMemo(() => createStyles(isTablet), [isTablet]);

  // Índice id→eventId de los marcadores, en ref: `mapLocations` se define más abajo y meterlo en las
  // deps del hook sería un TDZ. La ref también mantiene estable la identidad de getTreeEventId, así
  // que isEditable no se recalcula en cada refresco del mapa.
  const eventIdByTreeIdRef = useRef<Map<string, number | null>>(new Map());
  const getTreeEventId = useCallback(
    (treeId: string): number | null => eventIdByTreeIdRef.current.get(treeId) ?? null,
    [],
  );
  // Índice id→tenant: el mapa muestra todo el cantón, pero solo se editan los árboles del tenant activo.
  const tenantIdByTreeIdRef = useRef<Map<string, number | null>>(new Map());
  const getTreeTenantId = useCallback(
    (treeId: string): number | null => tenantIdByTreeIdRef.current.get(treeId) ?? null,
    [],
  );
  const [activeTenantId, setActiveTenantId] = useState<number | null>(null);
  const ownership = useMemo(() => ({ activeTenantId, getTreeTenantId }), [activeTenantId, getTreeTenantId]);

  // Descargar/editar un árbol desde el detalle del mapa (cualquier árbol del tenant). onBeforeEditNavigate
  // cierra el mapa fullscreen (Modal RN) antes de navegar para que no tape la pantalla de edición.
  const closeFullscreenMap = useCallback(() => setMapInteractive(false), []);
  const { getEditState, checkReadiness, prepare, edit, disable, isServerBackedDelete, errorAlert, setErrorAlert } =
    useMapTreeEdit(navigation, publicMode, sessionEventId, getTreeEventId, closeFullscreenMap, ownership);

  // Modo prueba: re-preparar el tenant del evento ("traer datos nuevamente"). Al completar, recarga
  // el mapa desde el espejo local ya actualizado (con el eventId corregido → edición por evento).
  // El progreso lo muestra la franja inferior global: antes un modal con el progreso del store
  // global tapaba el dashboard también cuando la preparación se había lanzado desde Configuración.
  const { refresh: refreshFieldData, refreshing: fieldRefreshing } = useFieldDataRefresh(() => {
    void loadData(false, true);
  });

  const loadData = useCallback(async (showLoader: boolean = true, forceRefresh: boolean = false) => {
    try {
      const [selectedTenant, tenantContext, publicMode] = await Promise.all([
        StorageService.getSelectedTenant(),
        StorageService.getSelectedTenantContext(),
        StorageService.getPublicMode(),
      ]);
      setTenantName(selectedTenant?.tenantName ?? null);
      setPublicMode(publicMode);
      // Resolver canónico (clave escalar > objeto): leer solo el objeto reintroducía el bug
      // "el mapa muestra borradores que Mis Registros no encuentra" cuando las claves divergen.
      const tenantId = tenantContext.tenantId;
      setActiveTenantId(tenantId ?? null);
      // Sesión de prueba activa: discrimina qué árboles del mapa son editables/eliminables.
      const [eventId, localTenantReady] = await Promise.all([
        publicMode ? StorageService.getEventId() : Promise.resolve(null),
        tenantId ? isTenantDashboardLocalReady(tenantId) : Promise.resolve(false),
      ]);
      setSessionEventId(eventId);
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
  // aplica el hook (isEditable). El diálogo pide MOTIVO OBLIGATORIO cuando el árbol existe en el
  // servidor (deshabilitado lógico); un borrador local se borra sin motivo. Offline queda encolado.
  const handleDeleteMapTree = useCallback((treeId: string) => {
    setDeleteReason(DEFAULT_DISABLE_REASON);
    setDeleteTreeId(treeId);
  }, []);

  const confirmDeleteTree = useCallback(async () => {
    if (!deleteTreeId) return;
    const requiresReason = isServerBackedDelete(deleteTreeId);
    const reason = deleteReason.trim();
    if (requiresReason && !reason) return;
    const ok = await disable(deleteTreeId, requiresReason ? reason : undefined);
    setDeleteTreeId(null);
    if (ok) await loadData(false, true);
  }, [deleteTreeId, deleteReason, isServerBackedDelete, disable, loadData]);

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
    setMapMounted(true);
    setIsMapOpen(prev => !prev);
  };

  const hasStats = Boolean(
    data !== null &&
    ((data.meta?.totalTrees ?? 0) + (localDraftStats?.totalTrees ?? 0)) > 0
  );

  const mapLocations = useMemo<TreeLocation[]>(
    // Dedupe servidor↔local: una adopción pending_update existe en ambos lados y pintaba
    // marcador doble. El merge filtra del inventario los árboles ya presentes localmente
    // (por id crudo y por remoteTreeId).
    () => mergeTreeLocationsWithLocalMarkers(data?.locations ?? [], localDraftLocations),
    [data?.locations, localDraftLocations]
  );

  // Índice para el gating de modo prueba (lo consume getTreeEventId, definido arriba con la ref).
  useEffect(() => {
    eventIdByTreeIdRef.current = new Map(mapLocations.map(loc => [loc.id, loc.eventId ?? null]));
    tenantIdByTreeIdRef.current = new Map(mapLocations.map(loc => [loc.id, loc.tenantId ?? null]));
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

  const mapStyleSelector = (
    <MapStyleSegmented
      options={MAP_STYLES}
      value={currentMapStyle}
      onChange={setCurrentMapStyle}
      isTablet={isTablet}
    />
  );

  const treeCountLabel = `${formatCount(mapLocations.length)} ${mapLocations.length === 1 ? 'árbol' : 'árboles'}`;

  const mapContent = (
    <>
      <View style={lightStyles.mapHeader}>{mapStyleSelector}</View>

      <View style={[styles.mapContainer, lightStyles.mapContainerShadow]}>
        <MapComponent
          minZoomLevel={OFFLINE_MAP_CONFIG.MIN_ZOOM}
          maxZoomLevel={OFFLINE_MAP_CONFIG.MAX_ZOOM}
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
            <MaterialIcons name="open-in-full" size={20} color={colors.primary.green} />
            <Text style={lightStyles.mapActivateText}>Activar mapa</Text>
          </View>
        </TouchableOpacity>
      </View>
    </>
  );

  return (
    <ImageBackground
      source={require('@assets/backgrounds/screen_home.webp')}
      style={{ flex: 1 }}
      resizeMode="cover"
    >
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
          {/* Modo prueba: re-preparar el tenant del evento. Sin esto, si el técnico entró antes de
              que el backend estampara el eventId, el gating de edición queda en solo-lectura sin
              reparación posible desde la app. */}
          {publicMode && (
            <TouchableOpacity
              style={[lightStyles.fieldRefreshButton, fieldRefreshing && lightStyles.fieldRefreshButtonDisabled]}
              onPress={refreshFieldData}
              disabled={fieldRefreshing}
              activeOpacity={0.85}
            >
              <MaterialIcons
                name={fieldRefreshing ? 'sync' : 'cloud-download'}
                size={20}
                color={colors.primary.white}
              />
              <Text style={lightStyles.fieldRefreshText}>
                {fieldRefreshing ? 'Actualizando datos…' : 'Actualizar datos de campo'}
              </Text>
            </TouchableOpacity>
          )}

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
                    {mapMounted ? mapContent : null}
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
          <MapFabInsetsContext.Provider value={fullscreenMapInsets}>
            <View style={lightStyles.mapFullscreenModal}>
              <View style={lightStyles.mapFullscreenContainer}>
                <MapComponent
                  minZoomLevel={OFFLINE_MAP_CONFIG.MIN_ZOOM}
                  maxZoomLevel={OFFLINE_MAP_CONFIG.MAX_ZOOM}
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
                  measureOverlayTop={fullscreenTopBarHeight}
                  showLegend
                  getTreeEditState={getEditState}
                  onTreeDetailOpened={checkReadiness}
                  onPrepareTreeEdit={prepare}
                  onEditTree={edit}
                  // Solo con sesión de prueba activa; si no, el detalle no muestra Eliminar.
                  onDeleteTree={publicMode && sessionEventId != null ? handleDeleteMapTree : undefined}
                  treeReadOnlyHint={publicMode && sessionEventId != null
                    ? 'Solo lectura: árbol real, fuera de la sesión de prueba.'
                    : undefined}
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

              <SafeAreaView
                edges={['top', 'left', 'right']}
                style={lightStyles.mapFullscreenTopBar}
                pointerEvents="box-none"
                onLayout={(e) => setFullscreenTopBarHeight(e.nativeEvent.layout.height)}
              >
                <View style={[lightStyles.mapToolbar, isTablet && lightStyles.mapToolbarTablet]}>
                  <View style={lightStyles.mapToolbarHeader}>
                    <View style={lightStyles.mapToolbarIcon}>
                      <MaterialCommunityIcons name="pine-tree" size={isTablet ? 22 : 19} color={colors.primary.green} />
                    </View>
                    <View style={lightStyles.mapToolbarText}>
                      <Text style={[lightStyles.mapToolbarTitle, isTablet && lightStyles.mapToolbarTitleTablet]} numberOfLines={1}>
                        Mapa del inventario
                      </Text>
                      <Text style={lightStyles.mapToolbarSubtitle} numberOfLines={1}>
                        {tenantName ? `${tenantName} · ${treeCountLabel}` : treeCountLabel}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setMapInteractive(false)}
                      style={lightStyles.mapToolbarClose}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel="Cerrar mapa"
                    >
                      <MaterialIcons name="close" size={22} color={colors.primary.white} />
                    </TouchableOpacity>
                  </View>
                  {mapStyleSelector}
                </View>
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
          </MapFabInsetsContext.Provider>
        </Modal>

        {/* Eliminar árbol de prueba: deshabilitado lógico. El motivo es OBLIGATORIO cuando el árbol
            existe en el servidor; sin motivo el botón queda deshabilitado. */}
        {deleteTreeId && (() => {
          const requiresReason = isServerBackedDelete(deleteTreeId);
          const isReasonEmpty = deleteReason.trim().length === 0;
          return (
            <ConfirmationAlert
              visible={!!deleteTreeId}
              title={requiresReason ? 'Deshabilitar árbol' : 'Eliminar borrador'}
              message={requiresReason
                ? '¿Deseas deshabilitar este árbol de prueba? Es un eliminado lógico: dejará de mostrarse en el mapa y podrás rehabilitarlo. No se borra físicamente.'
                : 'Este registro aún no existe en el servidor. Se eliminará del dispositivo de forma permanente.'}
              onCancel={() => setDeleteTreeId(null)}
              onConfirm={confirmDeleteTree}
              cancelText="Cancelar"
              confirmText={requiresReason ? 'Deshabilitar' : 'Eliminar'}
              confirmDisabled={requiresReason && isReasonEmpty}
              variant="error"
            >
              {requiresReason && (
                <>
                  <Text style={alertStyles.inputLabel}>Motivo de eliminación</Text>
                  <TextInput
                    style={[alertStyles.textAreaInput, isTablet && alertStyles.tabletTextAreaInput]}
                    value={deleteReason}
                    onChangeText={setDeleteReason}
                    placeholder={DEFAULT_DISABLE_REASON}
                    placeholderTextColor={colors.text.medium}
                    multiline
                    numberOfLines={4}
                    maxLength={300}
                    autoCapitalize="sentences"
                    autoCorrect
                    returnKeyType="done"
                    underlineColorAndroid="transparent"
                  />
                  {isReasonEmpty && (
                    <Text style={alertStyles.inputHelpText}>El motivo es obligatorio.</Text>
                  )}
                </>
              )}
            </ConfirmationAlert>
          );
        })()}
      </View>
    </ImageBackground>
  );
}
