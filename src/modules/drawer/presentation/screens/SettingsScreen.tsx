import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, typography, borderRadius, shadows } from '@styles/theme';
import { SelectedTenant, StorageService } from '@utils/storage';
import {
  activateTenant,
  fetchMyTenants,
  Tenant,
} from '@modules/auth/data/authService';
import { TenantLocalRepository, TenantSelectorOption } from '@modules/auth/data/tenantLocalRepository';
import HeaderBar from './RegisterTree/components/HeaderBar';
import { hasInternetConnection } from '../../../../utils/networkService';
import { OfflineMapService, OFFLINE_MAP_CONFIG } from '@utils/offlineMapService';
import { preloadTenantLocationsForOffline } from '@utils/mapService';
import { getCurrentTenantMapConfig } from '@utils/tenantMapConfig';
import { SyncCoordinator } from '@sync/SyncCoordinator';

interface SettingsScreenProps {
  navigation: any;
  route?: {
    params?: {
      requiredTenantSetup?: boolean;
    };
  };
  onToggleDrawer?: () => void;
}

const normalizeTenantForStorage = (tenant: Tenant): SelectedTenant => ({
  tenantId: tenant.tenantId,
  tenantSlug: tenant.tenantSlug,
  tenantName: tenant.tenantName,
  cantonName: tenant.cantonName,
  isPrimary: tenant.isPrimary,
  center: tenant.center ?? null,
  zoom: tenant.zoom ?? null,
  bounds: tenant.bounds ?? null,
  boundaryGeoJson: null,
  mapVersion: tenant.mapVersion ?? null,
});

const mapLocalSelectorOptionToTenant = (item: TenantSelectorOption): Tenant => ({
  tenantId: item.tenantId,
  tenantSlug: item.tenantSlug,
  tenantName: item.tenantName,
  cantonName: item.cantonName,
  isPrimary: item.isPrimary,
  center: item.center ?? null,
  zoom: item.zoom ?? null,
  bounds: item.bounds ?? null,
  boundaryGeoJson: item.boundaryGeoJson ?? null,
  mapVersion: item.mapVersion ?? null,
});

export default function SettingsScreen({ navigation, route, onToggleDrawer }: SettingsScreenProps) {
  const insets = useSafeAreaInsets();
  const requiredTenantSetup = route?.params?.requiredTenantSetup === true;
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [activeTenantId, setActiveTenantId] = useState<number | null>(null);
  const [activating, setActivating] = useState<number | null>(null);
  const [preparing, setPreparing] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [lastPreparedAt, setLastPreparedAt] = useState<string | null>(null);
  const [isPublicMode, setIsPublicMode] = useState(false);

  const loadTenants = useCallback(async () => {
    setLoading(true);
    try {
      const [currentTenantId, selectedTenant, preparationMeta, online, publicMode] = await Promise.all([
        StorageService.getSelectedTenantId(),
        StorageService.getSelectedTenant(),
        StorageService.getTenantPreparationMeta(),
        hasInternetConnection(),
        StorageService.getPublicMode(),
      ]);

      setIsPublicMode(publicMode);
      setActiveTenantId(selectedTenant?.tenantId ?? currentTenantId);
      setLastPreparedAt(preparationMeta?.preparedAt ?? null);
      setIsOffline(!online);

      // En modo pruebas no se cargan ni muestran otros tenants
      if (publicMode) {
        if (selectedTenant) {
          setTenants([selectedTenant as unknown as Tenant]);
        }
        return;
      }

      if (online) {
        const result = await fetchMyTenants();
        if (result.length > 0) {
          setTenants(result);
          await TenantLocalRepository.saveCurrentUserAssignments(result).catch(() => {});
        } else {
          const localAssignments = await TenantLocalRepository.listSelectorTenants();
          setTenants(localAssignments.map(mapLocalSelectorOptionToTenant));
        }
      } else {
        const localAssignments = await TenantLocalRepository.listSelectorTenants();
        setTenants(localAssignments.map(mapLocalSelectorOptionToTenant));
      }
    } catch (error) {
      console.error('Error loading tenants:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadTenants();
    }, [loadTenants])
  );

  const prepareTenantOffline = useCallback(async (tenant: Tenant) => {
    const online = await hasInternetConnection();
    if (!online) {
      throw new Error('Necesitas conexión a internet para preparar el tenant.');
    }

    setPreparing(tenant.tenantId);
    try {
      await StorageService.saveSelectedTenant(normalizeTenantForStorage(tenant));
      const mapConfig = await getCurrentTenantMapConfig();

      await OfflineMapService.prepareTenantOffline({
        tenantId: tenant.tenantId,
        slug: tenant.tenantSlug,
        center: mapConfig.center,
        bounds: mapConfig.bounds,
        boundaryGeoJson: mapConfig.boundaryGeoJson || undefined,
        version: mapConfig.mapVersion || OFFLINE_MAP_CONFIG.VERSION,
      });

      const locationsCount = await preloadTenantLocationsForOffline(tenant.tenantId);
      const preparedAt = new Date().toISOString();
      await StorageService.saveTenantPreparationMeta({
        tenantId: tenant.tenantId,
        preparedAt,
        mapPackVersion: String(mapConfig.mapVersion || OFFLINE_MAP_CONFIG.VERSION),
        locationsCacheVersion: `${tenant.tenantId}-${locationsCount}-${preparedAt}`,
      });
      setLastPreparedAt(preparedAt);
    } finally {
      setPreparing(null);
    }
  }, []);

  const handleSelectTenant = async (tenant: Tenant) => {
    if (tenant.tenantId === activeTenantId) return;

    if (isOffline) {
      Alert.alert(
        'Sin conexión',
        'Necesitas conexión a internet para activar un tenant.',
      );
      return;
    }

    setActivating(tenant.tenantId);
    try {
      const result = await activateTenant(tenant.tenantId);
      if (result?.token) {
        await StorageService.clearMapDataCaches();
        setActiveTenantId(tenant.tenantId);
        await prepareTenantOffline(tenant);
        SyncCoordinator.sync().catch(() => {});
        navigation.navigate('Inicio');
      } else {
        Alert.alert('Error', 'No se pudo activar el tenant. Verifica tus permisos.');
      }
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Ocurrió un error al activar/preparar el tenant.');
    } finally {
      setActivating(null);
    }
  };

  const activeTenant = useMemo(
    () => tenants.find((t) => t.tenantId === activeTenantId),
    [tenants, activeTenantId]
  );
  const mustSetupTenant = requiredTenantSetup && !activeTenantId;

  const renderTenantItem = ({ item }: { item: Tenant }) => {
    const isActive = item.tenantId === activeTenantId;
    const isActivatingThis = activating === item.tenantId;
    const isBlocked = (activating !== null || preparing !== null) && !isActivatingThis;

    return (
      <TouchableOpacity
        style={[styles.tenantItem, isActive && styles.tenantItemActive, isBlocked && styles.tenantItemBlocked]}
        onPress={() => handleSelectTenant(item)}
        activeOpacity={0.7}
        disabled={activating !== null || preparing !== null || isOffline}
      >
        <View style={styles.tenantIcon}>
          <MaterialIcons
            name="location-city"
            size={22}
            color={isActive ? colors.primary.green : colors.text.secondary}
          />
        </View>
        <View style={styles.tenantInfo}>
          <Text style={[styles.tenantName, isActive && styles.tenantNameActive]}>
            {item.tenantName}
          </Text>
          {item.cantonName ? (
            <Text style={styles.tenantSubtitle}>{item.cantonName}</Text>
          ) : null}
          {item.isPrimary ? (
            <View style={styles.primaryBadge}>
              <Text style={styles.primaryBadgeText}>Principal</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.tenantRight}>
          {isActivatingThis ? (
            <ActivityIndicator size="small" color={colors.primary.green} />
          ) : isActive ? (
            <MaterialIcons name="check-circle" size={22} color={colors.primary.green} />
          ) : (
            <MaterialIcons name="radio-button-unchecked" size={22} color={colors.text.secondary} />
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <HeaderBar
        title="Configuración"
        icon="settings"
        onMenu={() => onToggleDrawer?.()}
        onBack={() => {
          if (mustSetupTenant) {
            Alert.alert('Tenant requerido', 'Debes activar un tenant para continuar.');
            return;
          }
          if (navigation?.canGoBack?.()) {
            navigation.goBack();
          }
        }}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {mustSetupTenant && (
          <View style={styles.tenantRequiredCard}>
            <MaterialIcons name="warning-amber" size={18} color={colors.status.warning} />
            <Text style={styles.tenantRequiredText}>
              Debes activar un tenant antes de usar la app en modo operativo.
            </Text>
          </View>
        )}

        <View style={styles.activeTenantCard}>
          <MaterialIcons name="domain" size={20} color={colors.primary.green} />
          <View style={styles.activeTenantInfo}>
            <Text style={styles.activeTenantLabel}>Tenant activo</Text>
            <Text style={styles.activeTenantName}>
              {activeTenant ? activeTenant.tenantName : 'Sin tenant seleccionado'}
            </Text>
          </View>
          {isOffline && (
            <View style={styles.offlineBadge}>
              <MaterialIcons name="cloud-off" size={14} color={colors.status.warning} />
              <Text style={styles.offlineBadgeText}>Offline</Text>
            </View>
          )}
        </View>

        {!isPublicMode && (
          <View style={styles.prepareSection}>
            <TouchableOpacity
              style={[
                styles.prepareButton,
                (isOffline || !activeTenant || preparing !== null) && styles.prepareButtonDisabled,
              ]}
              onPress={() => activeTenant && prepareTenantOffline(activeTenant)}
              disabled={isOffline || !activeTenant || preparing !== null}
              activeOpacity={0.8}
            >
              {preparing !== null ? (
                <ActivityIndicator size="small" color={colors.primary.dark} />
              ) : (
                <MaterialIcons name="download-for-offline" size={18} color={colors.primary.dark} />
              )}
              <Text style={styles.prepareButtonText}>
                {preparing !== null ? 'Preparando tenant...' : 'Preparar tenant para campo'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.prepareMetaText}>
              {lastPreparedAt
                ? `Última preparación: ${new Date(lastPreparedAt).toLocaleString()}`
                : 'Aún no has preparado este tenant para modo campo.'}
            </Text>
          </View>
        )}

        {isPublicMode ? (
          <View style={styles.section}>
            <View style={styles.testModeLockBanner}>
              <MaterialIcons name="lock" size={16} color="#FF8C00" />
              <Text style={styles.testModeLockText}>
                En modo pruebas el tenant está bloqueado. Solo puedes usar el tenant de pruebas activo.
              </Text>
            </View>
            {tenants.length > 0 && (
              <View style={[styles.tenantItem, styles.tenantItemActive, { opacity: 1 }]}>
                <View style={styles.tenantIcon}>
                  <MaterialIcons name="science" size={22} color={colors.primary.green} />
                </View>
                <View style={styles.tenantInfo}>
                  <Text style={[styles.tenantName, styles.tenantNameActive]}>
                    {tenants[0].tenantName}
                  </Text>
                  {tenants[0].cantonName ? (
                    <Text style={styles.tenantSubtitle}>{tenants[0].cantonName}</Text>
                  ) : null}
                  <View style={styles.primaryBadge}>
                    <Text style={styles.primaryBadgeText}>Tenant de pruebas</Text>
                  </View>
                </View>
                <View style={styles.tenantRight}>
                  <MaterialIcons name="check-circle" size={22} color={colors.primary.green} />
                </View>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {isOffline ? 'Tenants locales (solo lectura)' : 'Tus tenants disponibles'}
            </Text>

            {loading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.primary.green} />
              </View>
            ) : tenants.length === 0 ? (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="info-outline" size={40} color={colors.text.secondary} />
                <Text style={styles.emptyText}>
                  {isOffline
                    ? 'No hay tenants disponibles sin conexión.'
                    : 'No tienes tenants asignados. Contacta al administrador.'}
                </Text>
              </View>
            ) : (
              <FlatList
                data={tenants}
                keyExtractor={(item) => String(item.tenantId)}
                renderItem={renderTenantItem}
                scrollEnabled={false}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
              />
            )}
          </View>
        )}

        {!isPublicMode && isOffline && !loading && tenants.length > 0 && (
          <Text style={styles.offlineNote}>
            Modo offline: tenant en solo lectura. Conéctate para cambiar y preparar tenant.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  tenantRequiredCard: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    marginBottom: spacing.base,
    backgroundColor: `${colors.status.warning}1F`,
    borderRadius: borderRadius.base,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: `${colors.status.warning}55`,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  tenantRequiredText: {
    flex: 1,
    color: colors.status.warning,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
  },
  activeTenantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background.card,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    marginBottom: spacing.base,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: `${colors.primary.green}33`,
    ...shadows.md,
  },
  activeTenantInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  activeTenantLabel: {
    fontSize: typography.fontSize.xs,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  activeTenantName: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.semibold,
    color: colors.text.primary,
    marginTop: 2,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${colors.status.warning}22`,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
    gap: 4,
  },
  offlineBadgeText: {
    fontSize: typography.fontSize.xs,
    color: colors.status.warning,
    fontWeight: typography.fontWeight.medium,
  },
  prepareSection: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.base,
  },
  prepareButton: {
    backgroundColor: colors.primary.green,
    borderRadius: borderRadius.base,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    ...shadows.sm,
  },
  prepareButtonDisabled: {
    opacity: 0.55,
  },
  prepareButtonText: {
    color: colors.primary.dark,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  prepareMetaText: {
    marginTop: spacing.xs,
    color: colors.text.secondary,
    fontSize: typography.fontSize.xs,
  },
  section: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.base,
    backgroundColor: colors.background.card,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.sm,
  },
  sectionTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.md,
  },
  tenantItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.base,
    paddingHorizontal: spacing.base,
  },
  tenantItemActive: {
    backgroundColor: `${colors.primary.green}18`,
  },
  tenantItemBlocked: {
    opacity: 0.4,
  },
  tenantIcon: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.background.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  tenantInfo: {
    flex: 1,
  },
  tenantName: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.medium,
    color: colors.text.primary,
  },
  tenantNameActive: {
    color: colors.primary.green,
    fontWeight: typography.fontWeight.semibold,
  },
  tenantSubtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.text.secondary,
    marginTop: 2,
  },
  primaryBadge: {
    alignSelf: 'flex-start',
    backgroundColor: `${colors.status.info}33`,
    paddingHorizontal: spacing.base,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    marginTop: spacing.xs,
  },
  primaryBadgeText: {
    fontSize: typography.fontSize.xs,
    color: colors.status.info,
    fontWeight: typography.fontWeight.medium,
  },
  tenantRight: {
    marginLeft: spacing.md,
  },
  separator: {
    height: 1,
    backgroundColor: colors.background.primary,
    marginVertical: spacing.xs,
  },
  loadingContainer: {
    paddingVertical: spacing['2xl'],
    alignItems: 'center',
  },
  emptyContainer: {
    paddingVertical: spacing['2xl'],
    alignItems: 'center',
    gap: spacing.base,
  },
  emptyText: {
    textAlign: 'center',
    color: colors.text.secondary,
    fontSize: typography.fontSize.sm,
    lineHeight: 20,
    maxWidth: 280,
  },
  offlineNote: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    color: colors.status.warning,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
  },
  testModeLockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3E0',
    borderRadius: borderRadius.base,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: '#FFB74D55',
  },
  testModeLockText: {
    flex: 1,
    fontSize: typography.fontSize.sm,
    color: '#E65100',
    lineHeight: 18,
  },
});
