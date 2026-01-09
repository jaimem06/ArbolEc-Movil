import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, RefreshControl, Animated, Easing, ImageBackground } from 'react-native';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { colors, spacing, globalComponentStyles, borderRadius, shadows } from '@styles/theme';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';
import ScreenHeader from '@components/ScreenHeader';
import { fetchDashboardData, DashboardData } from '@utils/mapService';
import MapComponent from '@components/MapComponent/MapComponent';
import Loader from '@components/Loader/Loader';
import MapboxGL from '@rnmapbox/maps';
import { createStyles, lightStyles, createLightStyles } from './InicioScreen.styles';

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

export default function InicioScreen({ navigation, onToggleDrawer }: InicioScreenProps) {
  const { width: screenWidth, isTablet } = useScreenDimensions();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [currentMapStyle, setCurrentMapStyle] = useState(MAP_STYLES[0].url);
  const [mapInteractive, setMapInteractive] = useState(false);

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

  useEffect(() => {
    loadData();
  }, []);

  const fadeAnim = React.useRef(new Animated.Value(0)).current;
  const slideAnim = React.useRef(new Animated.Value(20)).current;

  useEffect(() => {
    if (!loading && data) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 600,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        })
      ]).start();
    }
  }, [loading, data]);

  const StatCard = ({ title, value, icon, color, index }: { title: string, value: string | number, icon: string, color: string, index: number }) => {
    return (
      <Animated.View style={[
        responsiveLightStyles.statCard,
        styles.statCard,
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
          borderLeftWidth: 4,
          borderLeftColor: color,
        }
      ]}>
        <View style={[styles.statIconContainer, { backgroundColor: `${color}20` }]}>
          <MaterialIcons name={icon as any} size={isTablet ? 28 : 20} color={color} />
        </View>
        <Text style={responsiveLightStyles.statValue}>
          {value}
        </Text>
        <Text style={responsiveLightStyles.statTitle}>
          {title}
        </Text>
      </Animated.View>
    );
  };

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
              <View style={styles.statsContainer}>
                <View style={styles.statsGrid}>
                  <StatCard
                    index={0}
                    title="Total"
                    value={data?.meta?.totalTrees || 0}
                    icon="park"
                    color={colors.primary.green}
                  />
                  <StatCard
                    index={1}
                    title="Especies"
                    value={data?.meta?.totalSpecies || 0}
                    icon="eco"
                    color={colors.status.info}
                  />
                  <StatCard
                    index={2}
                    title="Verificados"
                    value={data?.meta?.verifiedTrees || 0}
                    icon="check-circle"
                    color={colors.pointsMap.verified}
                  />
                  <StatCard
                    index={3}
                    title="Vivos"
                    value={data?.meta?.aliveTrees || 0}
                    icon="local-florist"
                    color={colors.status.success}
                  />
                  <StatCard
                    index={4}
                    title="Muertos"
                    value={data?.meta?.deadTrees || 0}
                    icon="remove-circle"
                    color={colors.status.error}
                  />
                  <StatCard
                    index={5}
                    title="S/Verificar"
                    value={data?.meta?.unverifiedTrees || 0}
                    icon="help-outline"
                    color={colors.pointsMap.unverified}
                  />
                </View>
              </View>

              <View style={styles.mapSection}>
                <View style={lightStyles.mapHeader}>
                  <Text style={[lightStyles.sectionTitle]}>Mapa:</Text>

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

              {data?.meta?.speciesCounts && (
                <View style={styles.speciesSection}>
                  <View style={lightStyles.speciesHeader}>
                    <View style={lightStyles.sectionTitleContainer}>
                      <Text style={lightStyles.sectionTitle}>Top 3 Especies</Text>
                    </View>
                  </View>

                  <View style={lightStyles.speciesCard}>
                    {Object.entries(data.meta.speciesCounts)
                      .sort(([, a], [, b]) => b - a)
                      .slice(0, 3)
                      .map(([name, count], index, array) => {
                        const maxCount = array[0][1];
                        const percentage = (count / maxCount) * 100;
                        const rankColors = [colors.primary.green, colors.status.info, colors.primary.medium];

                        return (
                          <View key={name} style={[
                            lightStyles.speciesItem,
                            index < 2 && lightStyles.speciesItemBorder
                          ]}>
                            <View style={lightStyles.speciesItemHeader}>
                              <View style={lightStyles.speciesItemLeft}>
                                <View style={[lightStyles.speciesRank, { backgroundColor: rankColors[index] }]}>
                                  <Text style={lightStyles.speciesRankText}>{index + 1}</Text>
                                </View>
                                <Text style={[lightStyles.speciesName]}>
                                  {name}
                                </Text>
                              </View>
                              <Text style={[lightStyles.speciesCount]}>
                                {count}
                              </Text>
                            </View>
                            <View style={lightStyles.progressBarContainer}>
                              <View style={[
                                lightStyles.progressBar,
                                {
                                  width: `${percentage}%`,
                                  backgroundColor: rankColors[index]
                                }
                              ]} />
                            </View>
                          </View>
                        );
                      })}
                  </View>
                </View>
              )}
            </>
          )}
        </ScrollView>
      </View>
    </ImageBackground>
  );
}
