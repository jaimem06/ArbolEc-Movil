import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, RefreshControl, Platform, UIManager, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, globalComponentStyles, borderRadius, shadows } from '@styles/theme';
import { useScreenDimensions } from '../hooks/useScreenDimensions';
import { fetchDashboardData, DashboardData } from '@utils/mapService';
import MapComponent from '@components/MapComponent/MapComponent';
import Loader from '@components/Loader/Loader';
import MapboxGL from '@rnmapbox/maps';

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
  /* eslint-disable react-native/no-inline-styles */
  const { width: screenWidth, isTablet } = useScreenDimensions();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Interactive States
  const [currentMapStyle, setCurrentMapStyle] = useState(MAP_STYLES[0].url);
  const [mapInteractive, setMapInteractive] = useState(false);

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
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
          width: '31%',
          minWidth: isTablet ? 120 : 60,
          marginBottom: isTablet ? spacing.md : 12,
          paddingVertical: isTablet ? spacing.md : 6, // Ultra Compact
          paddingHorizontal: 2,
          alignItems: 'center',
          elevation: 2, // Minimal elevation
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.1,
          shadowRadius: 2,
          justifyContent: 'center',
          borderRadius: borderRadius.md,
          borderBottomWidth: 3,
          borderBottomColor: color,
        }
      ]}>
        <View style={{
          backgroundColor: `${color}15`,
          padding: isTablet ? 8 : 5, // Tiny icon container
          borderRadius: borderRadius.full,
          marginBottom: isTablet ? 6 : 2 // Tight spacing
        }}>
          <MaterialIcons name={icon as any} size={isTablet ? 24 : 18} color={color} />
        </View>
        <Text style={[globalTextStyles.heading3, {
          color: colors.text.dark,
          marginBottom: 0,
          fontSize: isTablet ? 18 : 14, // Small Value
          lineHeight: isTablet ? 26 : 20,
          fontWeight: '700'
        }]}>
          {value}
        </Text>
        <Text style={[globalTextStyles.caption, {
          textAlign: 'center',
          fontSize: isTablet ? 10 : 8, // Tiny Title
          color: colors.text.medium,
          fontWeight: '600',
          letterSpacing: 0.2,
          textTransform: 'uppercase'
        }]}>
          {title}
        </Text>
      </Animated.View>
    );
  };

  return (
    <View style={globalComponentStyles.container}>
      {/* Header */}
      <SafeAreaView edges={['top']} style={{ backgroundColor: colors.primary.dark }}>
        <View style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
        }}>
          <TouchableOpacity
            onPress={onToggleDrawer}
            style={{
              padding: spacing.sm,
              borderRadius: borderRadius.sm,
              backgroundColor: colors.primary.medium,
            }}
          >
            <MaterialIcons name="menu" size={24} color={colors.text.primary} />
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <FontAwesome5 name="tree" size={16} color={colors.primary.green} />
            <Text style={[globalTextStyles.heading3, { marginLeft: spacing.sm, fontSize: 18 }]}>
              Dashboard
            </Text>
          </View>

          <View style={{ width: 40 }} />
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ padding: spacing.md, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary.green} />}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!mapInteractive}
      >
        {loading && !refreshing && !data ? (
          <View style={{ height: 400, justifyContent: 'center', alignItems: 'center' }}>
            <Loader />
            <Text style={[globalTextStyles.bodyMedium, { marginTop: spacing.md }]}>Cargando datos...</Text>
          </View>
        ) : (
          <>
            {/* Stats Compact Grid */}
            <View style={{ marginBottom: spacing.md }}>
              <View style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                gap: isTablet ? spacing.md : 2
              }}>
                <StatCard
                  index={0}
                  title="Total"
                  value={data?.meta?.totalTrees || 0}
                  icon="forest"
                  color={colors.primary.green}
                />
                <StatCard
                  index={1}
                  title="Especies"
                  value={data?.meta?.totalSpecies || 0}
                  icon="category"
                  color={colors.status.info}
                />
                <StatCard
                  index={2}
                  title="Verificados"
                  value={data?.meta?.verifiedTrees || 0}
                  icon="verified"
                  color={colors.pointsMap.verified}
                />
                <StatCard
                  index={3}
                  title="Vivos"
                  value={data?.meta?.aliveTrees || 0}
                  icon="favorite"
                  color={colors.status.success}
                />
                <StatCard
                  index={4}
                  title="Muertos"
                  value={data?.meta?.deadTrees || 0}
                  icon="cancel"
                  color={colors.status.error}
                />
                <StatCard
                  index={5}
                  title="S/Verificar"
                  value={data?.meta?.unverifiedTrees || 0}
                  icon="warning"
                  color={colors.pointsMap.unverified}
                />
              </View>
            </View>

            {/* Map Section - Interactive with Overlay */}
            <View style={{ marginBottom: spacing.lg }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm }}>
                <Text style={globalTextStyles.heading3}>Mapa</Text>

                {/* Map Style Selector */}
                <View style={{ flexDirection: 'row', backgroundColor: colors.primary.medium, borderRadius: borderRadius.sm, padding: 2 }}>
                  {MAP_STYLES.map((style) => (
                    <TouchableOpacity
                      key={style.id}
                      onPress={() => setCurrentMapStyle(style.url)}
                      style={{
                        paddingVertical: 4,
                        paddingHorizontal: 8,
                        borderRadius: borderRadius.sm,
                        backgroundColor: currentMapStyle === style.url ? colors.primary.green : 'transparent',
                      }}
                    >
                      <Text style={[
                        globalTextStyles.caption,
                        {
                          color: currentMapStyle === style.url ? colors.primary.dark : colors.text.secondary,
                          fontWeight: currentMapStyle === style.url ? 'bold' : 'normal',
                          fontSize: 10
                        }
                      ]}>
                        {style.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={{
                height: isTablet ? 550 : 380,
                borderRadius: 24,
                overflow: 'hidden',
                elevation: 6,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.2,
                shadowRadius: 8,
                borderWidth: 4,
                borderColor: colors.text.white,
                backgroundColor: colors.background.dark,
                position: 'relative'
              }}>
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
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      backgroundColor: 'rgba(0,0,0,0.3)',
                      justifyContent: 'center',
                      alignItems: 'center',
                      zIndex: 10
                    }}
                  >
                    <View style={{
                      backgroundColor: colors.primary.dark,
                      paddingVertical: 8,
                      paddingHorizontal: 16,
                      borderRadius: borderRadius.full,
                      flexDirection: 'row',
                      alignItems: 'center'
                    }}>
                      <MaterialIcons name="touch-app" size={16} color={colors.primary.green} style={{ marginRight: 6 }} />
                      <Text style={[globalTextStyles.caption, { color: colors.text.primary, fontWeight: 'bold' }]}>
                        Activar Mapa
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}

                {/* Close Interaction Button */}
                {mapInteractive && (
                  <TouchableOpacity
                    onPress={() => setMapInteractive(false)}
                    style={{
                      position: 'absolute',
                      top: 10,
                      right: 10,
                      backgroundColor: colors.primary.dark,
                      padding: 8,
                      borderRadius: borderRadius.full,
                      zIndex: 20,
                      ...shadows.sm
                    }}
                  >
                    <MaterialIcons name="close" size={20} color={colors.text.white} />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Top 3 Species List (Fixed) */}
            {data?.meta?.speciesCounts && (
              <View style={{ marginBottom: spacing.lg }}>
                <Text style={[globalTextStyles.heading3, { marginBottom: spacing.md }]}>Top 3 Especies</Text>

                <View style={[globalComponentStyles.cardlight, { padding: 0, overflow: 'hidden', borderRadius: 20 }]}>
                  {Object.entries(data.meta.speciesCounts)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 3)
                    .map(([name, count], index, array) => {
                      const maxCount = array[0][1];
                      const percentage = (count / maxCount) * 100;

                      return (
                        <View key={name} style={{
                          padding: spacing.md,
                          borderBottomWidth: index < 2 ? 1 : 0,
                          borderBottomColor: '#f0f0f0'
                        }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                              <View style={{
                                width: 28,
                                height: 28,
                                borderRadius: 14,
                                backgroundColor: index === 0 ? colors.primary.green : (index === 1 ? colors.status.info : '#E0E0E0'),
                                justifyContent: 'center',
                                alignItems: 'center',
                                marginRight: spacing.sm,
                                elevation: 2
                              }}>
                                <Text style={[globalTextStyles.bodySmall, {
                                  color: index === 0 || index === 1 ? colors.text.white : colors.text.dark,
                                  fontWeight: 'bold',
                                  fontSize: isTablet ? 14 : 12,
                                  textAlign: 'center',
                                  textAlignVertical: 'center',
                                  includeFontPadding: false,
                                  lineHeight: isTablet ? 18 : 16
                                }]}>{index + 1}</Text>
                              </View>
                              <Text style={[globalTextStyles.bodyMedium, {
                                flex: 1,
                                color: colors.text.dark,
                                fontWeight: '700',
                                fontSize: isTablet ? 16 : 14
                              }]}>
                                {name}
                              </Text>
                            </View>
                            <Text style={[globalTextStyles.bodySmall, {
                              fontWeight: 'bold',
                              color: colors.primary.dark,
                              fontSize: isTablet ? 14 : 12
                            }]}>{count} registros</Text>
                          </View>
                          <View style={{ height: 6, backgroundColor: '#f0f0f0', borderRadius: 3, width: '100%', overflow: 'hidden' }}>
                            <View style={{
                              height: '100%',
                              width: `${percentage}%`,
                              backgroundColor: index === 0 ? colors.primary.green : (index === 1 ? colors.status.info : colors.primary.medium),
                              borderRadius: 3
                            }} />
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
