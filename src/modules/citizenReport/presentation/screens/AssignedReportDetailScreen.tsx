import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { showAlert, showConfirm } from '@components/Alerts';
import PhotoViewerModal from '@components/photoEditing/PhotoViewerModal';
import ScreenHeader from '@components/ScreenHeader';
import { useCitizenReportBadgeStore } from '@store/index';
import { colors } from '@styles/theme';
import { ApiError } from '@utils/apiUtils';
import { fetchTreeDetailById } from '@utils/mapService';
import { hasInternetConnection } from '@utils/networkService';
import {
  assignReport,
  discardReport,
  fetchReportDetail,
  fetchTenantUsers,
  updateReportStatus,
  type CitizenReportDetail,
  type TenantUserOption,
} from '../../data/citizenReportService';
import {
  getReportActions,
  mapReportError,
  REPORT_LIMITS,
  type MappedReportError,
  type ReportPrioridad,
} from '../../domain/reportRules';
import { EstadoBadge, PrioridadBadge } from '../components/ReportCard';
import { AssignReportSheet, ReportNoteSheet } from '../components/ReportActionSheets';
import { formatReportDate } from '../components/reportUi';
import { useReportSession, useSessionExpiredExit } from '../hooks/useReportSession';
import { styles } from './AssignedReportDetailScreen.styles';

interface AssignedReportDetailScreenProps {
  navigation: any;
  route: { params: { reportId: number } };
  onToggleDrawer: () => void;
}

type Sheet = 'resolve' | 'discard' | 'assign' | null;

const isEmail = (value: string) => value.includes('@');
const phoneDigits = (value: string) => value.replace(/[^\d+]/g, '');

export default function AssignedReportDetailScreen({ navigation, route, onToggleDrawer }: AssignedReportDetailScreenProps) {
  const reportId = Number(route.params?.reportId);
  const insets = useSafeAreaInsets();
  const session = useReportSession();
  const exitExpiredSession = useSessionExpiredExit();
  const refreshBadge = useCitizenReportBadgeStore((state) => state.refresh);

  const [report, setReport] = useState<CitizenReportDetail | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<MappedReportError | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [openingTree, setOpeningTree] = useState(false);
  const [users, setUsers] = useState<TenantUserOption[]>([]);
  const [usersStatus, setUsersStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const busyRef = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      if (!Number.isFinite(reportId)) {
        setStatus('error');
        setError({ message: 'El reporte no es válido.', kind: 'terminal', code: 'notFound', alreadyReceived: false });
        return;
      }
      if (mode === 'refresh') setRefreshing(true);
      try {
        if (!(await hasInternetConnection())) {
          throw new ApiError(0, null, 'Sin conexión');
        }
        const detail = await fetchReportDetail(reportId);
        setReport(detail);
        setStatus('ready');
        setError(null);
      } catch (err) {
        const mapped = mapReportError(err);
        setError(mapped);
        // Con el reporte ya en pantalla, un refresco fallido no lo oculta.
        setStatus((current) => (current === 'ready' && mode === 'refresh' ? current : 'error'));
        if (mode === 'refresh') showAlert({ variant: 'warning', title: 'No se pudo actualizar', message: mapped.message });
      } finally {
        setRefreshing(false);
      }
    },
    [reportId],
  );

  useEffect(() => {
    load('initial');
  }, [load]);

  const actions = useMemo(
    () =>
      report
        ? getReportActions({
            estado: report.estado,
            isAdmin: session.isAdmin,
            isAssignee: !!session.userId && report.asignado?.id === session.userId,
          })
        : null,
    [report, session.isAdmin, session.userId],
  );

  const loadUsers = useCallback(async () => {
    const tenantId = report?.tenantId ?? session.tenantId;
    if (!tenantId) {
      setUsersStatus('error');
      return;
    }
    setUsersStatus('loading');
    try {
      setUsers(await fetchTenantUsers(tenantId));
      setUsersStatus('ready');
    } catch {
      setUsersStatus('error');
    }
  }, [report?.tenantId, session.tenantId]);

  /** Ejecuta una acción del backend, recarga el detalle y avisa. */
  const runAction = useCallback(
    async (action: () => Promise<void>, successTitle: string, successMessage: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        if (!(await hasInternetConnection())) {
          showAlert({ variant: 'warning', title: 'Sin conexión', message: 'Necesitas internet para actualizar el reporte.' });
          return;
        }
        await action();
        setSheet(null);
        await load('initial');
        refreshBadge({ force: true });
        showAlert({ variant: 'success', title: successTitle, message: successMessage });
      } catch (err) {
        const mapped = mapReportError(err);
        if (mapped.kind === 'session') {
          setSheet(null);
          showAlert({ variant: 'error', title: 'Sesión expirada', message: mapped.message, onClose: exitExpiredSession });
          return;
        }
        if (mapped.kind === 'refresh') {
          setSheet(null);
          load('initial');
        }
        showAlert({ variant: 'error', title: 'No se pudo actualizar', message: mapped.message });
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [exitExpiredSession, load, refreshBadge],
  );

  const handleStart = async () => {
    const confirmed = await showConfirm({
      title: 'Iniciar atención',
      message: 'El reporte pasará a "En atención".',
      confirmText: 'Iniciar',
      cancelText: 'Cancelar',
      variant: 'warning',
    });
    if (!confirmed) return;
    runAction(() => updateReportStatus(reportId, 'en_atencion'), 'Atención iniciada', 'El reporte está en atención.');
  };

  const handleResolve = (nota: string) =>
    runAction(
      () => updateReportStatus(reportId, 'resuelto', nota),
      'Reporte resuelto',
      'Se registró la atención del reporte. ¡Gracias!',
    );

  // La hoja de descarte ya es el paso de confirmación (botón destructivo explícito).
  const handleDiscard = (motivo: string) =>
    runAction(() => discardReport(reportId, motivo), 'Reporte descartado', 'El reporte quedó cerrado.');

  const handleAssign = (userId: string, prioridad: ReportPrioridad) => {
    const name = users.find((user) => user.userId === userId)?.userName ?? 'el responsable';
    runAction(
      () => assignReport(reportId, userId, prioridad),
      actions?.isReassign ? 'Reporte reasignado' : 'Reporte asignado',
      `Se notificó a ${name}.`,
    );
  };

  const openAssignSheet = () => {
    setSheet('assign');
    if (usersStatus !== 'ready') loadUsers();
  };

  const handleOpenTree = async () => {
    if (!report || openingTree) return;
    setOpeningTree(true);
    try {
      const treeData = await fetchTreeDetailById(report.arbol.id);
      if (treeData) {
        navigation.navigate('QRInfo', { treeData, hideReport: true });
      } else {
        showAlert({ variant: 'error', title: 'Árbol', message: 'No se pudo cargar la información del árbol.' });
      }
    } catch {
      showAlert({ variant: 'error', title: 'Árbol', message: 'No se pudo cargar la información del árbol.' });
    } finally {
      setOpeningTree(false);
    }
  };

  const contactCitizen = (value: string) => {
    const url = isEmail(value) ? `mailto:${value}` : `tel:${phoneDigits(value)}`;
    Linking.openURL(url).catch(() =>
      showAlert({ variant: 'error', title: 'Contacto', message: 'No se pudo abrir la aplicación de contacto.' }),
    );
  };

  const header = (
    <ScreenHeader
      title={Number.isFinite(reportId) ? `Reporte N.º ${reportId}` : 'Reporte'}
      onToggleDrawer={onToggleDrawer}
      icon="report-problem"
      onBack={() => navigation.goBack()}
    />
  );

  if (status !== 'ready' || !report) {
    const isSession = error?.kind === 'session';
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.centered}>
          {status === 'loading' ? (
            <>
              <ActivityIndicator size="large" color={colors.primary.green} />
              <Text style={styles.stateText}>Cargando reporte…</Text>
            </>
          ) : (
            <>
              <MaterialIcons
                name={error?.kind === 'offline' ? 'wifi-off' : 'error-outline'}
                size={48}
                color={error?.kind === 'offline' ? colors.text.tertiary : colors.status.error}
              />
              <Text style={styles.stateText}>{error?.message ?? 'No se pudo cargar el reporte.'}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => (isSession ? exitExpiredSession() : error?.code === 'notAssignee' || error?.code === 'notFound' ? navigation.goBack() : load('initial'))}
                activeOpacity={0.8}
              >
                <Text style={styles.retryButtonText}>
                  {isSession ? 'Iniciar sesión' : error?.code === 'notAssignee' || error?.code === 'notFound' ? 'Volver' : 'Reintentar'}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  }

  const fullPhotos = report.fotos.map((foto) => foto.url);
  const hasActions = !!actions && (actions.canStart || actions.canResolve || actions.canAssign || actions.canDiscard);
  const problemsByCategory = report.problemas.reduce<Record<string, string[]>>((groups, problema) => {
    const key = problema.categoria || 'Otros';
    (groups[key] ??= []).push(problema.descripcion || `Problema ${problema.id}`);
    return groups;
  }, {});

  return (
    <View style={styles.container}>
      {header}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: (hasActions ? 140 : 32) + insets.bottom }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load('refresh')} tintColor={colors.primary.green} />
        }
      >
        {/* Fotos */}
        {report.fotos.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoStrip}>
            {report.fotos.map((foto, index) => (
              <TouchableOpacity key={foto.id} activeOpacity={0.85} onPress={() => setViewerIndex(index)}>
                <Image source={{ uri: foto.variants.md || foto.url }} style={styles.photo} />
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.noPhotos}>
            <MaterialIcons name="hide-image" size={28} color={colors.text.tertiary} />
            <Text style={styles.mutedText}>Sin fotos</Text>
          </View>
        )}

        {/* Resumen */}
        <View style={styles.card}>
          <View style={styles.treeRow}>
            <MaterialCommunityIcons name="tree" size={22} color={colors.primary.green} />
            <View style={styles.flex}>
              <Text style={styles.cardLabel}>Árbol</Text>
              <Text style={styles.treeCode}>{report.arbol.codigo || 'Sin código'}</Text>
            </View>
            <TouchableOpacity style={styles.linkButton} onPress={handleOpenTree} disabled={openingTree} activeOpacity={0.8}>
              {openingTree ? (
                <ActivityIndicator size="small" color={colors.primary.green} />
              ) : (
                <MaterialIcons name="visibility" size={16} color={colors.primary.green} />
              )}
              <Text style={styles.linkButtonText}>Ver árbol</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.badgeRow}>
            <EstadoBadge estado={report.estado} />
            {report.prioridad && <PrioridadBadge prioridad={report.prioridad} />}
          </View>
          <Text style={styles.mutedText}>Recibido el {formatReportDate(report.createdAt, true)}</Text>
        </View>

        {/* Problemas y descripción */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Problemas reportados</Text>
          {report.problemas.length === 0 && <Text style={styles.mutedText}>El ciudadano no marcó problemas de la lista.</Text>}
          {Object.entries(problemsByCategory).map(([categoria, nombres]) => (
            <View key={categoria} style={styles.problemGroup}>
              <Text style={styles.cardLabel}>{categoria}</Text>
              <View style={styles.chipWrap}>
                {nombres.map((nombre) => (
                  <View key={nombre} style={styles.chip}>
                    <Text style={styles.chipText}>{nombre}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
          {!!report.descripcion && (
            <>
              <Text style={[styles.cardLabel, styles.spacedLabel]}>Descripción del ciudadano</Text>
              <Text style={styles.bodyText}>{report.descripcion}</Text>
            </>
          )}
        </View>

        {/* Ciudadano */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ciudadano</Text>
          {!report.nombreReportante && !report.contactoReportante ? (
            <Text style={styles.mutedText}>Reporte anónimo.</Text>
          ) : (
            <>
              {!!report.nombreReportante && <Text style={styles.bodyText}>{report.nombreReportante}</Text>}
              {!!report.contactoReportante && (
                <TouchableOpacity
                  style={styles.contactRow}
                  onPress={() => contactCitizen(report.contactoReportante!)}
                  activeOpacity={0.8}
                >
                  <MaterialIcons
                    name={isEmail(report.contactoReportante) ? 'email' : 'phone'}
                    size={18}
                    color={colors.primary.green}
                  />
                  <Text style={styles.contactText}>{report.contactoReportante}</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>

        {/* Seguimiento */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Seguimiento</Text>
          <TimelineItem icon="campaign" title="Reporte recibido" date={report.createdAt} />
          {report.asignado && (
            <TimelineItem
              icon="assignment-ind"
              title={`Asignado a ${report.asignado.nombre}`}
              detail={report.asignador ? `Por ${report.asignador.nombre}` : undefined}
              date={report.fechaAsignacion}
            />
          )}
          {report.estado === 'resuelto' && (
            <TimelineItem
              icon="task-alt"
              title="Resuelto"
              detail={report.notaResolucion || undefined}
              date={report.fechaResolucion ?? report.updatedAt}
            />
          )}
          {report.estado === 'descartado' && (
            <TimelineItem
              icon="block"
              title="Descartado"
              detail={report.motivoDescarte || undefined}
              date={report.fechaResolucion ?? report.updatedAt}
            />
          )}
        </View>
      </ScrollView>

      {hasActions && actions && (
        <View style={[styles.actionsBar, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.actionsRow}>
            {actions.canStart && (
              <ActionButton icon="play-arrow" label="Iniciar atención" onPress={handleStart} disabled={busy} />
            )}
            {actions.canResolve && (
              <ActionButton icon="task-alt" label="Marcar resuelto" onPress={() => setSheet('resolve')} disabled={busy} primary />
            )}
          </View>
          {(actions.canAssign || actions.canDiscard) && (
            <View style={styles.actionsRow}>
              {actions.canAssign && (
                <ActionButton
                  icon="assignment-ind"
                  label={actions.isReassign ? 'Reasignar' : 'Asignar'}
                  onPress={openAssignSheet}
                  disabled={busy}
                  primary={!actions.canResolve}
                />
              )}
              {actions.canDiscard && (
                <ActionButton icon="block" label="Descartar" onPress={() => setSheet('discard')} disabled={busy} destructive />
              )}
            </View>
          )}
        </View>
      )}

      {sheet === 'resolve' && (
        <ReportNoteSheet
          title="Marcar como resuelto"
          message="Describe brevemente qué se hizo. El ciudadano no verá esta nota."
          label="Nota de resolución (opcional)"
          placeholder="Ej. Se podó la rama que estaba en riesgo de caer."
          maxLength={REPORT_LIMITS.notaResolucion}
          confirmText="Resolver"
          busy={busy}
          onConfirm={handleResolve}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'discard' && (
        <ReportNoteSheet
          title="Descartar reporte"
          message="Para reportes duplicados, falsos o ajenos al arbolado. El reporte se cerrará sin atención y no se puede deshacer."
          label="Motivo (opcional)"
          placeholder="Ej. Reporte duplicado del N.º 120."
          maxLength={REPORT_LIMITS.motivoDescarte}
          confirmText="Descartar"
          destructive
          busy={busy}
          onConfirm={handleDiscard}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'assign' && actions && (
        <AssignReportSheet
          isReassign={actions.isReassign}
          currentAssigneeId={report.asignado?.id ?? null}
          currentPriority={report.prioridad}
          users={users}
          usersStatus={usersStatus}
          onRetryUsers={loadUsers}
          busy={busy}
          onConfirm={handleAssign}
          onClose={() => setSheet(null)}
        />
      )}

      {viewerIndex !== null && (
        <PhotoViewerModal
          visible
          uris={fullPhotos}
          index={viewerIndex}
          onClose={() => setViewerIndex(null)}
          onIndexChange={setViewerIndex}
        />
      )}
    </View>
  );
}

const TimelineItem = ({
  icon,
  title,
  detail,
  date,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  title: string;
  detail?: string;
  date?: string | null;
}) => (
  <View style={styles.timelineItem}>
    <View style={styles.timelineIcon}>
      <MaterialIcons name={icon} size={16} color={colors.primary.green} />
    </View>
    <View style={styles.flex}>
      <Text style={styles.timelineTitle}>{title}</Text>
      {!!detail && <Text style={styles.bodyText}>{detail}</Text>}
      {!!date && <Text style={styles.mutedText}>{formatReportDate(date, true)}</Text>}
    </View>
  </View>
);

const ActionButton = ({
  icon,
  label,
  onPress,
  disabled,
  primary,
  destructive,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  destructive?: boolean;
}) => (
  <TouchableOpacity
    style={[
      styles.actionButton,
      primary && styles.actionButtonPrimary,
      destructive && styles.actionButtonDestructive,
      disabled && styles.disabled,
    ]}
    onPress={onPress}
    disabled={disabled}
    activeOpacity={0.85}
    accessibilityRole="button"
  >
    <MaterialIcons
      name={icon}
      size={18}
      color={primary ? colors.primary.dark : destructive ? colors.status.error : colors.text.white}
    />
    <Text
      style={[
        styles.actionButtonText,
        primary && styles.actionButtonTextPrimary,
        destructive && styles.actionButtonTextDestructive,
      ]}
    >
      {label}
    </Text>
  </TouchableOpacity>
);
