import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { StorageService } from '@utils/storage';
import { showAlert } from '@components/Alerts';
import {
  activateTenant,
  fetchMyTenants,
  setPrimaryTenant,
  Tenant,
} from '@modules/auth/data/authService';
import { TenantPreparationService } from '@modules/auth/data/tenantPreparationService';
import { useTenantPreparationStore, TenantPreparationBusyError } from '@store/index';
import {
  TenantLocalRepository,
  mapLocalSelectorOptionToTenant,
} from '@modules/auth/data/tenantLocalRepository';
import HeaderBar from './RegisterTree/components/HeaderBar';
import { hasInternetConnection } from '../../../../utils/networkService';
import { TenantPreparationProgressView } from './SettingsScreen/components/TenantPreparationProgressView';
import { isTenantDashboardLocalReady } from '@utils/mapService';

interface SettingsScreenProps {
  navigation: any;
  route?: {
    params?: {
      requiredTenantSetup?: boolean;
    };
  };
  onToggleDrawer?: () => void;
}

// Ámbar de la estrella de "principal". Mismo amarillo que la estrella de "foto principal" del registro,
// para que el concepto se lea igual en toda la app.
const PRIMARY_STAR_COLOR = '#FFC107';

export default function SettingsScreen({ navigation, route, onToggleDrawer }: SettingsScreenProps) {
  const insets = useSafeAreaInsets();
  const requiredTenantSetup = route?.params?.requiredTenantSetup === true;
  
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [activeTenantId, setActiveTenantId] = useState<number | null>(null);
  const [activating, setActivating] = useState<number | null>(null);
  const [settingPrimary, setSettingPrimary] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  // La preparación vive en un store global: sigue corriendo si el usuario sale de esta pantalla y
  // al volver se ve su progreso. Mientras corre no se puede activar otro tenant.
  const preparationStatus = useTenantPreparationStore((s) => s.status);
  const preparationTenantId = useTenantPreparationStore((s) => s.tenantId);
  const storeProgress = useTenantPreparationStore((s) => s.progress);
  const startPreparation = useTenantPreparationStore((s) => s.startPreparation);
  const preparing = preparationStatus === 'running' ? preparationTenantId : null;
  const [isOffline, setIsOffline] = useState(false);
  const [isPublicMode, setIsPublicMode] = useState(false);
  const [lastPreparedAt, setLastPreparedAt] = useState<string | null>(null);

  const loadTenants = useCallback(async () => {
    setLoading(true);
    try {
      const [currentTenantId, selectedTenant, online, publicMode] = await Promise.all([
        StorageService.getSelectedTenantId(),
        StorageService.getSelectedTenant(),
        hasInternetConnection(),
        StorageService.getPublicMode(),
      ]);
      const resolvedTenantId = selectedTenant?.tenantId ?? currentTenantId;
      const preparationMeta = resolvedTenantId
        ? await TenantPreparationService.getPreparationMeta(resolvedTenantId)
        : null;
      const localTenantReady = resolvedTenantId
        ? await isTenantDashboardLocalReady(resolvedTenantId)
        : false;

      setIsPublicMode(publicMode);
      setActiveTenantId(resolvedTenantId);
      setLastPreparedAt(localTenantReady ? preparationMeta?.preparedAt ?? null : null);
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
      console.error('[SettingsScreen] Error loading tenants:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadTenants();
    }, [loadTenants])
  );

  // El progreso del store solo aplica al tenant activo (p. ej. tras un error previo con otro tenant).
  const preparationProgress = preparationTenantId === activeTenantId ? storeProgress : null;

  const prepareTenantOffline = useCallback(async (tenant: Tenant) => {
    try {
      // El error ya lo avisa el store con un modal (en cualquier pantalla en la que esté el usuario).
      const result = await startPreparation(tenant);
      setLastPreparedAt(result.preparedAt);
    } catch (error) {
      if (error instanceof TenantPreparationBusyError) {
        showAlert({ variant: 'warning', title: 'Preparación en curso', message: error.message });
      }
    }
  }, [startPreparation]);

  // Si la preparación terminó mientras el usuario estaba en otra pantalla, refrescar la fecha.
  useEffect(() => {
    if (preparationStatus !== 'done' || preparationTenantId == null) return;
    TenantPreparationService.getPreparationMeta(preparationTenantId)
      .then((meta) => {
        if (meta?.preparedAt && preparationTenantId === activeTenantId) setLastPreparedAt(meta.preparedAt);
      })
      .catch(() => {});
  }, [preparationStatus, preparationTenantId, activeTenantId]);

  const handleSelectTenant = async (tenant: Tenant) => {
    if (tenant.tenantId === activeTenantId || activating !== null || preparing !== null) return;

    if (isOffline) {
      showAlert({
        variant: 'warning',
        title: 'Sin conexión',
        message: 'Necesitas conexión a internet para activar un tenant.',
      });
      return;
    }

    setActivating(tenant.tenantId);
    try {
      const result = await activateTenant(tenant.tenantId);
      if (result?.token) {
        await StorageService.clearMapDataCaches();
        await TenantPreparationService.saveActiveTenant(tenant);
        setActiveTenantId(tenant.tenantId);
        const preparationMeta = await TenantPreparationService.getPreparationMeta(tenant.tenantId);
        setLastPreparedAt(preparationMeta?.preparedAt ?? null);
        // Limpia un resultado anterior (listo/error) para que no se muestre bajo el tenant nuevo.
        useTenantPreparationStore.getState().dismissResult();
        // No se navega a Inicio automáticamente: el usuario suele encadenar acciones aquí (preparar el
        // tenant para campo, fijarlo como principal). Para ir a Inicio está el botón de la card
        // "Tenant activo". El banner de "tenant requerido" se limpia solo (mustSetupTenant deriva de
        // activeTenantId), así que no queda atrapado.
      } else {
        showAlert({
          variant: 'error',
          title: 'Error',
          message: 'No se pudo activar el tenant. Verifica tus permisos.',
        });
      }
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Ocurrió un error al activar el tenant.');
    } finally {
      setActivating(null);
    }
  };

  const activeTenant = useMemo(
    () => tenants.find((t) => t.tenantId === activeTenantId),
    [tenants, activeTenantId]
  );
  
  const mustSetupTenant = requiredTenantSetup && !activeTenantId;

  /**
   * Fija el tenant como PRINCIPAL: es el que el backend embebe en el JWT al iniciar sesión, así que
   * define en cuál entra el usuario la próxima vez. NO cambia el tenant activo de la sesión actual
   * (eso es "seleccionar" el tenant, más arriba).
   */
  const handleSetPrimary = async (tenant: Tenant) => {
    if (isOffline) {
      showAlert({
        variant: 'warning',
        title: 'Sin conexión',
        message: 'Necesitas conexión a internet para cambiar el tenant principal.',
      });
      return;
    }

    setSettingPrimary(tenant.tenantId);
    try {
      const ok = await setPrimaryTenant(tenant.tenantId);
      if (!ok) {
        showAlert({
          variant: 'error',
          title: 'Error',
          message: 'No se pudo establecer el tenant principal. Verifica tus permisos.',
        });
        return;
      }
      await loadTenants();
      showAlert({
        variant: 'success',
        title: 'Tenant principal actualizado',
        message: `"${tenant.tenantName}" será tu tenant al iniciar sesión.`,
      });
    } catch (error: any) {
      showAlert({
        variant: 'error',
        title: 'Error',
        message: error?.message || 'No se pudo establecer el tenant principal.',
      });
    } finally {
      setSettingPrimary(null);
    }
  };

  const renderTenantItem = ({ item }: { item: Tenant }) => {
    const isActive = item.tenantId === activeTenantId;
    const isActivatingThis = activating === item.tenantId;
    const isBlocked = (activating !== null || preparing !== null) && !isActivatingThis;
    const isSettingPrimaryThis = settingPrimary === item.tenantId;
    // El botón de "principal" solo tiene sentido en modo operativo, con conexión y si aún no lo es.
    const canSetPrimary =
      !item.isPrimary && !isPublicMode && !isOffline && settingPrimary === null;

    return (
      <TouchableOpacity
        style={[
          styles.tenantItem, 
          isActive && styles.tenantItemActive, 
          isBlocked && styles.tenantItemBlocked
        ]}
        onPress={() => handleSelectTenant(item)}
        activeOpacity={0.7}
        disabled={isBlocked || isOffline || isPublicMode}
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
          {item.isPrimary && !isPublicMode ? (
            <View style={styles.primaryBadge}>
              <MaterialIcons name="star" size={13} color={PRIMARY_STAR_COLOR} />
              <Text style={styles.primaryBadgeText}>Principal</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.tenantRight}>
          {/* Fijar como principal. TouchableOpacity propio: el row completo ya captura el press
              (seleccionar tenant), así que este botón no debe propagarlo. */}
          {isSettingPrimaryThis ? (
            <ActivityIndicator size="small" color={colors.status.warning} />
          ) : canSetPrimary ? (
            <TouchableOpacity
              style={styles.setPrimaryButton}
              onPress={() => handleSetPrimary(item)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={`Establecer ${item.tenantName} como tenant principal`}
            >
              <MaterialIcons name="star-outline" size={22} color={colors.text.secondary} />
            </TouchableOpacity>
          ) : null}

          {isActivatingThis ? (
            <ActivityIndicator size="small" color={colors.primary.green} />
          ) : isActive ? (
            <MaterialIcons name="check-circle" size={22} color={colors.primary.green} />
          ) : !isPublicMode ? (
            <MaterialIcons name="radio-button-unchecked" size={22} color={colors.text.secondary} />
          ) : null}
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
            showAlert({
              variant: 'warning',
              title: 'Tenant requerido',
              message: 'Debes activar un tenant para continuar.',
            });
            return;
          }
          navigation.goBack();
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
            <Text style={styles.activeTenantLabel}>{isPublicMode ? 'Sesión de Pruebas' : 'Tenant activo'}</Text>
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

          {/* Ir a Inicio con el tenant activo. Reemplaza la navegación automática que antes ocurría al
              seleccionar un tenant, para no sacar al usuario de Configuración a mitad de sus ajustes. */}
          {activeTenant && !isPublicMode && (
            <TouchableOpacity
              style={styles.goToHomeButton}
              onPress={() => navigation.navigate('Inicio')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Ir a Inicio del tenant activo"
            >
              <MaterialIcons name="arrow-forward" size={22} color={colors.primary.green} />
            </TouchableOpacity>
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
              {preparing !== null
                ? 'Puedes seguir usando la app: la descarga continúa en segundo plano.'
                : lastPreparedAt
                  ? `Última preparación: ${new Date(lastPreparedAt).toLocaleString()}`
                  : 'Aún no has preparado este tenant para modo campo.'}
            </Text>
            <TenantPreparationProgressView progress={preparationProgress} />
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
  // Botón "ir a Inicio" de la card de tenant activo. La card es row + alignItems:center y el bloque de
  // info tiene flex:1, así que queda a la derecha y centrado verticalmente.
  goToHomeButton: {
    marginLeft: spacing.md,
    padding: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: `${colors.primary.green}1A`,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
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
    flexDirection: 'row',
    alignItems: 'center',
    // Separación amplia: la estrella (fijar principal) y el radio (seleccionar) son acciones distintas
    // y pegadas se tocaban por error.
    gap: spacing.lg,
  },
  setPrimaryButton: {
    padding: spacing.xs,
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
