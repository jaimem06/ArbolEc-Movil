import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { borderRadius, colors, spacing, typography } from '@styles/theme';
import { scale } from '@styles/utils';
import type { TenantUserOption } from '../../data/citizenReportService';
import { PRIORIDAD_LABELS, PRIORITIES, type ReportPrioridad } from '../../domain/reportRules';
import { lightUi, PRIORIDAD_COLORS } from './reportUi';

interface SheetProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  busy?: boolean;
  children: React.ReactNode;
  footer: React.ReactNode;
}

/** Hoja inferior blanca (misma familia visual que las alertas de la app). Montar bajo demanda. */
const ActionSheet = ({ title, subtitle, onClose, busy, children, footer }: SheetProps) => {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => !busy && onClose()} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => !busy && onClose()} accessibilityLabel="Cerrar" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          <View style={styles.footer}>{footer}</View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const SheetButtons = ({
  confirmText,
  onConfirm,
  onCancel,
  busy,
  disabled,
  destructive,
}: {
  confirmText: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
  disabled?: boolean;
  destructive?: boolean;
}) => (
  <>
    <TouchableOpacity style={[styles.button, styles.cancelButton]} onPress={onCancel} disabled={busy} activeOpacity={0.8}>
      <Text style={styles.cancelText}>Cancelar</Text>
    </TouchableOpacity>
    <TouchableOpacity
      style={[styles.button, destructive ? styles.destructiveButton : styles.confirmButton, (disabled || busy) && styles.disabled]}
      onPress={onConfirm}
      disabled={disabled || busy}
      activeOpacity={0.85}
    >
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.confirmText}>{confirmText}</Text>}
    </TouchableOpacity>
  </>
);

// ---- Nota (resolver) y motivo (descartar) -------------------------------------------------------

interface NoteSheetProps {
  title: string;
  message: string;
  label: string;
  placeholder: string;
  maxLength: number;
  confirmText: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: (text: string) => void;
  onClose: () => void;
}

export const ReportNoteSheet = ({
  title,
  message,
  label,
  placeholder,
  maxLength,
  confirmText,
  destructive,
  busy,
  onConfirm,
  onClose,
}: NoteSheetProps) => {
  const [text, setText] = useState('');
  return (
    <ActionSheet
      title={title}
      subtitle={message}
      onClose={onClose}
      busy={busy}
      footer={
        <SheetButtons
          confirmText={confirmText}
          onConfirm={() => onConfirm(text.trim())}
          onCancel={onClose}
          busy={busy}
          destructive={destructive}
        />
      }
    >
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        placeholder={placeholder}
        placeholderTextColor={lightUi.textHint}
        value={text}
        onChangeText={setText}
        maxLength={maxLength}
        multiline
        editable={!busy}
      />
      <Text style={styles.counter}>
        {text.length}/{maxLength}
      </Text>
    </ActionSheet>
  );
};

// ---- Asignar / reasignar ----------------------------------------------------------------------------

interface AssignSheetProps {
  isReassign: boolean;
  currentAssigneeId: string | null;
  currentPriority: ReportPrioridad | null;
  users: TenantUserOption[];
  usersStatus: 'loading' | 'ready' | 'error';
  onRetryUsers: () => void;
  busy?: boolean;
  onConfirm: (userId: string, prioridad: ReportPrioridad) => void;
  onClose: () => void;
}

export const AssignReportSheet = ({
  isReassign,
  currentAssigneeId,
  currentPriority,
  users,
  usersStatus,
  onRetryUsers,
  busy,
  onConfirm,
  onClose,
}: AssignSheetProps) => {
  const [userId, setUserId] = useState<string | null>(currentAssigneeId);
  const [prioridad, setPrioridad] = useState<ReportPrioridad>(currentPriority ?? 'media');
  const [query, setQuery] = useState('');

  useEffect(() => {
    // Si el responsable actual ya no está entre los usuarios del tenant, no queda preseleccionado.
    if (usersStatus === 'ready' && userId && !users.some((user) => user.userId === userId)) setUserId(null);
  }, [userId, users, usersStatus]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter(
      (user) => user.userName.toLowerCase().includes(term) || (user.userEmail ?? '').toLowerCase().includes(term),
    );
  }, [query, users]);

  const unchanged = isReassign && userId === currentAssigneeId && prioridad === currentPriority;

  return (
    <ActionSheet
      title={isReassign ? 'Reasignar reporte' : 'Asignar reporte'}
      subtitle={
        isReassign
          ? 'El reporte volverá a "Asignado" y se notificará al responsable elegido.'
          : 'Elige quién lo atenderá y con qué prioridad. Se le enviará una notificación.'
      }
      onClose={onClose}
      busy={busy}
      footer={
        <SheetButtons
          confirmText={isReassign ? 'Reasignar' : 'Asignar'}
          onConfirm={() => userId && onConfirm(userId, prioridad)}
          onCancel={onClose}
          busy={busy}
          disabled={!userId || unchanged}
        />
      }
    >
      <Text style={styles.label}>Prioridad</Text>
      <View style={styles.priorityRow}>
        {PRIORITIES.map((value) => {
          const selected = value === prioridad;
          return (
            <TouchableOpacity
              key={value}
              style={[
                styles.priorityChip,
                { borderColor: PRIORIDAD_COLORS[value] },
                selected && { backgroundColor: PRIORIDAD_COLORS[value] },
              ]}
              onPress={() => setPrioridad(value)}
              activeOpacity={0.8}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.priorityText, { color: selected ? '#FFFFFF' : PRIORIDAD_COLORS[value] }]}>
                {PRIORIDAD_LABELS[value]}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>Responsable</Text>
      {usersStatus === 'loading' && (
        <View style={styles.stateRow}>
          <ActivityIndicator color={lightUi.textMuted} />
          <Text style={styles.stateText}>Cargando usuarios del cantón…</Text>
        </View>
      )}
      {usersStatus === 'error' && (
        <TouchableOpacity style={styles.stateRow} onPress={onRetryUsers} activeOpacity={0.7}>
          <MaterialIcons name="refresh" size={18} color={lightUi.textMuted} />
          <Text style={styles.stateText}>No se pudieron cargar los usuarios. Toca para reintentar.</Text>
        </TouchableOpacity>
      )}
      {usersStatus === 'ready' && (
        <>
          {users.length > 6 && (
            <TextInput
              style={[styles.input, styles.search]}
              placeholder="Buscar por nombre o correo"
              placeholderTextColor={lightUi.textHint}
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
            />
          )}
          {filtered.length === 0 && <Text style={styles.stateText}>No hay usuarios que coincidan.</Text>}
          {filtered.map((user) => {
            const selected = user.userId === userId;
            return (
              <TouchableOpacity
                key={user.userId}
                style={[styles.userRow, selected && styles.userRowSelected]}
                onPress={() => setUserId(user.userId)}
                activeOpacity={0.8}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <MaterialIcons
                  name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
                  size={20}
                  color={selected ? lightUi.accentLeaf : lightUi.textHint}
                />
                <View style={styles.userInfo}>
                  <Text style={styles.userName}>
                    {user.userName}
                    {user.userId === currentAssigneeId ? '  (actual)' : ''}
                  </Text>
                  {!!user.userEmail && <Text style={styles.userEmail}>{user.userEmail}</Text>}
                </View>
              </TouchableOpacity>
            );
          })}
        </>
      )}
    </ActionSheet>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    maxHeight: '88%',
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    backgroundColor: lightUi.background,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: scale(40),
    height: 4,
    borderRadius: 2,
    backgroundColor: lightUi.borderStrong,
    marginBottom: spacing.md,
  },
  title: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: lightUi.text,
  },
  subtitle: {
    marginTop: spacing.sm,
    fontSize: typography.fontSize.sm,
    color: lightUi.textSubtle,
    lineHeight: typography.fontSize.sm * 1.4,
  },
  body: {
    marginTop: spacing.md,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingTop: spacing.lg,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.full,
    minHeight: scale(46),
  },
  cancelButton: {
    backgroundColor: lightUi.surfaceMuted,
  },
  confirmButton: {
    backgroundColor: lightUi.accent,
  },
  destructiveButton: {
    backgroundColor: colors.status.errorDark,
  },
  cancelText: {
    color: lightUi.textMuted,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },
  confirmText: {
    color: '#FFFFFF',
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },
  disabled: {
    opacity: 0.45,
  },
  label: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: lightUi.textMuted,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: lightUi.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: lightUi.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: lightUi.text,
    fontSize: typography.fontSize.base,
  },
  textArea: {
    minHeight: scale(110),
    textAlignVertical: 'top',
  },
  search: {
    marginBottom: spacing.sm,
  },
  counter: {
    alignSelf: 'flex-end',
    marginTop: spacing.xs,
    fontSize: scale(11),
    color: lightUi.textHint,
  },
  priorityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  priorityChip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
    borderRadius: borderRadius.full,
    borderWidth: 1.5,
  },
  priorityText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  stateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  stateText: {
    flexShrink: 1,
    fontSize: typography.fontSize.sm,
    color: lightUi.textMuted,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightUi.border,
    marginBottom: spacing.sm,
  },
  userRowSelected: {
    borderColor: lightUi.accentLeaf,
    backgroundColor: lightUi.okSurface,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semibold,
    color: lightUi.text,
  },
  userEmail: {
    fontSize: typography.fontSize.sm,
    color: lightUi.textSubtle,
    marginTop: 2,
  },
});
