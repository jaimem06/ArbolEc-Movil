import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import ScreenHeader from '@components/ScreenHeader';
import { fetchMyTenants } from '@modules/auth/data/authService';
import { useCitizenReportBadgeStore } from '@store/index';
import { colors } from '@styles/theme';
import { ApiError } from '@utils/apiUtils';
import { hasInternetConnection } from '@utils/networkService';
import {
  fetchMyAssignedReports,
  fetchTenantReports,
  type CitizenReportSummary,
  type ReportPage,
} from '../../data/citizenReportService';
import { mapReportError, mergeById, type MappedReportError, type ReportEstado } from '../../domain/reportRules';
import ReportCard from '../components/ReportCard';
import { useReportSession, useSessionExpiredExit } from '../hooks/useReportSession';
import { styles } from './AssignedReportsScreen.styles';

export type ReportTabKey = 'unassigned' | 'inProgress' | 'mine' | 'closed';

interface TabDef {
  key: ReportTabKey;
  label: string;
  /** 'tenant' = listado del tenant activo (admin); 'mine' = asignados al usuario. */
  scope: 'tenant' | 'mine';
  estados: ReportEstado[];
  empty: string;
}

const buildTabs = (isAdmin: boolean): TabDef[] => {
  const mine: TabDef = {
    key: 'mine',
    label: 'Asignados a mí',
    scope: 'mine',
    estados: ['asignado', 'en_atencion'],
    empty: 'No tienes reportes por atender.',
  };
  if (!isAdmin) {
    return [
      mine,
      { key: 'closed', label: 'Cerrados', scope: 'mine', estados: ['resuelto', 'descartado'], empty: 'Aún no cierras reportes.' },
    ];
  }
  return [
    { key: 'unassigned', label: 'Por asignar', scope: 'tenant', estados: ['pendiente'], empty: 'No hay reportes nuevos por asignar.' },
    { key: 'inProgress', label: 'En curso', scope: 'tenant', estados: ['asignado', 'en_atencion'], empty: 'No hay reportes en atención.' },
    mine,
    { key: 'closed', label: 'Cerrados', scope: 'tenant', estados: ['resuelto', 'descartado'], empty: 'Aún no hay reportes cerrados.' },
  ];
};

type TabStatus = 'idle' | 'loading' | 'ready' | 'error';

interface TabState {
  items: CitizenReportSummary[];
  page: number;
  hasMore: boolean;
  total: number;
  status: TabStatus;
  error: MappedReportError | null;
  refreshing: boolean;
  loadingMore: boolean;
}

const INITIAL_TAB: TabState = {
  items: [],
  page: 0,
  hasMore: false,
  total: 0,
  status: 'idle',
  error: null,
  refreshing: false,
  loadingMore: false,
};

const NO_TENANT_ERROR: MappedReportError = {
  message: 'Selecciona un tenant activo en Configuración para ver sus reportes.',
  kind: 'terminal',
  code: 'noTenant',
  alreadyReceived: false,
};

interface AssignedReportsScreenProps {
  navigation: any;
  route: { params?: { initialTab?: ReportTabKey } };
  onToggleDrawer: () => void;
}

export default function AssignedReportsScreen({ navigation, route, onToggleDrawer }: AssignedReportsScreenProps) {
  const session = useReportSession();
  const exitExpiredSession = useSessionExpiredExit();
  const refreshBadge = useCitizenReportBadgeStore((state) => state.refresh);
  const tabs = useMemo(() => buildTabs(session.isAdmin), [session.isAdmin]);
  const [activeTab, setActiveTab] = useState<ReportTabKey | null>(null);
  const [tabStates, setTabStates] = useState<Partial<Record<ReportTabKey, TabState>>>({});
  const [tenantNames, setTenantNames] = useState<Record<number, string>>({});
  const requestIds = useRef<Partial<Record<ReportTabKey, number>>>({});
  const tabStatesRef = useRef(tabStates);
  tabStatesRef.current = tabStates;

  // Pestaña inicial: la pedida (p. ej. desde una notificación) o la primera disponible para el rol.
  useEffect(() => {
    if (!session.ready) return;
    const requested = route.params?.initialTab;
    setActiveTab(requested && tabs.some((tab) => tab.key === requested) ? requested : tabs[0].key);
  }, [route.params?.initialTab, session.ready, tabs]);

  // Nombres de tenant para marcar los reportes asignados de otro cantón (la bandeja propia no filtra).
  useEffect(() => {
    if (!session.ready || !session.userId) return;
    let active = true;
    fetchMyTenants()
      .then((tenants) => {
        if (!active) return;
        setTenantNames(Object.fromEntries(tenants.map((tenant) => [tenant.tenantId, tenant.tenantName])));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [session.ready, session.userId]);

  const patchTab = useCallback((key: ReportTabKey, patch: Partial<TabState>) => {
    setTabStates((current) => ({ ...current, [key]: { ...(current[key] ?? INITIAL_TAB), ...patch } }));
  }, []);

  const loadTab = useCallback(
    async (key: ReportTabKey, mode: 'initial' | 'refresh' | 'silent' | 'more') => {
      const tab = tabs.find((candidate) => candidate.key === key);
      if (!tab) return;
      const current = tabStatesRef.current[key] ?? INITIAL_TAB;
      if (mode === 'more' && (!current.hasMore || current.loadingMore || current.status !== 'ready')) return;

      const requestId = (requestIds.current[key] ?? 0) + 1;
      requestIds.current[key] = requestId;
      const isCurrent = () => requestIds.current[key] === requestId;

      if (mode === 'initial') patchTab(key, { status: 'loading', error: null });
      if (mode === 'refresh') patchTab(key, { refreshing: true });
      if (mode === 'more') patchTab(key, { loadingMore: true });

      if (tab.scope === 'tenant' && !session.tenantId) {
        patchTab(key, { ...INITIAL_TAB, status: 'error', error: NO_TENANT_ERROR });
        return;
      }

      try {
        if (!(await hasInternetConnection())) {
          throw new ApiError(0, null, 'Sin conexión');
        }
        const page = mode === 'more' ? current.page + 1 : 1;
        const result: ReportPage =
          tab.scope === 'tenant'
            ? await fetchTenantReports({ estados: tab.estados, tenantId: session.tenantId!, page })
            : await fetchMyAssignedReports({ estados: tab.estados, page });
        if (!isCurrent()) return;
        const latest = tabStatesRef.current[key] ?? INITIAL_TAB;
        patchTab(key, {
          items: mode === 'more' ? mergeById(latest.items, result.data) : result.data,
          page: result.pagination.page,
          hasMore: result.pagination.hasMore,
          total: result.pagination.total,
          status: 'ready',
          error: null,
          refreshing: false,
          loadingMore: false,
        });
      } catch (error) {
        if (!isCurrent()) return;
        const mapped = mapReportError(error);
        const latest = tabStatesRef.current[key] ?? INITIAL_TAB;
        // Con datos en pantalla, un fallo al refrescar o paginar no los borra.
        if (latest.items.length > 0 && mode !== 'initial') {
          patchTab(key, { refreshing: false, loadingMore: false, error: mapped });
        } else {
          patchTab(key, { ...INITIAL_TAB, status: 'error', error: mapped });
        }
      }
    },
    [patchTab, session.tenantId, tabs],
  );

  // Al enfocar (y al cambiar de pestaña): primera carga o refresco silencioso tras volver del detalle.
  useFocusEffect(
    useCallback(() => {
      if (!activeTab) return;
      const state = tabStatesRef.current[activeTab];
      loadTab(activeTab, state && state.status === 'ready' ? 'silent' : 'initial');
    }, [activeTab, loadTab]),
  );

  // El badge del menú refleja lo que se acaba de atender en el detalle.
  useFocusEffect(
    useCallback(() => {
      refreshBadge({ force: true });
    }, [refreshBadge]),
  );

  const openReport = useCallback(
    (report: CitizenReportSummary) => navigation.navigate('AssignedReportDetail', { reportId: report.id }),
    [navigation],
  );

  const activeDef = tabs.find((tab) => tab.key === activeTab) ?? null;
  const activeState = (activeTab && tabStates[activeTab]) || INITIAL_TAB;

  const renderState = () => {
    if (!session.ready || !activeDef || activeState.status === 'idle' || activeState.status === 'loading') {
      return (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary.green} />
          <Text style={styles.stateText}>Cargando reportes…</Text>
        </View>
      );
    }
    if (activeState.status === 'error' && activeState.error) {
      const { error } = activeState;
      const isSession = error.kind === 'session';
      return (
        <View style={styles.centered}>
          <MaterialIcons
            name={error.kind === 'offline' ? 'wifi-off' : isSession ? 'lock-clock' : 'error-outline'}
            size={48}
            color={error.kind === 'offline' ? colors.text.tertiary : colors.status.error}
          />
          <Text style={styles.stateTitle}>{error.kind === 'offline' ? 'Sin conexión' : 'No se pudieron cargar'}</Text>
          <Text style={styles.stateText}>{error.message}</Text>
          {error.code !== 'noTenant' && (
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => (isSession ? exitExpiredSession() : loadTab(activeDef.key, 'initial'))}
              activeOpacity={0.8}
            >
              <MaterialIcons name={isSession ? 'login' : 'refresh'} size={18} color={colors.primary.dark} />
              <Text style={styles.retryButtonText}>{isSession ? 'Iniciar sesión' : 'Reintentar'}</Text>
            </TouchableOpacity>
          )}
        </View>
      );
    }
    return null;
  };

  const showTenantColumn = activeDef?.scope === 'tenant';
  const stateView = renderState();

  return (
    <View style={styles.container}>
      <ScreenHeader title="Reportes Ciudadanos" onToggleDrawer={onToggleDrawer} icon="report-problem" />

      {tabs.length > 1 && (
        <View style={styles.tabsBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsContent}>
            {tabs.map((tab) => {
              const selected = tab.key === activeTab;
              const total = tabStates[tab.key]?.status === 'ready' ? tabStates[tab.key]!.total : null;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.tab, selected && styles.tabActive]}
                  onPress={() => setActiveTab(tab.key)}
                  activeOpacity={0.8}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.tabText, selected && styles.tabTextActive]}>{tab.label}</Text>
                  {total !== null && total > 0 && (
                    <View style={[styles.tabCount, selected && styles.tabCountActive]}>
                      <Text style={[styles.tabCountText, selected && styles.tabCountTextActive]}>{total}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {stateView ?? (
        <FlatList
          data={activeState.items}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <ReportCard
              report={item}
              onPress={openReport}
              showAssignee={showTenantColumn && item.estado !== 'pendiente'}
              tenantLabel={
                !showTenantColumn && item.tenantId && item.tenantId !== session.tenantId
                  ? tenantNames[item.tenantId] ?? 'Otro cantón'
                  : null
              }
            />
          )}
          contentContainerStyle={[styles.listContent, activeState.items.length === 0 && styles.listEmpty]}
          refreshControl={
            <RefreshControl
              refreshing={activeState.refreshing}
              onRefresh={() => activeDef && loadTab(activeDef.key, 'refresh')}
              tintColor={colors.primary.green}
              colors={[colors.primary.dark]}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => activeDef && loadTab(activeDef.key, 'more')}
          ListHeaderComponent={
            activeState.error && activeState.items.length > 0 ? (
              <View style={styles.inlineError}>
                <MaterialIcons name="error-outline" size={16} color={colors.status.warning} />
                <Text style={styles.inlineErrorText}>{activeState.error.message}</Text>
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.centered}>
              <MaterialIcons name="task-alt" size={48} color={colors.primary.green} />
              <Text style={styles.stateTitle}>Todo al día</Text>
              <Text style={styles.stateText}>{activeDef?.empty}</Text>
            </View>
          }
          ListFooterComponent={
            activeState.loadingMore ? <ActivityIndicator style={styles.footerLoader} color={colors.primary.green} /> : null
          }
        />
      )}
    </View>
  );
}
