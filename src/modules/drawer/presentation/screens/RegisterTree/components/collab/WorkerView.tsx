import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useCollabStore } from '@store/slices/collabSlice';
import { getOwnedRoles } from '@modules/collab/collabUtils';
import { COLLAB_UI, MemberAvatar, RoleBadge, StatusDot, collabStyles, roleMeta } from './collabUi';

interface WorkerViewProps {
  onLeave: () => void;
}

/** Vista del colaborador: conexión con el líder, su tarea y el equipo. */
export default function WorkerView({ onLeave }: WorkerViewProps) {
  const { isConnected, myName, roleLocks, rolesAssigned, specializedRole, peers, pipelineMode } = useCollabStore(useShallow((s) => ({
    isConnected: s.isConnected, myName: s.myName, roleLocks: s.roleLocks, rolesAssigned: s.rolesAssigned,
    specializedRole: s.specializedRole, peers: s.peers, pipelineMode: s.pipelineMode,
  })));
  const ownedRoles = getOwnedRoles(roleLocks, myName);
  const roles = ownedRoles.length ? ownedRoles : (specializedRole ? [specializedRole] : []);
  const leaderName = roleLocks['step-0']?.lockedBy;
  const ready = rolesAssigned && roles.length > 0;

  return (
    <View style={styles.container}>
      <View style={[collabStyles.card, styles.connection, { borderColor: isConnected ? 'rgba(74, 222, 128, 0.4)' : 'rgba(251, 191, 36, 0.45)' }]}>
        <View style={[styles.connectionIcon, { backgroundColor: isConnected ? 'rgba(74, 222, 128, 0.14)' : 'rgba(251, 191, 36, 0.14)' }]}>
          {isConnected
            ? <MaterialCommunityIcons name="cloud-check" size={30} color={COLLAB_UI.success} />
            : <ActivityIndicator color={COLLAB_UI.warning} />}
        </View>
        <View style={styles.flex}>
          <Text style={collabStyles.title}>{isConnected ? 'Conectado al grupo' : 'Reconectando…'}</Text>
          <Text style={collabStyles.caption}>
            {isConnected
              ? `Líder: ${leaderName || 'esperando datos del grupo'}`
              : 'Mantente cerca del líder. Lo que escribas se enviará al reconectar.'}
          </Text>
        </View>
        <StatusDot color={isConnected ? COLLAB_UI.success : COLLAB_UI.warning} pulse={!isConnected} />
      </View>

      {ready ? (
        <View style={collabStyles.section}>
          <Text style={collabStyles.sectionTitle}>Tu tarea</Text>
          {roles.map((role) => {
            const meta = roleMeta(role);
            return (
              <View key={role} style={[collabStyles.card, styles.roleCard, { borderColor: `${meta.color}66` }]}>
                <View style={[styles.roleIcon, { backgroundColor: `${meta.color}22` }]}>
                  <MaterialCommunityIcons name={meta.icon} size={28} color={meta.color} />
                </View>
                <Text style={[styles.roleTitle, { color: meta.color }]}>{meta.label}</Text>
                <Text style={[collabStyles.body, styles.center]}>{meta.description}</Text>
                <View style={styles.stepsRow}>
                  {meta.stepsLabel.split(' · ').map((step) => (
                    <View key={step} style={[styles.stepChip, { borderColor: `${meta.color}55` }]}>
                      <Text style={[styles.stepText, { color: meta.color }]}>{step}</Text>
                    </View>
                  ))}
                </View>
              </View>
            );
          })}
          <View style={collabStyles.hint}>
            <MaterialIcons name="info-outline" size={16} color={COLLAB_UI.subtle} />
            <Text style={[collabStyles.caption, styles.flex]}>
              {pipelineMode
                ? 'Los árboles llegan a tu cola. Al terminar tu parte toca "Completar mi sección" y se abrirá el siguiente.'
                : 'Tus secciones aparecen con borde verde. El líder registra el árbol cuando todos terminen.'}
            </Text>
          </View>
        </View>
      ) : (
        <View style={[collabStyles.card, collabStyles.row]}>
          <ActivityIndicator color={COLLAB_UI.accent} />
          <View style={styles.flex}>
            <Text style={collabStyles.title}>Esperando tu tarea</Text>
            <Text style={collabStyles.caption}>El líder está organizando al equipo. Recibirás tus pantallas en un momento.</Text>
          </View>
        </View>
      )}

      {peers.length > 0 ? (
        <View style={collabStyles.section}>
          <Text style={collabStyles.sectionTitle}>Equipo</Text>
          <View style={[collabStyles.card, styles.team]}>
            {peers.map((peer) => {
              const peerRoles = getOwnedRoles(roleLocks, peer.name);
              return (
                <View key={peer.id} style={collabStyles.row}>
                  <MemberAvatar name={peer.name} role={peerRoles[0] ?? peer.specializedRole} dimmed={!peer.isConnected} />
                  <View style={styles.flex}>
                    <Text style={styles.memberName} numberOfLines={1}>{peer.name}{peer.name === myName ? ' (tú)' : ''}</Text>
                    {peerRoles[0] ? <RoleBadge role={peerRoles[0]} compact /> : <Text style={collabStyles.caption}>Sin tarea</Text>}
                  </View>
                  <StatusDot color={peer.isConnected ? COLLAB_UI.success : COLLAB_UI.danger} size={7} />
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      <TouchableOpacity style={collabStyles.dangerButton} onPress={onLeave} accessibilityRole="button">
        <MaterialIcons name="logout" size={18} color={COLLAB_UI.danger} />
        <Text style={collabStyles.dangerText}>Salir del grupo</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 20 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  connection: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  connectionIcon: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  roleCard: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  roleIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  roleTitle: { fontSize: 20, fontWeight: '800' },
  stepsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 4 },
  stepChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  stepText: { fontSize: 12, fontWeight: '700' },
  team: { gap: 14 },
  memberName: { color: COLLAB_UI.text, fontSize: 14, fontWeight: '700', marginBottom: 3 },
});
