import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@styles/theme';
import { scale } from '@styles/utils';
import { StorageService } from '@utils/storage';
import {
  decodeJWT,
  getTenantIdFromToken,
  isAdmin as isAdminToken,
} from '@modules/auth/data/authService';
import { showAlert } from '@components/Alerts';
import { isApiError } from '@utils/apiUtils';
import {
  CitizenReportDetail,
  ReportPrioridad,
  TenantUserOption,
  assignReport,
  fetchReportDetail,
  fetchTenantUsers,
  updateReportStatus,
} from '../../data/citizenReportService';
import {
  ESTADO_LABELS,
  PRIORITY_COLORS,
  PRIORITY_LABELS,
  formatReportDate,
} from '../components/reportUi';

interface AssignedReportDetailScreenProps {
  navigation: any;
  route: { params: { reportId: number } };
}

const PRIORITY_OPTIONS: ReportPrioridad[] = ['baja', 'media', 'alta', 'urgente'];

const getActionErrorMessage = (err: unknown): string => {
  if (isApiError(err)) {
    if (err.body?.message) return err.body.message;
    if (err.status === 403) return 'No tienes permisos para esta acción.';
  }
  return 'No se pudo completar la acción. Inténtalo de nuevo.';
};

export default function AssignedReportDetailScreen({ navigation, route }: AssignedReportDetailScreenProps) {
  const { reportId } = route.params;
  const insets = useSafeAreaInsets();

  const [report, setReport] = useState<CitizenReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [myUserId, setMyUserId] = useState<string | null>(null);

  // Asignación (admin)
  const [tenantUsers, setTenantUsers] = useState<TenantUserOption[]>([]);
  const [selectedUser, setSelectedUser] = useState<TenantUserOption | null>(null);
  const [selectedPriority, setSelectedPriority] = useState<ReportPrioridad>('media');
  const [userPickerVisible, setUserPickerVisible] = useState(false);

  // Resolución
  const [resolveModalVisible, setResolveModalVisible] = useState(false);
  const [notaResolucion, setNotaResolucion] = useState('');

  useEffect(() => {
    StorageService.getToken()
      .then(token => {
        if (!token) return;
        setIsAdminUser(isAdminToken(token));
        setMyUserId(decodeJWT(token)?.user?.id ?? null);
      })
      .catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      setReport(await fetchReportDetail(reportId));
    } catch (err) {
      showAlert({ variant: 'error', title: 'Error', message: getActionErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useFocusEffect(
    useCallback(() => {
      loadReport();
    }, [loadReport]),
  );

  // Usuarios asignables del tenant del reporte (solo admins con reporte pendiente).
  useEffect(() => {
    if (!isAdminUser || !report || report.estado !== 'pendiente') return;
    const loadUsers = async () => {
      try {
        const tenantId = report.tenantId ?? (await getTenantIdFromToken());
        if (!tenantId) return;
        setTenantUsers(await fetchTenantUsers(tenantId));
      } catch {
        // El picker mostrará vacío; el admin puede reintentar recargando.
      }
    };
    loadUsers();
  }, [isAdminUser, report]);

  const isAssignee = useMemo(
    () => !!report?.asignado?.id && report.asignado.id === myUserId,
    [report, myUserId],
  );

  const runAction = async (action: () => Promise<void>, successMessage: string) => {
    setActionLoading(true);
    try {
      await action();
      showAlert({ variant: 'success', title: 'Listo', message: successMessage });
      await loadReport();
    } catch (err) {
      showAlert({ variant: 'error', title: 'Error', message: getActionErrorMessage(err) });
    } finally {
      setActionLoading(false);
    }
  };

  const handleAssign = () => {
    if (!selectedUser) {
      showAlert({ variant: 'warning', title: 'Falta el usuario', message: 'Selecciona a quién asignar el reporte.' });
      return;
    }
    runAction(
      () => assignReport(reportId, selectedUser.userId, selectedPriority),
      `Reporte asignado a ${selectedUser.userName} con prioridad ${PRIORITY_LABELS[selectedPriority].toLowerCase()}.`,
    );
  };

  const handleStartAttention = () =>
    runAction(() => updateReportStatus(reportId, 'en_atencion'), 'El reporte pasó a "En atención".');

  const handleResolve = () => {
    setResolveModalVisible(false);
    runAction(
      () => updateReportStatus(reportId, 'resuelto', notaResolucion.trim() || undefined),
      'El reporte fue marcado como resuelto.',
    );
  };

  const handleViewOnMap = () => {
    if (!report) return;
    navigation.navigate('MainTabs', {
      screen: 'Map',
      params: { targetId: report.arbol.id },
    });
  };

  const renderHeader = () => (
    <View style={[styles.headerBar, { paddingTop: insets.top + 8, minHeight: insets.top + 56 }]}>
      <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} activeOpacity={0.7}>
        <MaterialIcons name="arrow-back" size={scale(22)} color="#1E293B" />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Detalle del Reporte</Text>
    </View>
  );

  if (loading || !report) {
    return (
      <View style={styles.container}>
        {renderHeader()}
        <ActivityIndicator color={colors.primary.green} style={styles.loader} />
      </View>
    );
  }

  const canStartAttention = report.estado === 'asignado' && (isAssignee || isAdminUser);
  const canResolve =
    (report.estado === 'asignado' || report.estado === 'en_atencion') && (isAssignee || isAdminUser);
  const canAssign = report.estado === 'pendiente' && isAdminUser;

  return (
    <View style={styles.container}>
      {renderHeader()}

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Estado y prioridad */}
        <View style={styles.badgeRow}>
          <View style={styles.estadoBadge}>
            <Text style={styles.estadoBadgeText}>{ESTADO_LABELS[report.estado]}</Text>
          </View>
          {report.prioridad && (
            <View style={[styles.estadoBadge, { backgroundColor: PRIORITY_COLORS[report.prioridad] }]}>
              <Text style={styles.estadoBadgeText}>Prioridad {PRIORITY_LABELS[report.prioridad]}</Text>
            </View>
          )}
        </View>

        {/* Árbol */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <MaterialCommunityIcons name="tree" size={scale(22)} color={colors.primary.green} />
            <Text style={styles.cardTitle}>{report.arbol.codigo || report.arbol.id}</Text>
            <TouchableOpacity style={styles.mapLink} onPress={handleViewOnMap} activeOpacity={0.7}>
              <MaterialIcons name="map" size={scale(16)} color={colors.primary.green} />
              <Text style={styles.mapLinkText}>Ver en mapa</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Fotos del problema */}
        {report.fotos.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Fotos del problema</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photosRow}>
              {report.fotos.map(foto => (
                <Image key={foto.id} source={{ uri: foto.variants?.md || foto.url }} style={styles.photo} />
              ))}
            </ScrollView>
          </>
        )}

        {/* Problemas reportados */}
        {report.problemas.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Problemas señalados</Text>
            <View style={styles.chipContainer}>
              {report.problemas.map(problema => (
                <View key={problema.id} style={styles.problemChip}>
                  <Text style={styles.problemChipText}>{problema.descripcion}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Descripción */}
        {!!report.descripcion && (
          <>
            <Text style={styles.sectionTitle}>Descripción del ciudadano</Text>
            <View style={styles.card}>
              <Text style={styles.bodyText}>{report.descripcion}</Text>
            </View>
          </>
        )}

        {/* Reportante */}
        <Text style={styles.sectionTitle}>Datos del reporte</Text>
        <View style={styles.card}>
          <Text style={styles.metaLine}>
            Reportado por: {report.nombreReportante || 'Anónimo'}
            {report.contactoReportante ? ` · ${report.contactoReportante}` : ''}
          </Text>
          <Text style={styles.metaLine}>Fecha: {formatReportDate(report.createdAt)}</Text>
          {report.asignado && <Text style={styles.metaLine}>Asignado a: {report.asignado.nombre}</Text>}
          {report.fechaResolucion && (
            <Text style={styles.metaLine}>Resuelto: {formatReportDate(report.fechaResolucion)}</Text>
          )}
          {!!report.notaResolucion && (
            <Text style={styles.metaLine}>Nota de resolución: {report.notaResolucion}</Text>
          )}
        </View>

        {/* Panel de asignación (admin, reporte pendiente) */}
        {canAssign && (
          <>
            <Text style={styles.sectionTitle}>Asignar reporte</Text>
            <TouchableOpacity
              style={styles.userSelector}
              onPress={() => setUserPickerVisible(true)}
              activeOpacity={0.7}
            >
              <MaterialIcons name="person-search" size={scale(18)} color="#475569" />
              <Text style={styles.userSelectorText}>
                {selectedUser ? `${selectedUser.userName} (${selectedUser.userEmail})` : 'Seleccionar usuario...'}
              </Text>
            </TouchableOpacity>
            <View style={styles.chipContainer}>
              {PRIORITY_OPTIONS.map(priority => {
                const selected = selectedPriority === priority;
                return (
                  <TouchableOpacity
                    key={priority}
                    style={[
                      styles.priorityChip,
                      selected && { backgroundColor: PRIORITY_COLORS[priority], borderColor: PRIORITY_COLORS[priority] },
                    ]}
                    onPress={() => setSelectedPriority(priority)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.priorityChipText, selected && styles.priorityChipTextSelected]}>
                      {PRIORITY_LABELS[priority]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity
              style={[styles.primaryButton, actionLoading && styles.buttonDisabled]}
              onPress={handleAssign}
              disabled={actionLoading}
              activeOpacity={0.8}
            >
              {actionLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <MaterialIcons name="assignment-ind" size={scale(18)} color="#FFFFFF" />
                  <Text style={styles.primaryButtonText}>Asignar</Text>
                </>
              )}
            </TouchableOpacity>
          </>
        )}

        {/* Acciones del asignado */}
        {(canStartAttention || canResolve) && (
          <View style={styles.actionsRow}>
            {canStartAttention && (
              <TouchableOpacity
                style={[styles.secondaryButton, actionLoading && styles.buttonDisabled]}
                onPress={handleStartAttention}
                disabled={actionLoading}
                activeOpacity={0.8}
              >
                <MaterialIcons name="play-circle-outline" size={scale(18)} color={colors.primary.green} />
                <Text style={styles.secondaryButtonText}>Iniciar atención</Text>
              </TouchableOpacity>
            )}
            {canResolve && (
              <TouchableOpacity
                style={[styles.primaryButton, styles.actionFlex, actionLoading && styles.buttonDisabled]}
                onPress={() => setResolveModalVisible(true)}
                disabled={actionLoading}
                activeOpacity={0.8}
              >
                <MaterialIcons name="check-circle-outline" size={scale(18)} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>Marcar resuelto</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* Selector de usuario */}
      <Modal visible={userPickerVisible} transparent animationType="fade" onRequestClose={() => setUserPickerVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Asignar a</Text>
            <ScrollView style={styles.userList}>
              {tenantUsers.length === 0 && (
                <Text style={styles.metaLine}>No hay usuarios asignados a este tenant.</Text>
              )}
              {tenantUsers.map(user => (
                <TouchableOpacity
                  key={user.userId}
                  style={styles.userOption}
                  onPress={() => {
                    setSelectedUser(user);
                    setUserPickerVisible(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.userOptionName}>{user.userName}</Text>
                  <Text style={styles.userOptionEmail}>{user.userEmail}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.modalCancel} onPress={() => setUserPickerVisible(false)}>
              <Text style={styles.modalCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Nota de resolución */}
      <Modal visible={resolveModalVisible} transparent animationType="fade" onRequestClose={() => setResolveModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Marcar como resuelto</Text>
            <TextInput
              style={styles.notaInput}
              placeholder="Nota de resolución (opcional). Ej: Se realizó la poda."
              placeholderTextColor="#94A3B8"
              multiline
              maxLength={2000}
              value={notaResolucion}
              onChangeText={setNotaResolucion}
            />
            <View style={styles.modalActionsRow}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setResolveModalVisible(false)}>
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.primaryButton, styles.actionFlex]} onPress={handleResolve} activeOpacity={0.8}>
                <Text style={styles.primaryButtonText}>Confirmar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: scale(16),
    paddingBottom: scale(10),
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: { marginRight: scale(12), padding: scale(4) },
  headerTitle: { fontSize: scale(18), fontWeight: '700', color: '#1E293B' },
  loader: { marginTop: scale(40) },
  content: { padding: scale(14), paddingBottom: scale(40) },
  badgeRow: { flexDirection: 'row', gap: scale(8), marginBottom: scale(12) },
  estadoBadge: {
    backgroundColor: '#334155',
    borderRadius: scale(12),
    paddingHorizontal: scale(10),
    paddingVertical: scale(4),
  },
  estadoBadgeText: { color: '#FFFFFF', fontSize: scale(11), fontWeight: '700' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: scale(12),
    padding: scale(12),
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: scale(8) },
  cardTitle: { fontSize: scale(15), fontWeight: '700', color: '#1E293B', flex: 1 },
  mapLink: { flexDirection: 'row', alignItems: 'center', gap: scale(4) },
  mapLinkText: { fontSize: scale(12), color: colors.primary.green, fontWeight: '600' },
  sectionTitle: {
    fontSize: scale(14),
    fontWeight: '700',
    color: '#1E293B',
    marginTop: scale(16),
    marginBottom: scale(8),
  },
  photosRow: { gap: scale(8) },
  photo: { width: scale(140), height: scale(140), borderRadius: scale(10) },
  chipContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: scale(8) },
  problemChip: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: scale(14),
    paddingHorizontal: scale(10),
    paddingVertical: scale(5),
  },
  problemChipText: { fontSize: scale(12), color: '#991B1B' },
  bodyText: { fontSize: scale(13), color: '#334155', lineHeight: scale(19) },
  metaLine: { fontSize: scale(12), color: '#64748B', marginBottom: scale(4) },
  userSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
    backgroundColor: '#FFFFFF',
    borderRadius: scale(10),
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: scale(12),
    marginBottom: scale(10),
  },
  userSelectorText: { fontSize: scale(13), color: '#475569', flex: 1 },
  priorityChip: {
    borderRadius: scale(14),
    paddingHorizontal: scale(12),
    paddingVertical: scale(6),
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  priorityChipText: { fontSize: scale(12), color: '#475569', fontWeight: '600' },
  priorityChipTextSelected: { color: '#FFFFFF' },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(6),
    backgroundColor: colors.primary.green,
    borderRadius: scale(10),
    paddingVertical: scale(12),
    paddingHorizontal: scale(16),
    marginTop: scale(12),
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: scale(13), fontWeight: '700' },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(6),
    backgroundColor: '#FFFFFF',
    borderRadius: scale(10),
    borderWidth: 1,
    borderColor: colors.primary.green,
    paddingVertical: scale(12),
    paddingHorizontal: scale(16),
    marginTop: scale(12),
    flex: 1,
  },
  secondaryButtonText: { color: colors.primary.green, fontSize: scale(13), fontWeight: '700' },
  actionsRow: { flexDirection: 'row', gap: scale(10), marginTop: scale(8) },
  actionFlex: { flex: 1 },
  buttonDisabled: { opacity: 0.6 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: scale(20),
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: scale(14),
    padding: scale(16),
    maxHeight: '75%',
  },
  modalTitle: { fontSize: scale(16), fontWeight: '700', color: '#1E293B', marginBottom: scale(12) },
  userList: { marginBottom: scale(8) },
  userOption: {
    paddingVertical: scale(10),
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  userOptionName: { fontSize: scale(14), fontWeight: '600', color: '#1E293B' },
  userOptionEmail: { fontSize: scale(12), color: '#64748B' },
  notaInput: {
    borderRadius: scale(10),
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: scale(12),
    minHeight: scale(80),
    textAlignVertical: 'top',
    fontSize: scale(13),
    color: '#1E293B',
  },
  modalActionsRow: { flexDirection: 'row', gap: scale(10), alignItems: 'center' },
  modalCancel: { paddingVertical: scale(12), paddingHorizontal: scale(14), marginTop: scale(12) },
  modalCancelText: { color: '#64748B', fontSize: scale(13), fontWeight: '600' },
});
