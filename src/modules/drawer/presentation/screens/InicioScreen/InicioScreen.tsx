import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, RefreshControl, Animated as RNAnimated, Easing, ImageBackground } from 'react-native';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { colors, spacing, globalComponentStyles, borderRadius, shadows } from '@styles/theme';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';
import ScreenHeader from '@components/ScreenHeader';
import { fetchDashboardData, DashboardData } from '@utils/mapService';
import MapComponent from '@components/MapComponent/MapComponent';
import Loader from '@components/Loader/Loader';
import MapboxGL from '@rnmapbox/maps';
import { createStyles, lightStyles, createLightStyles } from './InicioScreen.styles';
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
  { id: 'satellite', name: 'Satelite', url: MapboxGL.StyleURL.SatelliteStreet },
  { id: 'street', name: 'Calle', url: MapboxGL.StyleURL.Street },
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
  const { width: screenWidth, isTablet } = useScreenDimensions();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [currentMapStyle, setCurrentMapStyle] = useState(MAP_STYLES[0].url);
  const [mapInteractive, setMapInteractive] = useState(false);

  // Accordion state
  const isMapOpen = useSharedValue(false);

  const styles = createStyles(isTablet);
  const responsiveLightStyles = createLightStyles(isTablet);

  const loadData = async () => {
    try {
      setLoading(true);
      const dashboardData = await fetchDashboardData();
      setData(dashboardData);
    } catch (error) {
      console.error('Error loading dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const toggleMap = () => {
    isMapOpen.value = !isMapOpen.value;
  };

  useEffect(() => {
    loadData();
  }, []);

  const fadeAnim = React.useRef(new RNAnimated.Value(0)).current;
  const slideAnim = React.useRef(new RNAnimated.Value(20)).current;

  useEffect(() => {
    if (!loading && data) {
      RNAnimated.parallel([
        RNAnimated.timing(fadeAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        }),
        RNAnimated.timing(slideAnim, {
          toValue: 0,
          duration: 600,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        })
      ]).start();
    }
  }, [loading, data]);

  // Derived value needed for icon rotation logic if implemented later, 
  // or just use isMapOpen value for simpler reactive updates.

  return (
    <ImageBackground source={backgroundImage} style={{ flex: 1 }} resizeMode="cover">
      <View style={[globalComponentStyles.container, { backgroundColor: 'transparent' }]}>
        <ScreenHeader
          title="Bienvenido a Arbol EC"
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
              <Text style={[lightStyles.loadingText]}>Cargando datos...</Text>
            </View>
          ) : (
            <>
              <StatsDonutSection
                data={data?.meta ? {
                  verifiedTrees: data.meta.verifiedTrees || 0,
                  unverifiedTrees: data.meta.unverifiedTrees || 0,
                  aliveTrees: data.meta.aliveTrees || 0,
                  deadTrees: data.meta.deadTrees || 0,
                  totalTrees: data.meta.totalTrees || 0,
                  totalSpecies: data.meta.totalSpecies || 0,
                } : null}
                isTablet={isTablet}
                icon="bar-chart"
              />

              <View style={styles.mapSection}>
                {/* Header Toggle */}
                <TouchableOpacity onPress={toggleMap} activeOpacity={0.7}>
                  <View style={lightStyles.sectionTitleContainer}>
                    <View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <MaterialIcons name="map" size={18} color="#fff" />
                        <Text style={[lightStyles.sectionTitle]}>Mapa del Inventario</Text>
                      </View>
                      <Text style={lightStyles.sectionSubtitle}>Toca aquí para ver el mapa</Text>
                    </View>
                    <MaterialIcons name="keyboard-arrow-down" size={24} color={colors.primary.white} style={{ marginLeft: spacing.lg }} />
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
                      <MapComponent
                        loadTrees={true}
                        showTreeDetails={true}
                        data={data?.locations}
                        mapStyle={currentMapStyle}
                        initialZoom={15}
                        loadingEnabled={false}
                      />

                      {!mapInteractive && (
                        <TouchableOpacity
                          activeOpacity={0.9}
                          onPress={() => setMapInteractive(true)}
                          style={lightStyles.mapOverlay}
                        >
                          <View style={lightStyles.mapActivateButton}>
                            <MaterialIcons name="touch-app" size={20} color={colors.primary.white} />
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

              {data?.meta?.speciesCounts && (
                <StatsDonutSection
                  isTablet={isTablet}
                  title="Top 5 Especies:"
                  icon="tree"
                  iconType="community"
                  layout="column"
                  centerLabel="En el Top5"
                  cols={1}
                  showTotalBadge={false}
                  genericData={Object.entries(data.meta.speciesCounts)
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
                    })}
                />
              )}
            </>
          )}
        </ScrollView>
      </View>
    </ImageBackground>
  );
}
