import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useShallow } from 'zustand/react/shallow';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useCollabStore } from '@store/slices/collabSlice';
import CollabManager from '@modules/collab/CollabManager';
import {
  assignRoles,
  buildSessionQr,
  LEADER_MEMBER_ID,
  RoleDraft,
  validateRoleDraft,
} from '@modules/collab/collabSession';
import { showAlert } from '@components/Alerts';
import { COLLAB_UI, MemberAvatar, StatusDot, collabStyles, roleMeta } from './collabUi';

interface LeaderLobbyViewProps {
  ip: string | null;
  onFinish: () => void;
}

type WorkRole = 'dasometrico' | 'fitosanitario';
const WORK_ROLES: WorkRole[] = ['dasometrico', 'fitosanitario'];

const MODES = [
  {
    pipeline: false,
    icon: 'tree' as const,
    title: 'Un árbol a la vez',
    text: 'Todos llenan su sección del mismo árbol y el líder lo registra.',
  },
  {
    pipeline: true,
    icon: 'format-list-checks' as const,
    title: 'En cadena (cola)',
    text: 'El líder encola árboles; cada rol los completa a su ritmo y se guardan en lote.',
  },
];

/** Sala del líder antes de asignar roles: QR, equipo, roles y modo de trabajo. */
export default function LeaderLobbyView({ ip, onFinish }: LeaderLobbyViewProps) {
  const { peers, myName, pipelineMode } = useCollabStore(useShallow((s) => ({
    peers: s.peers, myName: s.myName, pipelineMode: s.pipelineMode,
  })));
  const [draft, setDraft] = useState<RoleDraft>({ dasometrico: null, fitosanitario: null });
  const [pipeline, setPipeline] = useState(pipelineMode);
  const [submitted, setSubmitted] = useState(false);

  const members = useMemo(
    () => [{ id: LEADER_MEMBER_ID, name: myName || 'Líder', isConnected: true }, ...peers],
    [myName, peers],
  );

  // Quita del borrador a quien salió y propone a los que llegan para los roles vacíos.
  useEffect(() => {
    setDraft((current) => {
      const ids = new Set(members.map((m) => m.id));
      const next: RoleDraft = {
        dasometrico: current.dasometrico && ids.has(current.dasometrico) ? current.dasometrico : null,
        fitosanitario: current.fitosanitario && ids.has(current.fitosanitario) ? current.fitosanitario : null,
      };
      const unassigned = peers.filter((p) => p.id !== next.dasometrico && p.id !== next.fitosanitario);
      WORK_ROLES.forEach((role) => {
        if (!next[role] && unassigned.length > 0) next[role] = unassigned.shift()!.id;
      });
      return next.dasometrico === current.dasometrico && next.fitosanitario === current.fitosanitario ? current : next;
    });
  }, [members, peers]);

  const validation = validateRoleDraft(draft, peers);

  const confirm = () => {
    setSubmitted(true);
    const error = assignRoles(draft, pipeline);
    if (error) {
      showAlert({ variant: 'warning', title: 'Revisa las tareas', message: error });
      return;
    }
    showAlert({ variant: 'success', title: 'Tareas asignadas', message: 'Cada integrante ya tiene su sección lista.' });
  };

  return (
    <View style={styles.container}>
      <View style={[collabStyles.card, styles.qrCard]}>
        {ip ? (
          <>
            <View style={styles.qrBox}>
              <QRCode value={buildSessionQr(ip)} size={168} backgroundColor="#FFFFFF" color="#0F2232" />
            </View>
            <Text style={collabStyles.title}>Pide a tu equipo que lo escanee</Text>
            <Text style={collabStyles.caption}>{ip} · puerto {CollabManager.getActivePort()}</Text>
          </>
        ) : (
          <View style={styles.qrLoading}>
            <ActivityIndicator color={COLLAB_UI.accent} />
            <Text style={collabStyles.caption}>Preparando el código del grupo…</Text>
          </View>
        )}
      </View>

      <View style={collabStyles.section}>
        <View style={collabStyles.sectionHeader}>
          <Text style={collabStyles.sectionTitle}>Equipo · {members.length}</Text>
          {peers.length === 0 ? <Text style={collabStyles.caption}>Esperando colaboradores…</Text> : null}
        </View>
        <View style={[collabStyles.card, styles.team]}>
          {members.map((member) => (
            <View key={member.id} style={collabStyles.row}>
              <MemberAvatar name={member.name} leader={member.id === LEADER_MEMBER_ID} dimmed={!member.isConnected} />
              <View style={styles.flex}>
                <Text style={styles.memberName} numberOfLines={1}>
                  {member.name}{member.id === LEADER_MEMBER_ID ? ' (tú)' : ''}
                </Text>
                <Text style={collabStyles.caption}>
                  {member.id === LEADER_MEMBER_ID ? 'Líder del grupo' : member.isConnected ? 'Conectado' : 'Desconectado'}
                </Text>
              </View>
              <StatusDot color={member.isConnected ? COLLAB_UI.success : COLLAB_UI.danger} />
            </View>
          ))}
        </View>
      </View>

      <View style={collabStyles.section}>
        <Text style={collabStyles.sectionTitle}>Tareas</Text>
        <RoleCard role="georreferencial" fixedName={`${myName || 'Líder'} (tú)`} />
        {WORK_ROLES.map((role) => (
          <RoleCard
            key={role}
            role={role}
            members={members}
            selectedId={draft[role]}
            onSelect={(id) => setDraft((current) => ({ ...current, [role]: current[role] === id ? null : id }))}
          />
        ))}
        {validation && (submitted || peers.length > 0) ? (
          <View style={collabStyles.hint}>
            <MaterialIcons name="info-outline" size={16} color={submitted ? COLLAB_UI.warning : COLLAB_UI.subtle} />
            <Text style={[collabStyles.caption, styles.flex, submitted && { color: COLLAB_UI.warning }]}>{validation}</Text>
          </View>
        ) : null}
      </View>

      <View style={collabStyles.section}>
        <Text style={collabStyles.sectionTitle}>Modo de trabajo</Text>
        {MODES.map((mode) => {
          const active = mode.pipeline === pipeline;
          return (
            <TouchableOpacity
              key={mode.title}
              style={[collabStyles.card, collabStyles.row, active && styles.modeActive]}
              onPress={() => setPipeline(mode.pipeline)}
              activeOpacity={0.85}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <MaterialCommunityIcons name={mode.icon} size={24} color={active ? COLLAB_UI.accent : COLLAB_UI.muted} />
              <View style={styles.flex}>
                <Text style={[collabStyles.title, { fontSize: 14 }]}>{mode.title}</Text>
                <Text style={collabStyles.caption}>{mode.text}</Text>
              </View>
              <MaterialIcons
                name={active ? 'radio-button-checked' : 'radio-button-unchecked'}
                size={22}
                color={active ? COLLAB_UI.accent : COLLAB_UI.subtle}
              />
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={collabStyles.dangerButton} onPress={onFinish}>
          <MaterialIcons name="logout" size={18} color={COLLAB_UI.danger} />
          <Text style={collabStyles.dangerText}>Finalizar</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[collabStyles.primaryButton, (peers.length === 0 || validation) && collabStyles.disabled]}
          onPress={confirm}
          disabled={peers.length === 0}
          accessibilityRole="button"
        >
          <MaterialIcons name="check-circle" size={18} color={COLLAB_UI.onAccent} />
          <Text style={collabStyles.primaryText}>Asignar tareas</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function RoleCard({
  role, fixedName, members, selectedId, onSelect,
}: {
  role: 'georreferencial' | WorkRole;
  fixedName?: string;
  members?: { id: string; name: string; isConnected: boolean }[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const meta = roleMeta(role);
  return (
    <View style={[collabStyles.card, styles.roleCard, { borderLeftColor: meta.color }]}>
      <View style={collabStyles.row}>
        <View style={[styles.roleIcon, { backgroundColor: `${meta.color}22` }]}>
          <MaterialCommunityIcons name={meta.icon} size={20} color={meta.color} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.roleTitle, { color: meta.color }]}>{meta.label}</Text>
          <Text style={collabStyles.caption} numberOfLines={2}>{meta.stepsLabel}</Text>
        </View>
        {fixedName ? (
          <View style={styles.fixedChip}>
            <MaterialIcons name="lock" size={12} color={COLLAB_UI.onAccent} />
            <Text style={styles.fixedChipText} numberOfLines={1}>{fixedName}</Text>
          </View>
        ) : null}
      </View>
      {members ? (
        <View style={styles.chips}>
          {members.map((member) => {
            const active = member.id === selectedId;
            return (
              <TouchableOpacity
                key={member.id}
                style={[styles.chip, active && { backgroundColor: `${meta.color}2E`, borderColor: meta.color }]}
                onPress={() => onSelect?.(member.id)}
                activeOpacity={0.8}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Asignar ${meta.label} a ${member.name}`}
              >
                <MaterialIcons
                  name={active ? 'check-circle' : 'radio-button-unchecked'}
                  size={15}
                  color={active ? meta.color : COLLAB_UI.subtle}
                />
                <Text style={[styles.chipText, active && { color: COLLAB_UI.text }]} numberOfLines={1}>
                  {member.id === LEADER_MEMBER_ID ? 'Yo' : member.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 20 },
  flex: { flex: 1 },
  qrCard: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  qrBox: { padding: 12, borderRadius: 18, backgroundColor: '#FFFFFF', marginBottom: 6 },
  qrLoading: { alignItems: 'center', gap: 10, paddingVertical: 40 },
  team: { gap: 14 },
  memberName: { color: COLLAB_UI.text, fontSize: 14, fontWeight: '700' },
  roleCard: { borderLeftWidth: 4, gap: 12 },
  roleIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  roleTitle: { fontSize: 15, fontWeight: '800' },
  fixedChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 140,
    paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: COLLAB_UI.accent,
  },
  fixedChipText: { color: COLLAB_UI.onAccent, fontSize: 11, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%',
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999,
    borderWidth: 1, borderColor: COLLAB_UI.border, backgroundColor: COLLAB_UI.card,
  },
  chipText: { color: COLLAB_UI.muted, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  modeActive: { borderColor: 'rgba(160, 230, 126, 0.55)', backgroundColor: 'rgba(160, 230, 126, 0.08)' },
  actions: { flexDirection: 'row', gap: 12 },
});
