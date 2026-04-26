import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { View } from 'react-native';
import Mapbox from '@rnmapbox/maps';
import NetInfo from '@react-native-community/netinfo';
import MapComponent from '@components/MapComponent';
import MapStyleSelector from '@components/MapStyleSelector/MapStyleSelector';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import QuantityTree from '@components/QuantityTree/QuantityTree';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import { fetchTreeDetailById } from '@utils/mapService';
import { OFFLINE_MAP_CONFIG, OfflineMapService } from '@utils/offlineMapService';
import { getCurrentTenantMapConfig, getDefaultTenantMapConfig } from '@utils/tenantMapConfig';
import { MapScreenStyles as styles } from '@modules/map/presentation/styles/MapScreenStyles';
import { useFocusEffect, useRoute, RouteProp } from '@react-navigation/native';
import { MainTabParamList } from '@navigation/AppNavigator';

type LightingPreset = 'day' | 'night' | 'dawn' | 'dusk';

export default function MapScreen() {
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
  const [tenantMapConfig, setTenantMapConfig] = useState(getDefaultTenantMapConfig());
  const route = useRoute<RouteProp<MainTabParamList, 'Map'>>();
  const preferredMapStyleRef = useRef<any>(OFFLINE_MAP_CONFIG.STYLE_URL);
  const preForcedMapStyleRef = useRef<any>(OFFLINE_MAP_CONFIG.STYLE_URL);
  const currentMapStyleRef = useRef<any>(OFFLINE_MAP_CONFIG.STYLE_URL);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      (async () => {
        const config = await getCurrentTenantMapConfig();
        if (!mounted) return;
        setTenantMapConfig(config);
      })().catch((error) => {
        console.warn('[MapScreen] Failed to load tenant map config:', error);
      });
      return () => {
        mounted = false;
      };
    }, [])
  );

  // Determinar coordenadas iniciales del mapa
  const initialCenter: [number, number] | undefined = useMemo(() => {
    if (route?.params?.centerLat && route?.params?.centerLng) {
      const lat = Number(route.params.centerLat);
      const lng = Number(route.params.centerLng);
      if (!isNaN(lat) && !isNaN(lng)) {
        return [lng, lat];
      }
    }
    return tenantMapConfig.center;
  }, [route?.params, tenantMapConfig.center]);

  useEffect(() => {
    currentMapStyleRef.current = mapStyle;
  }, [mapStyle]);

  useEffect(() => {
    const refreshOfflineCapability = async () => {
      try {
        const [state, packExists] = await Promise.all([
          NetInfo.fetch(),
          OfflineMapService.checkPackExists(tenantMapConfig.packName),
        ]);

        setIsConnected(state.isConnected ?? false);
        setHasOfflinePack(packExists);
      } catch (error) {
        console.error('Error refreshing offline capability:', error);
      }
    };

    refreshOfflineCapability();

    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsConnected(state.isConnected ?? false);
    });

    return () => unsubscribe();
  }, [tenantMapConfig.packName]);

  useEffect(() => {
    if (isConnected === null) return;

    const syncPackAvailability = async () => {
      const packExists = await OfflineMapService.checkPackExists(tenantMapConfig.packName);
      setHasOfflinePack(packExists);
    };

    syncPackAvailability();
  }, [isConnected, tenantMapConfig.packName]);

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

  const handleSetMapStyle = useCallback((nextStyle: any) => {
    preferredMapStyleRef.current = nextStyle;

    if (isOfflineStyleForced) return;

    setMapStyle(nextStyle);
  }, [isOfflineStyleForced]);

  const handleLocationFound = useCallback((coordinates: [number, number]) => {
    setUserLocation(coordinates);
    setFlyToUser(true);
    // Reset flag después de un momento para permitir futuros vuelos
    setTimeout(() => setFlyToUser(false), 1500);
  }, []);

  const handleTreeCountChange = useCallback((count: number) => {
    setTreeCount(count);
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

  return (
    <View style={styles.container}>
      <MapStyleSelector
        mapStyle={mapStyle}
        setMapStyle={handleSetMapStyle as any}
        lightingPreset={lightingPreset}
        setLightingPreset={setLightingPreset}
      />
      <QuantityTree count={treeCount} />
      <GeolocationButton onLocationReceived={handleLocationFound} />

      <MapComponent
        mapStyle={mapStyle}
        lightingPreset={lightingPreset}
        initialCenter={initialCenter}
        userLocation={userLocation}
        flyToLocation={flyToUser}
        onTreePress={handleTreePress}
        onTreeCountChange={handleTreeCountChange}
        showTreeDetails={false}
        containerStyle={styles.mapContainer}
      />

      <TreeDetailBottomSheet
        visible={detailVisible}
        onClose={handleCloseDetail}
        data={treeDetail}
        loadingDetail={loadingDetail}
      />
    </View>
  );
}
