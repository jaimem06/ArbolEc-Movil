import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { useCollabStore } from '@store/slices/collabSlice';
import { getOwnedRoles } from '@modules/collab/collabUtils';
import { COLLAB_UI, RoleBadge, StatusDot } from './collabUi';

const useSessionStatus = () => useCollabStore(useShallow((s) => ({
  networkRole: s.networkRole,
  isConnected: s.isConnected,
  sessionActive: s.sessionActive,
  rolesAssigned: s.rolesAssigned,
  specializedRole: s.specializedRole,
  myName: s.myName,
  roleLocks: s.roleLocks,
  connectedPeers: s.peers.filter((p) => p.isConnected).length,
  pipelineMode: s.pipelineMode,
})));

const statusColor = (networkRole: string, isConnected: boolean) => {
  if (networkRole === 'none') return null;
  if (networkRole === 'worker' && !isConnected) return COLLAB_UI.warning;
  return COLLAB_UI.success;
};

/** Botón de la cabecera de RegisterTree: abre el modal y muestra el estado de la sesión. */
export const CollabHeaderButton = memo(function CollabHeaderButton({ onPress }: { onPress: () => void }) {
  const { networkRole, isConnected } = useSessionStatus();
  const dot = statusColor(networkRole, isConnected);
  return (
    <TouchableOpacity
      onPress={onPress}
      style={styles.headerButton}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel={networkRole === 'none' ? 'Inventario colaborativo' : 'Sesión colaborativa activa'}
    >
      <MaterialCommunityIcons
        name={networkRole !== 'none' ? 'account-group' : 'account-group-outline'}
        size={26}
        color={networkRole !== 'none' ? colors.primary.green : colors.primary.white}
      />
      {dot ? <View style={[styles.headerDot, { backgroundColor: dot }]} /> : null}
    </TouchableOpacity>
  );
});

/** Franja bajo la cabecera durante una sesión: rol, conexión y tamaño del equipo. */
export const CollabStatusBar = memo(function CollabStatusBar({ onPress }: { onPress: () => void }) {
  const {
    networkRole, isConnected, sessionActive, rolesAssigned, specializedRole, myName, roleLocks, connectedPeers, pipelineMode,
  } = useSessionStatus();
  if (!sessionActive || networkRole === 'none') return null;

  const isMaster = networkRole === 'master';
  const reconnecting = !isMaster && !isConnected;
  const owned = getOwnedRoles(roleLocks, myName);
  const role = owned[0] ?? specializedRole;
  const team = connectedPeers + 1;

  let text: string;
  if (reconnecting) text = 'Reconectando con el líder…';
  else if (!rolesAssigned) text = isMaster ? 'Asigna las tareas para empezar' : 'Esperando que el líder asigne las tareas';
  else text = `${isMaster ? 'Líder' : 'Colaborador'} · ${team} en el equipo${pipelineMode ? ' · en cadena' : ''}`;

  return (
    <TouchableOpacity
      style={[styles.bar, reconnecting && styles.barWarning]}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`Sesión colaborativa: ${text}`}
    >
      <StatusDot color={reconnecting ? COLLAB_UI.warning : COLLAB_UI.success} size={7} pulse={reconnecting} />
      <Text style={[styles.barText, reconnecting && { color: COLLAB_UI.warning }]} numberOfLines={1}>{text}</Text>
      {rolesAssigned && role && !reconnecting ? <RoleBadge role={role} compact /> : null}
      {owned.length > 1 ? <Text style={styles.extraRoles}>+{owned.length - 1}</Text> : null}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  headerButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  headerDot: {
    position: 'absolute', top: 3, right: 1, width: 10, height: 10, borderRadius: 5,
    borderWidth: 2, borderColor: colors.primary.dark,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: COLLAB_UI.sheetHeader,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(160, 230, 126, 0.18)',
  },
  barWarning: { borderBottomColor: 'rgba(251, 191, 36, 0.45)' },
  barText: { flex: 1, color: COLLAB_UI.muted, fontSize: 12, fontWeight: '600' },
  extraRoles: { color: COLLAB_UI.subtle, fontSize: 11, fontWeight: '700' },
});
