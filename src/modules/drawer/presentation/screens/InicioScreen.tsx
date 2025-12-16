import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, RefreshControl, Platform, UIManager } from 'react-native';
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
  { id: '3d', name: '3D', url: 'mapbox://styles/j4ime06/cmhyammdp00gi01schuoo5t3f' },
  { id: 'satellite', name: 'Sat', url: MapboxGL.StyleURL.SatelliteStreet },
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

  // Extremely Small Atomic White Card
  const StatCard = ({ title, value, icon, color }: { title: string, value: string | number, icon: string, color: string }) => (
    <View style={[
      globalComponentStyles.cardlight,
      {
        // Responsive width: on tablet 6 cols (approx 15%), on phone 3 cols (approx 30%)
        width: isTablet ? '15%' : '30%',
        // Remove flex: 1 to respect width, or keep it but ensure constraints
        minWidth: isTablet ? 120 : 60,
        margin: isTablet ? spacing.md : 6,
        paddingVertical: isTablet ? spacing.lg : 8,
        paddingHorizontal: 4,
        alignItems: 'center',
        elevation: 1,
        justifyContent: 'center',
        borderRadius: borderRadius.md,
      }
    ]}>
      <View style={{
        backgroundColor: `${color}15`,
        padding: isTablet ? 8 : 4,
        borderRadius: borderRadius.full,
        marginBottom: isTablet ? 8 : 2
      }}>
        <MaterialIcons name={icon as any} size={isTablet ? 24 : 16} color={color} />
      </View>
      <Text style={[globalTextStyles.heading3, {
        color: colors.text.dark,
        marginBottom: 0,
        fontSize: isTablet ? 20 : 14,
        lineHeight: isTablet ? 28 : 20
      }]}>
        {value}
      </Text>
      <Text style={[globalTextStyles.caption, {
        textAlign: 'center',
        fontSize: isTablet ? 14 : 9,
        color: colors.text.medium,
        lineHeight: isTablet ? 18 : 12
      }]}>
        {title}
      </Text>
    </View>
  );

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
        scrollEnabled={!mapInteractive} // Disable scroll when map is active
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
                gap: isTablet ? spacing.md : 2 // add gap support or fallback with margin
              }}>
                <StatCard
                  title="Total"
                  value={data?.meta?.totalTrees || 0}
                  icon="forest"
                  color={colors.primary.green}
                />
                <StatCard
                  title="Especies"
                  value={data?.meta?.totalSpecies || 0}
                  icon="category"
                  color={colors.status.info}
                />
                <StatCard
                  title="Verificados"
                  value={data?.meta?.verifiedTrees || 0}
                  icon="verified"
                  color={colors.pointsMap.verified}
                />
                <StatCard
                  title="Vivos"
                  value={data?.meta?.aliveTrees || 0}
                  icon="favorite"
                  color={colors.status.success}
                />
                <StatCard
                  title="Muertos"
                  value={data?.meta?.deadTrees || 0}
                  icon="cancel"
                  color={colors.status.error}
                />
                <StatCard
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
                height: isTablet ? 550 : 350,
                borderRadius: borderRadius.lg,
                overflow: 'hidden',
                ...shadows.md,
                borderWidth: 1,
                borderColor: colors.border.light,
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

                <View style={[globalComponentStyles.cardlight, { padding: 0, overflow: 'hidden' }]}>
                  {Object.entries(data.meta.speciesCounts)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 3) // Strict Top 3
                    .map(([name, count], index) => (
                      <View key={name} style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: spacing.md,
                        borderBottomWidth: index < 2 ? 1 : 0,
                        borderBottomColor: '#f0f0f0'
                      }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                          <View style={{
                            width: 24,
                            height: 24,
                            borderRadius: 12,
                            backgroundColor: index === 0 ? colors.primary.green : (index === 1 ? colors.status.info : colors.primary.medium),
                            justifyContent: 'center',
                            alignItems: 'center',
                            marginRight: spacing.sm
                          }}>
                            <Text style={[globalTextStyles.caption, { color: index === 0 ? colors.primary.dark : colors.text.white, fontWeight: 'bold' }]}>{index + 1}</Text>
                          </View>
                          <Text style={[globalTextStyles.bodySmall, {
                            flex: 1,
                            color: colors.text.dark,
                            fontWeight: '600',
                            fontSize: 12
                          }]}>
                            {name}
                          </Text>
                        </View>
                        <Text style={[globalTextStyles.caption, { fontWeight: 'bold', color: colors.text.medium }]}>{count} registros</Text>
                      </View>
                    ))}
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
