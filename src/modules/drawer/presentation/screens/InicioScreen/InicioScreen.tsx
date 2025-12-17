import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, RefreshControl, Platform, UIManager, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, globalComponentStyles, borderRadius, shadows } from '@styles/theme';
import { useScreenDimensions } from '../../hooks/useScreenDimensions';
import { fetchDashboardData, DashboardData } from '@utils/mapService';
import MapComponent from '@components/MapComponent/MapComponent';
import Loader from '@components/Loader/Loader';
import MapboxGL from '@rnmapbox/maps';
import { createStyles } from './InicioScreen.styles';

// Enable LayoutAnimation for Android
if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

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

  // Interactive States
  const [currentMapStyle, setCurrentMapStyle] = useState(MAP_STYLES[0].url);
  const [mapInteractive, setMapInteractive] = useState(false);

  const styles = createStyles(isTablet);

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

  // Animation Values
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
        globalComponentStyles.cardlight,
        styles.statCard,
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
          borderBottomWidth: 3,
          borderBottomColor: color,
        }
      ]}>
        <View style={[styles.statIconContainer, { backgroundColor: `${color}15` }]}>
          <MaterialIcons name={icon as any} size={isTablet ? 28 : 20} color={color} />
        </View>
        <Text style={[globalTextStyles.heading3, styles.statValue]}>
          {value}
        </Text>
        <Text style={[globalTextStyles.caption, styles.statTitle]}>
          {title}
        </Text>
      </Animated.View>
    );
  };

  return (
    <View style={globalComponentStyles.container}>
      {/* Header */}
      <SafeAreaView edges={['top']} style={styles.headerContainer}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={onToggleDrawer} style={styles.menuButton}>
            <MaterialIcons name="menu" size={24} color={colors.primary.green} />
          </TouchableOpacity>

          <View style={styles.headerTitleContainer}>
            <FontAwesome5 name="tree" size={18} color={colors.primary.green} />
            <Text style={[globalTextStyles.heading3, styles.headerTitle]}>
              Bienvenido a Arbol EC
            </Text>
          </View>

          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary.green} />}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!mapInteractive}
      >
        {loading && !refreshing && !data ? (
          <View style={styles.loadingContainer}>
            <Loader />
            <Text style={[globalTextStyles.bodyMedium, styles.loadingText]}>Cargando datos...</Text>
          </View>
        ) : (
          <>
            {/* Stats Compact Grid */}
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

            {/* Map Section - Interactive with Overlay */}
            <View style={styles.mapSection}>
              <View style={styles.mapHeader}>
                <Text style={[globalTextStyles.heading3, styles.mapTitle]}>Mapa</Text>

                {/* Map Style Selector */}
                <View style={styles.styleSelector}>
                  {MAP_STYLES.map((style) => (
                    <TouchableOpacity
                      key={style.id}
                      onPress={() => setCurrentMapStyle(style.url)}
                      style={[
                        styles.styleButton,
                        currentMapStyle === style.url && styles.styleButtonActive
                      ]}
                    >
                      <Text style={[
                        globalTextStyles.caption,
                        styles.styleButtonText,
                        currentMapStyle === style.url ? styles.styleButtonTextActive : styles.styleButtonTextInactive
                      ]}>
                        {style.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.mapContainer}>
                <MapComponent
                  loadTrees={true}
                  showTreeDetails={true}
                  data={data?.locations}
                  mapStyle={currentMapStyle}
                  initialZoom={15}
                  loadingEnabled={false}
                />

                {/* Interaction Overlay */}
                {!mapInteractive && (
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={() => setMapInteractive(true)}
                    style={styles.mapOverlay}
                  >
                    <View style={styles.mapActivateButton}>
                      <MaterialIcons name="touch-app" size={18} color={colors.primary.green} />
                      <Text style={[globalTextStyles.caption, styles.mapActivateText]}>
                        Activar Mapa
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}

                {/* Close Interaction Button */}
                {mapInteractive && (
                  <TouchableOpacity
                    onPress={() => setMapInteractive(false)}
                    style={styles.mapCloseButton}
                  >
                    <MaterialIcons name="close" size={22} color={colors.text.white} />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Top 3 Species List */}
            {data?.meta?.speciesCounts && (
              <View style={styles.speciesSection}>
                <View style={styles.speciesHeader}>
                  <Text style={[globalTextStyles.heading3, styles.speciesTitle]}>Top 3 Especies</Text>
                </View>

                <View style={styles.speciesCard}>
                  {Object.entries(data.meta.speciesCounts)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 3)
                    .map(([name, count], index, array) => {
                      const maxCount = array[0][1];
                      const percentage = (count / maxCount) * 100;
                      const rankColors = [colors.primary.green, colors.status.info, colors.primary.medium];

                      return (
                        <View key={name} style={[
                          styles.speciesItem,
                          index < 2 && styles.speciesItemBorder
                        ]}>
                          <View style={styles.speciesItemHeader}>
                            <View style={styles.speciesItemLeft}>
                              <View style={[styles.speciesRank, { backgroundColor: rankColors[index] }]}>
                                <Text style={styles.speciesRankText}>{index + 1}</Text>
                              </View>
                              <Text style={[globalTextStyles.bodyMedium, styles.speciesName]}>
                                {name}
                              </Text>
                            </View>
                            <Text style={[globalTextStyles.bodySmall, styles.speciesCount]}>
                              {count}
                            </Text>
                          </View>
                          <View style={styles.progressBarContainer}>
                            <View style={[
                              styles.progressBar,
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
  );
}
