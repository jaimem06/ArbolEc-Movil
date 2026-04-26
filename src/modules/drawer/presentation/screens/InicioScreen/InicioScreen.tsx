import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ImageBackground,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, globalComponentStyles } from '@styles/theme';
import { useFocusEffect } from '@react-navigation/native';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';
import ScreenHeader from '@components/ScreenHeader';
import { DashboardData, DashboardFilters, fetchDashboardData } from '@utils/mapService';
import { StorageService } from '@utils/storage';
import MapComponent from '@components/MapComponent/MapComponent';
import Loader from '@components/Loader/Loader';
import Mapbox from '@rnmapbox/maps';
import { createStyles, lightStyles } from './InicioScreen.styles';
import StatsDonutSection from '@components/StatsDonutSection';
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
  { id: '3d', name: 'Mapa 3D', url: 'mapbox://styles/j4ime06/cmhyammdp00gi01schuoo5t3f' },
  { id: 'satellite', name: 'Satelite', url: Mapbox.StyleURL.SatelliteStreet },
  { id: 'street', name: 'Calle', url: Mapbox.StyleURL.Street },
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

export default function InicioScreen({ onToggleDrawer }: InicioScreenProps) {
  const { isTablet } = useScreenDimensions();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tenantName, setTenantName] = useState<string | null>(null);

  const [currentMapStyle, setCurrentMapStyle] = useState(MAP_STYLES[0].url);
  const [mapInteractive, setMapInteractive] = useState(false);
  
  // OPTIMIZACIÓN: Solo montar el mapa cuando el acordeón se abra por primera vez
  const [mapWasOpened, setMapWasOpened] = useState(false);

  // Accordion state
  const isMapOpen = useSharedValue(false);
  const styles = useMemo(() => createStyles(isTablet), [isTablet]);

  const loadData = useCallback(async (showLoader: boolean = true) => {
    try {
      // Solo mostrar loader si no tenemos datos previos (Instant-load feel)
      if (showLoader && !data) setLoading(true);
      
      const selectedTenant = await StorageService.getSelectedTenant();
      setTenantName(selectedTenant?.tenantName ?? null);
      
      const filters: DashboardFilters = {
        countryId: null,
        cantonSlug: null,
        tenantSlug: selectedTenant?.tenantSlug ?? null,
        tenantId: selectedTenant?.tenantId ?? null,
      };
      
      const dashboardData = await fetchDashboardData(filters);
      setData(dashboardData);
    } catch (error) {
      console.error('Error loading dashboard:', error);
    } finally {
      setLoading(false);
    }
  }, [data]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData(false);
    setRefreshing(false);
  };

  const toggleMap = () => {
    const nextState = !isMapOpen.value;
    isMapOpen.value = nextState;
    if (nextState && !mapWasOpened) {
      setMapWasOpened(true);
    }
  };

  const statsData = useMemo(() => {
    if (!data?.meta) return null;
    return {
      verifiedTrees: data.meta.verifiedTrees || 0,
      unverifiedTrees: data.meta.unverifiedTrees || 0,
      aliveTrees: data.meta.aliveTrees || 0,
      deadTrees: data.meta.deadTrees || 0,
      totalTrees: data.meta.totalTrees || 0,
      totalSpecies: data.meta.totalSpecies || 0,
    };
  }, [data?.meta]);

  const topSpeciesData = useMemo(() => {
    if (!data?.meta?.speciesCounts) return undefined;

    return Object.entries(data.meta.speciesCounts)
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
        return {
          label,
          value,
          color: palette[index % palette.length]
        };
      });
  }, [data?.meta?.speciesCounts]);

  // Secciones memoizadas para evitar re-renders del árbol de componentes
  const renderStats = useMemo(() => (
    <StatsDonutSection
      data={statsData}
      isTablet={isTablet}
      icon="bar-chart"
    />
  ), [statsData, isTablet]);

  const renderTopSpecies = useMemo(() => topSpeciesData && (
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
  ), [topSpeciesData, isTablet]);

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
          {loading && !data ? (
            <View style={lightStyles.loadingContainer}>
              <Loader />
              <Text style={lightStyles.loadingText}>Cargando datos...</Text>
            </View>
          ) : (
            <>
              {renderStats}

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
                    <View style={lightStyles.mapHeader}>
                      <View style={lightStyles.styleSelector}>
                        {MAP_STYLES.map((style) => (
                          <TouchableOpacity
                            key={style.id}
                            onPress={() => setCurrentMapStyle(style.url)}
                            style={[
                              lightStyles.styleButton,
                              currentMapStyle === style.url && lightStyles.styleButtonActive
                            ]}
                          >
                            <Text style={[
                              lightStyles.styleButtonText,
                              currentMapStyle === style.url && lightStyles.styleButtonTextActive
                            ]}>
                              {style.name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>

                    <View style={[styles.mapContainer, lightStyles.mapContainerShadow]}>
                      {/* OPTIMIZACIÓN: Solo se monta si el usuario abrió el mapa al menos una vez */}
                      {mapWasOpened ? (
                         <MapComponent
                            loadTrees={true}
                            showTreeDetails={true}
                            data={data?.locations}
                            mapStyle={currentMapStyle}
                            initialZoom={15}
                            loadingEnabled={false}
                        />
                      ) : (
                        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.2)' }}>
                            <Text style={{ color: '#fff' }}>Cargando motor de mapas...</Text>
                        </View>
                      )}

                      {!mapInteractive && (
                        <TouchableOpacity
                          activeOpacity={0.9}
                          onPress={() => setMapInteractive(true)}
                          style={lightStyles.mapOverlay}
                        >
                          <View style={lightStyles.mapActivateButton}>
                            <MaterialIcons name="touch-app" size={22} color={colors.primary.white} />
                            <Text style={lightStyles.mapActivateText}>
                              Activar Mapa
                            </Text>
                          </View>
                        </TouchableOpacity>
                      )}

                      {mapInteractive && (
                        <TouchableOpacity
                          onPress={() => setMapInteractive(false)}
                          style={lightStyles.mapCloseButton}
                        >
                          <MaterialIcons name="close" size={22} color={colors.primary.white} />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </AccordionItem>
              </View>

              {renderTopSpecies}
            </>
          )}
        </ScrollView>
      </View>
    </ImageBackground>
  );
}
