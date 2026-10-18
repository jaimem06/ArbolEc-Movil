import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useShallow } from 'zustand/react/shallow';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useCollabStore } from '@store/slices/collabSlice';
import { getOwnedRoles } from '@modules/collab/collabUtils';
import { buildSessionQr, LEADER_MEMBER_ID, removePeerFromSession } from '@modules/collab/collabSession';
import { showAlert, showConfirm } from '@components/Alerts';
import { COLLAB_UI, MemberAvatar, RoleBadge, StatusDot, collabStyles } from './collabUi';

interface LeaderControlViewProps {
  ip: string | null;
  onFinish: () => void;
}

/** Panel del líder con los roles ya asignados: estado del equipo y acciones de la sesión. */
export default function LeaderControlView({ ip, onFinish }: LeaderControlViewProps) {
  const { peers, myName, roleLocks, pipelineMode, setRolesAssigned } = useCollabStore(useShallow((s) => ({
    peers: s.peers, myName: s.myName, roleLocks: s.roleLocks, pipelineMode: s.pipelineMode,
    setRolesAssigned: s.setRolesAssigned,
  })));
  const [showQr, setShowQr] = useState(false);

  const members = useMemo(() => [
    { id: LEADER_MEMBER_ID, name: myName || 'Líder', isConnected: true },
    ...peers,
  ], [myName, peers]);
  const connected = members.filter((m) => m.isConnected).length;

  const removePeer = async (peerId: string, name: string) => {
    const confirmed = await showConfirm({
      title: 'Quitar del grupo',
      message: `${name} está desconectado. Si lo quitas, sus pantallas quedarán libres para reasignarlas.`,
      confirmText: 'Quitar',
      cancelText: 'Cancelar',
      variant: 'error',
    });
    if (!confirmed) return;
    if (removePeerFromSession(peerId)) {
      showAlert({
        variant: 'warning',
        title: 'Reasigna las tareas',
        message: `Las pantallas de ${name} quedaron sin responsable. Elige quién las cubre.`,
      });
    }
  };

  return (
    <View style={styles.container}>
      <View style={[collabStyles.card, styles.summary]}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{connected}/{members.length}</Text>
          <Text style={collabStyles.caption}>conectados</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={[styles.summaryItem, styles.flex]}>
          <View style={collabStyles.row}>
            <MaterialCommunityIcons
              name={pipelineMode ? 'format-list-checks' : 'tree'}
              size={18}
              color={COLLAB_UI.accent}
            />
            <Text style={styles.modeText}>{pipelineMode ? 'En cadena (cola)' : 'Un árbol a la vez'}</Text>
          </View>
          <Text style={collabStyles.caption}>
            {pipelineMode ? 'Encola árboles y guárdalos en lote.' : 'Tú registras el árbol cuando todos terminen.'}
          </Text>
        </View>
      </View>

      <View style={collabStyles.section}>
        <Text style={collabStyles.sectionTitle}>Equipo</Text>
        {members.map((member) => {
          const roles = getOwnedRoles(roleLocks, member.name);
          const isLeader = member.id === LEADER_MEMBER_ID;
          return (
            <View key={member.id} style={[collabStyles.card, styles.memberCard, !member.isConnected && styles.memberOffline]}>
              <View style={collabStyles.row}>
                <MemberAvatar name={member.name} role={roles[0] ?? null} leader={isLeader} dimmed={!member.isConnected} />
                <View style={styles.flex}>
                  <Text style={styles.memberName} numberOfLines={1}>{member.name}{isLeader ? ' (tú)' : ''}</Text>
                  <View style={styles.statusRow}>
                    <StatusDot color={member.isConnected ? COLLAB_UI.success : COLLAB_UI.danger} size={7} />
                    <Text style={[collabStyles.caption, !member.isConnected && { color: COLLAB_UI.danger }]}>
                      {member.isConnected ? 'Conectado' : 'Desconectado: puede volver a unirse'}
                    </Text>
                  </View>
                </View>
                {!member.isConnected && !isLeader ? (
                  <TouchableOpacity
                    style={styles.removeButton}
                    onPress={() => removePeer(member.id, member.name)}
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar a ${member.name} del grupo`}
                  >
                    <MaterialIcons name="person-remove" size={18} color={COLLAB_UI.danger} />
                  </TouchableOpacity>
                ) : null}
              </View>
              <View style={styles.badges}>
                {roles.length ? roles.map((role) => <RoleBadge key={role} role={role} />) : <RoleBadge role={null} />}
              </View>
            </View>
          );
        })}
      </View>

      <View style={collabStyles.section}>
        <Text style={collabStyles.sectionTitle}>Acciones</Text>
        {showQr && ip ? (
          <View style={[collabStyles.card, styles.qrCard]}>
            <View style={styles.qrBox}>
              <QRCode value={buildSessionQr(ip)} size={150} backgroundColor="#FFFFFF" color="#0F2232" />
            </View>
            <Text style={collabStyles.caption}>Sirve para que alguien vuelva a unirse.</Text>
          </View>
        ) : null}
        <TouchableOpacity style={[collabStyles.secondaryButton, styles.fullRow]} onPress={() => setShowQr((v) => !v)}>
          <MaterialIcons name="qr-code-2" size={18} color={COLLAB_UI.text} />
          <Text style={collabStyles.secondaryText}>{showQr ? 'Ocultar código QR' : 'Mostrar código QR'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[collabStyles.secondaryButton, styles.fullRow]} onPress={() => setRolesAssigned(false)}>
          <MaterialCommunityIcons name="account-convert" size={18} color={COLLAB_UI.text} />
          <Text style={collabStyles.secondaryText}>Reasignar tareas</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[collabStyles.dangerButton, styles.fullRow]} onPress={onFinish}>
          <MaterialIcons name="logout" size={18} color={COLLAB_UI.danger} />
          <Text style={collabStyles.dangerText}>Finalizar sesión</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 20 },
  flex: { flex: 1 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  summaryItem: { gap: 2 },
  summaryValue: { color: COLLAB_UI.text, fontSize: 22, fontWeight: '800' },
  summaryDivider: { width: 1, alignSelf: 'stretch', backgroundColor: COLLAB_UI.border },
  modeText: { color: COLLAB_UI.text, fontSize: 14, fontWeight: '800' },
  memberCard: { gap: 10 },
  memberOffline: { borderColor: 'rgba(248, 113, 113, 0.35)' },
  memberName: { color: COLLAB_UI.text, fontSize: 15, fontWeight: '700' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -4 },
  removeButton: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 48 },
  qrCard: { alignItems: 'center', gap: 8 },
  qrBox: { padding: 10, borderRadius: 16, backgroundColor: '#FFFFFF' },
  fullRow: { flex: 0 },
});
