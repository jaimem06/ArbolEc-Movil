import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import MapComponent from '@components/MapComponent';
import MapStyleSelector from '@components/MapStyleSelector/MapStyleSelector';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import QuantityTree from '@components/QuantityTree/QuantityTree';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import { fetchDashboardData, fetchTreeDetailById, type TreeLocation } from '@utils/mapService';
import { OFFLINE_MAP_CONFIG, OfflineMapService, getOfflineMapPackVersion } from '@utils/offlineMapService';
import { getCurrentTenantMapConfig, getDefaultTenantMapConfig } from '@utils/tenantMapConfig';
import { MapScreenStyles as styles } from '@modules/map/presentation/styles/MapScreenStyles';
import PublicMapSelectorBar from '@modules/map/presentation/components/PublicMapSelectorBar';
import {
  PublicMapSelectorService,
  type PublicCantonOption,
  type PublicCountryOption,
  type PublicMapSelectorData,
  type PublicTenantOption,
} from '@modules/map/data/publicMapSelectorService';
import { PublicBoundaryService } from '@modules/map/data/publicBoundaryService';
import {
  useFocusEffect,
  useRoute,
  RouteProp,
  useIsFocused,
  useNavigation,
  type CompositeNavigationProp,
} from '@react-navigation/native';
import type { MainTabParamList, RootStackParamList } from '@navigation/AppNavigator';
import { isReportableTreeId } from '@modules/citizenReport/domain/reportRules';
import { useMapStore, useMeasureStore, useMeasurement } from '@store/index';
import { StorageService } from '@utils/storage';

type LightingPreset = 'day' | 'night' | 'dawn' | 'dusk';
type MapNavigation = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Map'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const DEFAULT_PUBLIC_MAP_CONFIG = getDefaultTenantMapConfig();
const DEFAULT_PUBLIC_COUNTRY_ISO2 = 'EC';
const DEFAULT_PUBLIC_CANTON_SLUG = 'loja';
const DEFAULT_PUBLIC_ZOOM = 14;

const isOnlineNetworkState = (state: NetInfoState): boolean =>
  Boolean(state.isConnected) && state.isInternetReachable !== false;

const resolvePublicCamera = (
  country?: PublicCountryOption | null,
  canton?: PublicCantonOption | null,
  tenant?: PublicTenantOption | null,
): { center: [number, number]; zoom: number } => ({
  center:
    tenant?.center ??
    canton?.center ??
    canton?.countryCenter ??
    country?.center ??
    DEFAULT_PUBLIC_MAP_CONFIG.center,
  zoom:
    tenant?.zoom ??
    canton?.zoom ??
    canton?.countryZoom ??
    country?.zoom ??
    DEFAULT_PUBLIC_ZOOM,
});

export default function MapScreen() {
  const { inventoryCameraState, setInventoryCameraState } = useMapStore();
  const [mapStyle, setMapStyle] = useState(OFFLINE_MAP_CONFIG.STYLE_URL as any);
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('day');
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [flyToUser, setFlyToUser] = useState(false);
  const [treeCount, setTreeCount] = useState(0);
  const [selectedTreeId, setSelectedTreeId] = useState<string | null>(null);
  const [treeDetail, setTreeDetail] = useState<TreeDetailData | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [isConnected, setIsConnected] = useState<boolean | null>(null);
  const [hasOfflinePack, setHasOfflinePack] = useState(false);
  const [isOfflineStyleForced, setIsOfflineStyleForced] = useState(false);
  const [tenantMapConfig, setTenantMapConfig] = useState(DEFAULT_PUBLIC_MAP_CONFIG);
  const [mapModeResolved, setMapModeResolved] = useState(false);
  const [isPublicMapMode, setIsPublicMapMode] = useState(false);
  const [selectorData, setSelectorData] = useState<PublicMapSelectorData>({ countries: [], cantons: [] });
  const [selectorLoading, setSelectorLoading] = useState(false);
  const [selectorOffline, setSelectorOffline] = useState(false);
  const [publicRetrying, setPublicRetrying] = useState(false);
  const [publicRetryToken, setPublicRetryToken] = useState(0);
  const [selectedCountryIso2, setSelectedCountryIso2] = useState<string | null>(DEFAULT_PUBLIC_COUNTRY_ISO2);
  const [selectedCantonSlug, setSelectedCantonSlug] = useState<string | null>(DEFAULT_PUBLIC_CANTON_SLUG);
  const [selectedTenantSlug, setSelectedTenantSlug] = useState<string | null>(null);
  const [publicLocations, setPublicLocations] = useState<TreeLocation[]>([]);
  const [publicMapCenter, setPublicMapCenter] = useState<[number, number]>(DEFAULT_PUBLIC_MAP_CONFIG.center);
  const [publicMapZoom, setPublicMapZoom] = useState(DEFAULT_PUBLIC_ZOOM);
  const [publicBoundaryGeoJson, setPublicBoundaryGeoJson] = useState<Record<string, any> | null>(null);
  const route = useRoute<RouteProp<MainTabParamList, 'Map'>>();
  const navigation = useNavigation<MapNavigation>();
  const isFocused = useIsFocused();
  // Modo prueba (sesión de evento): no se reportan árboles.
  const [isTestMode, setIsTestMode] = useState(false);
  // Llegada desde "Reportar sin QR" del escáner: aviso para tocar el árbol.
  const [reportHintVisible, setReportHintVisible] = useState(false);
  const preferredMapStyleRef = useRef<any>(OFFLINE_MAP_CONFIG.STYLE_URL);
  const preForcedMapStyleRef = useRef<any>(OFFLINE_MAP_CONFIG.STYLE_URL);
  const currentMapStyleRef = useRef<any>(OFFLINE_MAP_CONFIG.STYLE_URL);
  const screenMountedRef = useRef(true);
  // Mientras se mide, el panel de medición ocupa la franja superior: se ocultan el contador, el
  // selector público y el de iluminación, que viven ahí y quedarían debajo o encima del panel.
  const { enabled: isMeasuring } = useMeasurement('inventory');

  useEffect(() => {
    screenMountedRef.current = true;

    return () => {
      screenMountedRef.current = false;
    };
  }, []);

  // La medición de distancia es efímera: se limpia al salir de la pantalla para
  // no arrastrarla entre navegaciones ni tenants.
  useFocusEffect(
    useCallback(() => {
      return () => {
        useMeasureStore.getState().clearMeasurement();
      };
    }, [])
  );

  const publicCantons = useMemo(
    () => PublicMapSelectorService.getCantonsByCountry(selectorData.cantons, selectedCountryIso2),
    [selectorData.cantons, selectedCountryIso2]
  );

  const publicTenants = useMemo(
    () => PublicMapSelectorService.getTenantsForCanton(selectorData.cantons, selectedCantonSlug),
    [selectorData.cantons, selectedCantonSlug]
  );

  const applyPublicSelection = useCallback(async (
    country: PublicCountryOption | null,
    canton: PublicCantonOption | null,
    tenant: PublicTenantOption | null,
  ) => {
    const camera = resolvePublicCamera(country, canton, tenant);

    setSelectedCountryIso2(country?.iso2 ?? canton?.countryIso2 ?? DEFAULT_PUBLIC_COUNTRY_ISO2);
    setSelectedCantonSlug(canton?.slug ?? DEFAULT_PUBLIC_CANTON_SLUG);
    setSelectedTenantSlug(tenant?.slug ?? null);
    setPublicMapCenter(camera.center);
    setPublicMapZoom(camera.zoom);

    await StorageService.saveInicioTenantSelection({
      countryId: country?.id ?? null,
      cantonSlug: canton?.slug ?? DEFAULT_PUBLIC_CANTON_SLUG,
      tenantSlug: tenant?.slug ?? null,
    });
  }, []);

  const loadPublicSelectorData = useCallback(async (isMounted: () => boolean) => {
    setSelectorLoading(true);
    setSelectorOffline(false);

    try {
      const data = await PublicMapSelectorService.fetchSelectorData();
      if (!isMounted()) return;

      setSelectorData(data);

      const defaultCanton = PublicMapSelectorService.findDefaultCanton(data.cantons);
      const country = PublicMapSelectorService.getCountryForCanton(data.countries, defaultCanton);

      await applyPublicSelection(country, defaultCanton, null);
    } catch (error) {
      console.warn('[MapScreen] No se pudieron cargar selectores públicos:', error);
      if (!isMounted()) return;
      setSelectorData({ countries: [], cantons: [] });
      setSelectorOffline(true);
      setSelectedCountryIso2(DEFAULT_PUBLIC_COUNTRY_ISO2);
      setSelectedCantonSlug(DEFAULT_PUBLIC_CANTON_SLUG);
      setSelectedTenantSlug(null);
      setPublicMapCenter(DEFAULT_PUBLIC_MAP_CONFIG.center);
      setPublicMapZoom(DEFAULT_PUBLIC_ZOOM);
    } finally {
      if (isMounted()) {
        setSelectorLoading(false);
      }
    }
  }, [applyPublicSelection]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      setMapModeResolved(false);
      (async () => {
        const [token, publicMode] = await Promise.all([
          StorageService.getToken(),
          StorageService.getPublicMode(),
        ]);
        const publicMapMode = publicMode || !token;

        if (!mounted) return;
        setIsPublicMapMode(publicMapMode);
        setIsTestMode(publicMode);

        if (publicMapMode) {
          setTenantMapConfig(DEFAULT_PUBLIC_MAP_CONFIG);
          setMapModeResolved(true);
          await loadPublicSelectorData(() => mounted);
          return;
        }

        const config = await getCurrentTenantMapConfig();
        if (!mounted) return;
        setTenantMapConfig(config);
        setMapModeResolved(true);
      })().catch((error) => {
        console.warn('[MapScreen] Failed to load map config:', error);
        if (mounted) {
          setMapModeResolved(true);
        }
      });
      return () => {
        mounted = false;
      };
    }, [loadPublicSelectorData])
  );

  // Determinar coordenadas iniciales del mapa
  const initialCenter: [number, number] | undefined = useMemo(() => {
    if (isPublicMapMode) {
      return publicMapCenter;
    }

    if (route?.params?.centerLat && route?.params?.centerLng) {
      const lat = Number(route.params.centerLat);
      const lng = Number(route.params.centerLng);
      if (!isNaN(lat) && !isNaN(lng)) {
        return [lng, lat];
      }
    }
    if (inventoryCameraState?.center) {
      return inventoryCameraState.center;
    }
    return tenantMapConfig.center;
  }, [isPublicMapMode, publicMapCenter, route?.params, inventoryCameraState?.center, tenantMapConfig.center]);

  const initialZoom = useMemo(
    () => isPublicMapMode ? publicMapZoom : inventoryCameraState?.zoom ?? DEFAULT_PUBLIC_ZOOM,
    [inventoryCameraState?.zoom, isPublicMapMode, publicMapZoom]
  );

  useEffect(() => {
    currentMapStyleRef.current = mapStyle;
  }, [mapStyle]);

  useEffect(() => {
    const refreshOfflineCapability = async () => {
      try {
        const [state, packExists] = await Promise.all([
          NetInfo.fetch(),
          OfflineMapService.checkPackExists(
            tenantMapConfig.packName,
            getOfflineMapPackVersion(tenantMapConfig.mapVersion),
            OFFLINE_MAP_CONFIG.STYLE_URL,
          ),
        ]);

        setIsConnected(isOnlineNetworkState(state));
        setHasOfflinePack(packExists);
      } catch (error) {
        console.error('Error refreshing offline capability:', error);
      }
    };

    refreshOfflineCapability();

    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsConnected(isOnlineNetworkState(state));
    });

    return () => unsubscribe();
  }, [tenantMapConfig.packName]);

  useEffect(() => {
    if (isConnected === null) return;

    const syncPackAvailability = async () => {
      const packExists = await OfflineMapService.checkPackExists(
        tenantMapConfig.packName,
        getOfflineMapPackVersion(tenantMapConfig.mapVersion),
        OFFLINE_MAP_CONFIG.STYLE_URL,
      );
      setHasOfflinePack(packExists);
    };

    syncPackAvailability();
  }, [isConnected, tenantMapConfig.packName]);

  useEffect(() => {
    if (!isPublicMapMode) return;

    if (isConnected === false) {
      setPublicLocations([]);
      setTreeCount(0);
      setPublicBoundaryGeoJson(null);
      setSelectorOffline(true);
    }
  }, [isConnected, isPublicMapMode]);

  useEffect(() => {
    const shouldForceOffline = isConnected === false && hasOfflinePack;

    if (shouldForceOffline) {
      if (!isOfflineStyleForced) {
        preForcedMapStyleRef.current = mapStyle;
      }

      if (mapStyle !== OFFLINE_MAP_CONFIG.STYLE_URL) {
        setMapStyle(OFFLINE_MAP_CONFIG.STYLE_URL as any);
      }

      setIsOfflineStyleForced(true);

      return;
    }

    if (isOfflineStyleForced) {
      const restoreStyle = preferredMapStyleRef.current || preForcedMapStyleRef.current;
      setMapStyle(restoreStyle);
      setIsOfflineStyleForced(false);
    }
  }, [hasOfflinePack, isConnected, isOfflineStyleForced, mapStyle]);

  useEffect(() => {
    if (!isPublicMapMode) return;
    if (isConnected === false) return;

    let mounted = true;

    const loadPublicTrees = async () => {
      try {
        const data = await fetchDashboardData({
          countryId: null,
          cantonSlug: selectedCantonSlug ?? DEFAULT_PUBLIC_CANTON_SLUG,
          tenantSlug: selectedTenantSlug ?? null,
          tenantId: null,
        }, { forceRefresh: true });

        if (!mounted) return;
        setPublicLocations(data.locations);
        setTreeCount(data.locations.length);
        setSelectorOffline(false);
      } catch (error) {
        console.warn('[MapScreen] No se pudieron cargar árboles públicos:', error);
        if (!mounted) return;
        setPublicLocations([]);
        setTreeCount(0);
        setSelectorOffline(true);
      }
    };

    void loadPublicTrees();

    return () => {
      mounted = false;
    };
  }, [isConnected, isPublicMapMode, publicRetryToken, selectedCantonSlug, selectedTenantSlug]);

  useEffect(() => {
    if (!isPublicMapMode) return;
    if (isConnected === false) return;

    let mounted = true;

    const loadPublicBoundary = async () => {
      try {
        setPublicBoundaryGeoJson(null);
        const boundary = await PublicBoundaryService.fetchBoundary({
          cantonSlug: selectedCantonSlug ?? DEFAULT_PUBLIC_CANTON_SLUG,
          tenantSlug: selectedTenantSlug ?? null,
        });

        if (!mounted) return;
        setPublicBoundaryGeoJson(boundary);
      } catch (error) {
        console.warn('[MapScreen] No se pudo cargar el límite público:', error);
        if (!mounted) return;
        setPublicBoundaryGeoJson(null);
      }
    };

    void loadPublicBoundary();

    return () => {
      mounted = false;
    };
  }, [isConnected, isPublicMapMode, publicRetryToken, selectedCantonSlug, selectedTenantSlug]);

  const handleRetryPublicConnection = useCallback(async () => {
    if (!isPublicMapMode || publicRetrying) return;

    setPublicRetrying(true);

    try {
      const state = await NetInfo.fetch();
      const online = isOnlineNetworkState(state);

      setIsConnected(online);

      if (!online) {
        setSelectorOffline(true);
        return;
      }

      await loadPublicSelectorData(() => screenMountedRef.current);

      if (screenMountedRef.current) {
        setPublicRetryToken(token => token + 1);
      }
    } catch (error) {
      console.warn('[MapScreen] No se pudo reintentar conexión pública:', error);
      if (screenMountedRef.current) {
        setSelectorOffline(true);
      }
    } finally {
      if (screenMountedRef.current) {
        setPublicRetrying(false);
      }
    }
  }, [isPublicMapMode, loadPublicSelectorData, publicRetrying]);

  const handlePublicCountrySelect = useCallback((country: PublicCountryOption) => {
    const nextCantons = PublicMapSelectorService.getCantonsByCountry(selectorData.cantons, country.iso2);
    const nextCanton =
      PublicMapSelectorService.findDefaultCanton(nextCantons) ??
      nextCantons[0] ??
      null;

    void applyPublicSelection(country, nextCanton, null).catch((error) => {
      console.warn('[MapScreen] No se pudo guardar selección de país:', error);
    });
  }, [applyPublicSelection, selectorData.cantons]);

  const handlePublicCantonSelect = useCallback((canton: PublicCantonOption) => {
    const country = PublicMapSelectorService.getCountryForCanton(selectorData.countries, canton);

    void applyPublicSelection(country, canton, null).catch((error) => {
      console.warn('[MapScreen] No se pudo guardar selección de cantón:', error);
    });
  }, [applyPublicSelection, selectorData.countries]);

  const handlePublicTenantSelect = useCallback((tenant: PublicTenantOption | null) => {
    const canton = PublicMapSelectorService.findCantonBySlug(selectorData.cantons, selectedCantonSlug);
    const country = PublicMapSelectorService.getCountryForCanton(selectorData.countries, canton);

    void applyPublicSelection(country, canton, tenant).catch((error) => {
      console.warn('[MapScreen] No se pudo guardar selección de tenant:', error);
    });
  }, [applyPublicSelection, selectedCantonSlug, selectorData.cantons, selectorData.countries]);

  const handleSetMapStyle = (nextStyle: any) => {
    preferredMapStyleRef.current = nextStyle;

    if (isOfflineStyleForced) return;

    setMapStyle(nextStyle);
  };

  const handleLocationFound = useCallback((coordinates: [number, number]) => {
    setUserLocation(coordinates);
    setFlyToUser(true);
    // Reset flag después de un momento para permitir futuros vuelos
    setTimeout(() => setFlyToUser(false), 1500);
  }, []);

  const handleTreeCountChange = useCallback((count: number) => {
    setTreeCount(current => (current === count ? current : count));
  }, []);

  const handleTreePress = useCallback(async (treeId: string) => {
    try {
      setSelectedTreeId(treeId);
      setLoadingDetail(true);
      setDetailVisible(true);
      const detail = await fetchTreeDetailById(treeId);
      setTreeDetail(detail);
    } catch (error) {
      console.error('Error al cargar detalles del árbol:', error);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const handleCloseDetail = useCallback(() => {
    setDetailVisible(false);
    setTreeDetail(null);
    setSelectedTreeId(null);
  }, []);

  useEffect(() => {
    if (!route.params?.selectForReport) return;
    setReportHintVisible(true);
    navigation.setParams({ selectForReport: undefined });
  }, [navigation, route.params?.selectForReport]);

  // Solo árboles del servidor (UUID) y reales: los de una sesión de prueba tienen eventId.
  const selectedLocation = useMemo(
    () => publicLocations.find((location) => location.id === selectedTreeId) ?? null,
    [publicLocations, selectedTreeId],
  );
  const canReportSelected =
    !isTestMode && isReportableTreeId(selectedTreeId) && selectedLocation?.eventId == null;

  const handleReportTree = useCallback(() => {
    const detail = treeDetail?.properties;
    if (!selectedTreeId || !detail) return;
    setReportHintVisible(false);
    navigation.navigate('CitizenReport', {
      treeId: selectedTreeId,
      treeCode: detail.code || undefined,
      specieName: detail.specie?.commonName && detail.specie.commonName !== 'N/A'
        ? detail.specie.commonName
        : detail.specie?.scientificName || undefined,
      treeLat: selectedLocation?.lat,
      treeLng: selectedLocation?.lng,
    });
  }, [navigation, selectedLocation, selectedTreeId, treeDetail]);

  return (
    <View style={styles.container}>
      <MapStyleSelector
        mapStyle={mapStyle}
        setMapStyle={handleSetMapStyle as any}
        lightingPreset={lightingPreset}
        setLightingPreset={setLightingPreset}
        showLightingSelector={!isMeasuring}
      />
      {!isMeasuring && (
        <QuantityTree count={treeCount} placement={isPublicMapMode ? 'publicMap' : 'default'} />
      )}
      <GeolocationButton onLocationReceived={handleLocationFound} />
      {isPublicMapMode && !isMeasuring && (
        <PublicMapSelectorBar
          countries={selectorData.countries}
          cantons={publicCantons}
          tenants={publicTenants}
          selectedCountryIso2={selectedCountryIso2}
          selectedCantonSlug={selectedCantonSlug}
          selectedTenantSlug={selectedTenantSlug}
          loading={selectorLoading}
          offline={selectorOffline || isConnected === false}
          retrying={publicRetrying}
          onSelectCountry={handlePublicCountrySelect}
          onSelectCanton={handlePublicCantonSelect}
          onSelectTenant={handlePublicTenantSelect}
          onRetryConnection={handleRetryPublicConnection}
        />
      )}

      {isFocused && (
        <MapComponent
          minZoomLevel={OFFLINE_MAP_CONFIG.MIN_ZOOM}
          maxZoomLevel={OFFLINE_MAP_CONFIG.MAX_ZOOM}
          mapStyle={mapStyle}
          lightingPreset={lightingPreset}
          initialCenter={initialCenter}
          initialZoom={initialZoom}
          initialBearing={isPublicMapMode ? 0 : inventoryCameraState?.bearing}
          initialPitch={isPublicMapMode ? 0 : inventoryCameraState?.pitch}
          boundaryGeoJson={
            isPublicMapMode
              ? publicBoundaryGeoJson
              : tenantMapConfig.boundaryGeoJson ?? undefined
          }
          userLocation={userLocation}
          flyToLocation={flyToUser}
          onCameraIdle={isPublicMapMode ? undefined : setInventoryCameraState}
          onTreePress={handleTreePress}
          onTreeCountChange={handleTreeCountChange}
          showTreeDetails={false}
          showMeasureButton
          measureContext="inventory"
          loadTrees={mapModeResolved}
          data={isPublicMapMode ? publicLocations : undefined}
          animationMode={isPublicMapMode ? 'none' : undefined}
          loadingEnabled={false}
          containerStyle={styles.mapContainer}
        />
      )}

      {reportHintVisible && !detailVisible && (
        <View style={styles.reportHint}>
          <MaterialIcons name="touch-app" size={20} color={styles.reportHintText.color} />
          <Text style={styles.reportHintText}>Toca en el mapa el árbol que quieres reportar.</Text>
          <TouchableOpacity
            onPress={() => setReportHintVisible(false)}
            hitSlop={10}
            accessibilityLabel="Cerrar aviso"
          >
            <MaterialIcons name="close" size={18} color={styles.reportHintText.color} />
          </TouchableOpacity>
        </View>
      )}

      <TreeDetailBottomSheet
        visible={detailVisible}
        onClose={handleCloseDetail}
        data={treeDetail}
        loadingDetail={loadingDetail}
        onReport={canReportSelected && treeDetail ? handleReportTree : undefined}
      />
    </View>
  );
}
