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
import { StorageService, UserData } from '@utils/storage';
import { showAlert } from '@components/Alerts';
import {
  activateTenant,
  fetchMyTenants,
  getUserRoles,
  setPrimaryTenant,
  Tenant,
} from '@modules/auth/data/authService';
import {
  TenantPreparationProgress,
  TenantPreparationService,
} from '@modules/auth/data/tenantPreparationService';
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

// Fondo claro de la pantalla: tinte muy suave del azul primario del tema, para que las cards blancas
// y el hero azul oscuro (colors.primary.dark) tengan contraste sin verse "hoja en blanco".
const LIGHT_SCREEN_BG = '#F2F5F7';
const LIGHT_CARD_BORDER = '#E3E9EE';

const ROLE_LABELS: Record<string, string> = {
  administrador: 'Administrador',
  investigador: 'Investigador',
  visitante: 'Visitante',
};

export default function SettingsScreen({ navigation, route, onToggleDrawer }: SettingsScreenProps) {
  const insets = useSafeAreaInsets();
  const requiredTenantSetup = route?.params?.requiredTenantSetup === true;

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [activeTenantId, setActiveTenantId] = useState<number | null>(null);
  const [activating, setActivating] = useState<number | null>(null);
  const [preparing, setPreparing] = useState<number | null>(null);
  const [settingPrimary, setSettingPrimary] = useState<number | null>(null);
  const [preparationProgress, setPreparationProgress] = useState<TenantPreparationProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [isPublicMode, setIsPublicMode] = useState(false);
  const [lastPreparedAt, setLastPreparedAt] = useState<string | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);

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

  const loadUserProfile = useCallback(async () => {
    try {
      const [storedUser, token] = await Promise.all([
        StorageService.getUserData(),
        StorageService.getToken(),
      ]);
      setUserData(storedUser);
      const roles = token ? getUserRoles(token) : [];
      setUserRole(roles.length > 0 ? roles[0] : null);
    } catch {
      setUserData(null);
      setUserRole(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadTenants();
      void loadUserProfile();
    }, [loadTenants, loadUserProfile])
  );

  const prepareTenantOffline = useCallback(async (tenant: Tenant) => {
    setPreparing(tenant.tenantId);
    setPreparationProgress({
      stage: 'connection',
      label: 'Iniciando preparación',
      percentage: 0,
    });
    try {
      const result = await TenantPreparationService.prepareForField(tenant, {
        onProgress: setPreparationProgress,
      });
      setLastPreparedAt(result.preparedAt);
    } catch (error: any) {
      setPreparationProgress({
        stage: 'error',
        label: 'Preparación incompleta',
        detail: error?.message || 'No se pudo preparar el tenant para campo.',
      });
      console.error('Preparación incompleta', error?.message || 'No se pudo preparar el tenant para campo.');
    } finally {
      setPreparing(null);
    }
  }, [preparationProgress]);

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
        setPreparationProgress(null);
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

  const getUserInitials = (): string => {
    if (isPublicMode) return 'DP';
    const first = userData?.nombre?.charAt(0) || '';
    const last = userData?.apellido?.charAt(0) || '';
    return `${first}${last}`.toUpperCase() || 'U';
  };

  const renderUserCard = () => (
    <View style={styles.userCard}>
      <View style={styles.userAvatar}>
        <Text style={styles.userAvatarText}>{getUserInitials()}</Text>
      </View>
      <View style={styles.userInfo}>
        <Text style={styles.userName} numberOfLines={1}>
          {isPublicMode
            ? 'Sesión de pruebas'
            : `${userData?.nombre ?? ''} ${userData?.apellido ?? ''}`.trim() || 'Usuario'}
        </Text>
        {!isPublicMode && !!userData?.email && (
          <View style={styles.userMetaRow}>
            <MaterialIcons name="mail-outline" size={13} color={colors.primary.green} />
            <Text style={styles.userMetaText} numberOfLines={1}>{userData.email}</Text>
          </View>
        )}
        {!isPublicMode && !!userData?.celular && (
          <View style={styles.userMetaRow}>
            <MaterialIcons name="phone-iphone" size={13} color={colors.primary.green} />
            <Text style={styles.userMetaText}>{userData.celular}</Text>
          </View>
        )}
        <View style={styles.userChipsRow}>
          {userRole && !isPublicMode && (
            <View style={styles.roleChip}>
              <MaterialIcons name="verified-user" size={12} color={colors.primary.dark} />
              <Text style={styles.roleChipText}>{ROLE_LABELS[userRole] || userRole}</Text>
            </View>
          )}
          {isPublicMode ? (
            <View style={[styles.roleChip, styles.testChip]}>
              <MaterialIcons name="science" size={12} color="#E65100" />
              <Text style={[styles.roleChipText, styles.testChipText]}>Modo pruebas</Text>
            </View>
          ) : userData ? (
            // Estar logueado implica cuenta habilitada (el login rechaza cuentas
            // pendientes), así que aquí la cuenta siempre está activa. OJO: NO usar
            // estado_solicitud — es el estado de la solicitud de rol, no de la cuenta.
            <View style={[styles.stateChip, styles.stateChipOk]}>
              <MaterialIcons name="check-circle" size={12} color={colors.status.success} />
              <Text style={[styles.stateChipText, { color: colors.status.success }]}>
                Cuenta activa
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );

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
        <View style={[styles.tenantIcon, isActive && styles.tenantIconActive]}>
          <MaterialIcons
            name="location-city"
            size={22}
            color={isActive ? colors.primary.dark : colors.text.medium}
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
              <MaterialIcons name="star-outline" size={22} color={colors.text.medium} />
            </TouchableOpacity>
          ) : null}

          {isActivatingThis ? (
            <ActivityIndicator size="small" color={colors.status.success} />
          ) : isActive ? (
            <MaterialIcons name="check-circle" size={22} color={colors.status.success} />
          ) : !isPublicMode ? (
            <MaterialIcons name="radio-button-unchecked" size={22} color="#C4CDD4" />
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
        {/* Perfil del usuario */}
        {renderUserCard()}

        {mustSetupTenant && (
          <View style={styles.tenantRequiredCard}>
            <MaterialIcons name="warning-amber" size={18} color={colors.status.warningDark} />
            <Text style={styles.tenantRequiredText}>
              Debes activar un tenant antes de usar la app en modo operativo.
            </Text>
          </View>
        )}

        {/* Tenant activo */}
        <View style={styles.activeTenantCard}>
          <View style={styles.activeTenantIconWrap}>
            <MaterialIcons name="domain" size={22} color={colors.primary.dark} />
          </View>
          <View style={styles.activeTenantInfo}>
            <Text style={styles.activeTenantLabel}>{isPublicMode ? 'Sesión de Pruebas' : 'Tenant activo'}</Text>
            <Text style={styles.activeTenantName}>
              {activeTenant ? activeTenant.tenantName : 'Sin tenant seleccionado'}
            </Text>
            {activeTenant?.cantonName ? (
              <Text style={styles.activeTenantCanton}>{activeTenant.cantonName}</Text>
            ) : null}
          </View>
          {isOffline && (
            <View style={styles.offlineBadge}>
              <MaterialIcons name="cloud-off" size={14} color={colors.status.warningDark} />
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
              <MaterialIcons name="arrow-forward" size={22} color={colors.primary.dark} />
            </TouchableOpacity>
          )}
        </View>

        {/* Modo campo: preparación offline del tenant */}
        {!isPublicMode && (
          <View style={styles.fieldModeCard}>
            <View style={styles.fieldModeHeader}>
              <View style={styles.fieldModeIconWrap}>
                <MaterialIcons name="download-for-offline" size={24} color={colors.primary.dark} />
              </View>
              <View style={styles.fieldModeTitleWrap}>
                <Text style={styles.fieldModeTitle}>Modo campo</Text>
                <Text style={styles.fieldModeSubtitle}>
                  Descarga catálogos, mapa y árboles del tenant para trabajar sin conexión.
                </Text>
              </View>
            </View>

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
                <MaterialIcons name="cloud-download" size={18} color={colors.primary.dark} />
              )}
              <Text style={styles.prepareButtonText}>
                {preparing !== null ? 'Preparando tenant...' : 'Preparar tenant para campo'}
              </Text>
            </TouchableOpacity>

            <View style={styles.prepareMetaRow}>
              <MaterialIcons
                name={lastPreparedAt ? 'check-circle' : 'info-outline'}
                size={14}
                color={lastPreparedAt ? colors.status.success : colors.text.medium}
              />
              <Text style={styles.prepareMetaText}>
                {lastPreparedAt
                  ? `Última preparación: ${new Date(lastPreparedAt).toLocaleString()}`
                  : 'Aún no has preparado este tenant para modo campo.'}
              </Text>
            </View>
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
                <View style={[styles.tenantIcon, styles.tenantIconActive]}>
                  <MaterialIcons name="science" size={22} color={colors.primary.dark} />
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
                  <MaterialIcons name="check-circle" size={22} color={colors.status.success} />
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
                <ActivityIndicator size="large" color={colors.primary.dark} />
              </View>
            ) : tenants.length === 0 ? (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="info-outline" size={40} color={colors.text.medium} />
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
    backgroundColor: LIGHT_SCREEN_BG,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },

  // ── Perfil del usuario (hero con la identidad de la app) ─────────────────
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.dark,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    gap: spacing.md,
    ...shadows.md,
  },
  userAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primary.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarText: {
    color: colors.primary.dark,
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    color: colors.primary.white,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  userMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 3,
  },
  userMetaText: {
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
    flexShrink: 1,
  },
  userChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary.green,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.base,
    paddingVertical: 3,
  },
  roleChipText: {
    color: colors.primary.dark,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  testChip: {
    backgroundColor: '#FFF3E0',
  },
  testChipText: {
    color: '#E65100',
  },
  stateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.base,
    paddingVertical: 3,
  },
  stateChipOk: {
    backgroundColor: `${colors.status.success}22`,
  },
  stateChipText: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
  },

  // ── Banner tenant requerido ──────────────────────────────────────────────
  tenantRequiredCard: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.base,
    backgroundColor: '#FFF7E8',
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
    color: colors.status.warningDark,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
  },

  // ── Tenant activo ────────────────────────────────────────────────────────
  activeTenantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.white,
    marginHorizontal: spacing.lg,
    marginTop: spacing.base,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: LIGHT_CARD_BORDER,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary.green,
    ...shadows.sm,
  },
  activeTenantIconWrap: {
    width: 42,
    height: 42,
    borderRadius: borderRadius.base,
    backgroundColor: `${colors.primary.green}33`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTenantInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  activeTenantLabel: {
    fontSize: typography.fontSize.xs,
    color: colors.text.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  activeTenantName: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: colors.primary.dark,
    marginTop: 2,
  },
  activeTenantCanton: {
    fontSize: typography.fontSize.sm,
    color: colors.text.medium,
    marginTop: 1,
  },
  // Botón "ir a Inicio" de la card de tenant activo. La card es row + alignItems:center y el bloque de
  // info tiene flex:1, así que queda a la derecha y centrado verticalmente.
  goToHomeButton: {
    marginLeft: spacing.md,
    padding: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: `${colors.primary.green}40`,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3E0',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
    gap: 4,
  },
  offlineBadgeText: {
    fontSize: typography.fontSize.xs,
    color: colors.status.warningDark,
    fontWeight: typography.fontWeight.medium,
  },

  // ── Modo campo (preparación offline) ─────────────────────────────────────
  fieldModeCard: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.base,
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: LIGHT_CARD_BORDER,
    ...shadows.sm,
  },
  fieldModeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  fieldModeIconWrap: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.full,
    backgroundColor: `${colors.primary.green}33`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldModeTitleWrap: {
    flex: 1,
  },
  fieldModeTitle: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: colors.primary.dark,
  },
  fieldModeSubtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.text.medium,
    marginTop: 2,
    lineHeight: 17,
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
  prepareMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  prepareMetaText: {
    flex: 1,
    color: colors.text.medium,
    fontSize: typography.fontSize.xs,
  },

  // ── Lista de tenants ─────────────────────────────────────────────────────
  section: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.base,
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: LIGHT_CARD_BORDER,
    ...shadows.sm,
  },
  sectionTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: colors.text.medium,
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
    backgroundColor: `${colors.primary.green}26`,
    borderWidth: 1,
    borderColor: `${colors.primary.green}80`,
  },
  tenantItemBlocked: {
    opacity: 0.4,
  },
  tenantIcon: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.sm,
    backgroundColor: LIGHT_SCREEN_BG,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  tenantIconActive: {
    backgroundColor: `${colors.primary.green}4D`,
  },
  tenantInfo: {
    flex: 1,
  },
  tenantName: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.medium,
    color: colors.text.dark,
  },
  tenantNameActive: {
    color: colors.primary.dark,
    fontWeight: typography.fontWeight.bold,
  },
  tenantSubtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.text.medium,
    marginTop: 2,
  },
  primaryBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: `${colors.status.info}1F`,
    paddingHorizontal: spacing.base,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    marginTop: spacing.xs,
  },
  primaryBadgeText: {
    fontSize: typography.fontSize.xs,
    color: colors.status.infoDark,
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
    backgroundColor: LIGHT_CARD_BORDER,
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
    color: colors.text.medium,
    fontSize: typography.fontSize.sm,
    lineHeight: 20,
    maxWidth: 280,
  },
  offlineNote: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    color: colors.status.warningDark,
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
