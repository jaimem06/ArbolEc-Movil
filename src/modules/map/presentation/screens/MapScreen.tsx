import React, { useState, useEffect, useRef } from 'react';
import { View } from 'react-native';
import MapboxGL from '@rnmapbox/maps';
import MapComponent from '@components/MapComponent';
import MapStyleSelector from '@components/MapStyleSelector/MapStyleSelector';
import GeolocationButton from '@components/GeolocationButton/GeolocationButton';
import QuantityTree from '@components/QuantityTree/QuantityTree';
import TreeDetailBottomSheet from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import type { TreeDetailData } from '@components/TreeDetailBottomSheet/TreeDetailBottomSheet';
import { fetchTreeDetailById } from '@utils/mapService';
import { MapScreenStyles as styles } from '@modules/map/presentation/styles/MapScreenStyles';
import { useRoute, RouteProp } from '@react-navigation/native';
import { MainTabParamList } from '@navigation/AppNavigator';

type LightingPreset = 'day' | 'night' | 'dawn' | 'dusk';

export default function MapScreen() {
  const [mapStyle, setMapStyle] = useState(MapboxGL.StyleURL.SatelliteStreet as any);
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('day');
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [flyToUser, setFlyToUser] = useState(false);
  const [treeCount, setTreeCount] = useState(0);
  const [selectedTreeId, setSelectedTreeId] = useState<string | null>(null);
  const [treeDetail, setTreeDetail] = useState<TreeDetailData | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const route = useRoute<RouteProp<MainTabParamList, 'Map'>>();

  // Determinar coordenadas iniciales del mapa
  const initialCenter: [number, number] | undefined = React.useMemo(() => {
    if (route?.params?.centerLat && route?.params?.centerLng) {
      const lat = Number(route.params.centerLat);
      const lng = Number(route.params.centerLng);
      if (!isNaN(lat) && !isNaN(lng)) {
        return [lng, lat];
      }
    }
    return undefined;
  }, [route?.params]);

  const handleLocationFound = (coordinates: [number, number]) => {
    setUserLocation(coordinates);
    setFlyToUser(true);
    // Reset flag después de un momento para permitir futuros vuelos
    setTimeout(() => setFlyToUser(false), 1500);
  };

  const handleTreeCountChange = (count: number) => {
    setTreeCount(count);
  };

  const handleTreePress = async (treeId: string) => {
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
  };

  const handleCloseDetail = () => {
    setDetailVisible(false);
    setTreeDetail(null);
    setSelectedTreeId(null);
  };

  return (
    <View style={styles.container}>
      <MapStyleSelector
        mapStyle={mapStyle}
        setMapStyle={setMapStyle}
        lightingPreset={lightingPreset}
        setLightingPreset={setLightingPreset}
      />
      <QuantityTree count={treeCount} />
      <GeolocationButton onLocationReceived={handleLocationFound} />

      <MapComponent
        mapStyle={mapStyle}
        lightingPreset={lightingPreset}
        initialCenter={initialCenter}
        initialZoom={13}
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