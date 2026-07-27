import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '@styles/theme';
import { scale } from '@styles/utils';
import ScreenHeader from '@components/ScreenHeader';
import { StorageService } from '@utils/storage';
import { isAdmin as isAdminToken } from '@modules/auth/data/authService';
import {
  CitizenReportSummary,
  fetchMyAssignedReports,
  fetchReportsByEstado,
} from '../../data/citizenReportService';
import {
  PRIORITY_COLORS,
  PRIORITY_LABELS,
  ESTADO_LABELS,
  formatReportDate,
} from '../components/reportUi';

interface AssignedReportsScreenProps {
  navigation: any;
  onToggleDrawer: () => void;
}

type TabKey = 'activos' | 'resueltos' | 'pendientes';

const TAB_LABELS: Record<TabKey, string> = {
  activos: 'Asignados a mí',
  resueltos: 'Resueltos',
  pendientes: 'Por asignar',
};

export default function AssignedReportsScreen({ navigation, onToggleDrawer }: AssignedReportsScreenProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('activos');
  const [reports, setReports] = useState<CitizenReportSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);

  useEffect(() => {
    StorageService.getToken()
      .then(token => setIsAdminUser(!!token && isAdminToken(token)))
      .catch(() => setIsAdminUser(false));
  }, []);

  const loadReports = useCallback(
    async (tab: TabKey, viaRefresh = false) => {
      if (viaRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);
      try {
        const page =
          tab === 'pendientes'
            ? await fetchReportsByEstado('pendiente')
            : await fetchMyAssignedReports(tab === 'resueltos' ? 'resuelto' : 'asignado,en_atencion');
        setReports(page.data);
      } catch {
        setErrorMessage('No se pudieron cargar los reportes. Verifica tu conexión.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      loadReports(activeTab);
    }, [loadReports, activeTab]),
  );

  const visibleTabs: TabKey[] = isAdminUser
    ? ['activos', 'pendientes', 'resueltos']
    : ['activos', 'resueltos'];

  const renderReportCard = (report: CitizenReportSummary) => {
    const priorityColor = report.prioridad ? PRIORITY_COLORS[report.prioridad] : '#94A3B8';
    return (
      <TouchableOpacity
        key={report.id}
        style={styles.card}
        activeOpacity={0.75}
        onPress={() => navigation.navigate('AssignedReportDetail', { reportId: report.id })}
      >
        {report.thumbnail ? (
          <Image source={{ uri: report.thumbnail }} style={styles.cardThumb} />
        ) : (
          <View style={[styles.cardThumb, styles.cardThumbPlaceholder]}>
            <MaterialCommunityIcons name="tree" size={scale(26)} color="#94A3B8" />
          </View>
        )}
        <View style={styles.cardBody}>
          <View style={styles.cardTopRow}>
            <Text style={styles.cardCode} numberOfLines={1}>
              {report.arbol.codigo || report.arbol.id}
            </Text>
            <View style={[styles.priorityBadge, { backgroundColor: priorityColor }]}>
              <Text style={styles.priorityBadgeText}>
                {report.prioridad ? PRIORITY_LABELS[report.prioridad] : 'Sin asignar'}
              </Text>
            </View>
          </View>
          <Text style={styles.cardDescription} numberOfLines={2}>
            {report.descripcion ||
              report.problemas.map(problema => problema.descripcion).filter(Boolean).join(', ') ||
              'Sin descripción'}
          </Text>
          <View style={styles.cardBottomRow}>
            <Text style={styles.cardMeta}>{ESTADO_LABELS[report.estado]}</Text>
            <Text style={styles.cardMeta}>{formatReportDate(report.createdAt)}</Text>
          </View>
        </View>
        <MaterialIcons name="chevron-right" size={scale(22)} color="#94A3B8" />
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Reportes Ciudadanos" icon="report-problem" onToggleDrawer={onToggleDrawer} />

      <View style={styles.tabsRow}>
        {visibleTabs.map(tab => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
            activeOpacity={0.7}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {TAB_LABELS[tab]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadReports(activeTab, true)} />
        }
      >
        {loading && <ActivityIndicator color={colors.primary.green} style={styles.loader} />}

        {!loading && errorMessage && (
          <TouchableOpacity style={styles.emptyBox} onPress={() => loadReports(activeTab)}>
            <MaterialIcons name="refresh" size={scale(28)} color="#94A3B8" />
            <Text style={styles.emptyText}>{errorMessage}</Text>
            <Text style={styles.emptyHint}>Toca para reintentar</Text>
          </TouchableOpacity>
        )}

        {!loading && !errorMessage && reports.length === 0 && (
          <View style={styles.emptyBox}>
            <MaterialIcons name="assignment-turned-in" size={scale(32)} color="#94A3B8" />
            <Text style={styles.emptyText}>
              {activeTab === 'pendientes'
                ? 'No hay reportes ciudadanos por asignar.'
                : activeTab === 'resueltos'
                  ? 'Aún no has resuelto reportes.'
                  : 'No tienes reportes asignados.'}
            </Text>
          </View>
        )}

        {!loading && !errorMessage && reports.map(renderReportCard)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: scale(12),
    paddingTop: scale(12),
    gap: scale(8),
  },
  tab: {
    borderRadius: scale(16),
    paddingHorizontal: scale(14),
    paddingVertical: scale(7),
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  tabActive: { backgroundColor: colors.primary.green, borderColor: colors.primary.green },
  tabText: { fontSize: scale(12), color: '#475569', fontWeight: '600' },
  tabTextActive: { color: '#FFFFFF' },
  list: { flex: 1 },
  listContent: { padding: scale(12), gap: scale(10) },
  loader: { marginTop: scale(30) },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: scale(12),
    padding: scale(10),
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: scale(10),
  },
  cardThumb: { width: scale(56), height: scale(56), borderRadius: scale(8) },
  cardThumbPlaceholder: {
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardCode: { fontSize: scale(14), fontWeight: '700', color: '#1E293B', flex: 1, marginRight: scale(8) },
  priorityBadge: {
    borderRadius: scale(10),
    paddingHorizontal: scale(8),
    paddingVertical: scale(2),
  },
  priorityBadgeText: { fontSize: scale(10), fontWeight: '700', color: '#FFFFFF' },
  cardDescription: { fontSize: scale(12), color: '#64748B', marginTop: scale(4) },
  cardBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: scale(6),
  },
  cardMeta: { fontSize: scale(11), color: '#94A3B8' },
  emptyBox: {
    alignItems: 'center',
    gap: scale(8),
    paddingVertical: scale(40),
    paddingHorizontal: scale(24),
  },
  emptyText: { fontSize: scale(13), color: '#64748B', textAlign: 'center' },
  emptyHint: { fontSize: scale(12), color: colors.primary.green, fontWeight: '600' },
});
