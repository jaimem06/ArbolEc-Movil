import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, shadows } from '@styles/theme';
import CollabManager from '@modules/collab/CollabManager';
import { useCollabStore } from '../../../../../../store/slices/collabSlice';
import { SpecializedRole, ROLE_DISPLAY_NAMES, ROLE_STEP_MAP } from '@modules/collab/collabConstants';
import { roleDisplayName, autoAssignMissingRoles } from '@modules/collab/collabUtils';
import { showAlert, showConfirm } from '@components/Alerts';
import { getLocalIpAddress } from '@utils/networkService';

interface CollabSessionModalProps {
  visible: boolean;
  onClose: () => void;
}

const CollabSessionModal: React.FC<CollabSessionModalProps> = ({ visible, onClose }) => {
  const { 
    peers, networkRole, setNetworkRole, resetSession, isConnected, 
    myName, setMyName, specializedRole, rolesAssigned, sessionActive,
    setSessionActive, applyRoleLocks, setPeers
  } = useCollabStore();
  
  const [ip, setIp] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [isScanning, setIsScanning] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  // Role assignment state for master
  const [draftRoles, setDraftRoles] = useState<Record<NonNullable<SpecializedRole>, string | null>>({
    georreferencial: null,
    dasometrico: null,
    fitosanitario: null,
  });

  useEffect(() => {
    if (networkRole === 'master' && !ip) {
        const fetchIp = async () => {
            const address = await getLocalIpAddress();
            if (address) {
                setIp(address);
            }
        };
        fetchIp();
    }
  }, [networkRole, ip]);

  // Sync draft roles when peers change
  useEffect(() => {
    if (networkRole === 'master' && !rolesAssigned) {
      const allMembers = [{ id: 'master', name: myName }, ...peers];
      setDraftRoles(prev => {
        const next = { ...prev };
        Object.keys(next).forEach(k => {
          const roleKey = k as NonNullable<SpecializedRole>;
          if (next[roleKey] && !allMembers.find(m => m.id === next[roleKey])) {
            next[roleKey] = null;
          }
        });
        return next;
      });
    }
  }, [peers, networkRole, rolesAssigned, myName]);

  const startMaster = async () => {
    setIsConnecting(true);
    const address = await getLocalIpAddress();
    setIsConnecting(false);

    if (!address) {
        showAlert({ 
            title: 'Error de Red', 
            message: 'No se detectó una dirección IP válida. Asegúrate de estar conectado a WiFi o tener el Hotspot activo.', 
            variant: 'error' 
        });
        return;
    }

    setIp(address);
    setNetworkRole('master');
    setSessionActive(true);
    // My name should already be set by CollabProvider fetching from StorageService
    if (!myName) setMyName('Master');
    CollabManager.startMasterSession(address);
    showAlert({ title: 'Éxito', message: 'Sesión Master iniciada correctamente', variant: 'success' });
  };

  const startWorker = async () => {
    if (!permission?.granted) {
        const { status } = await requestPermission();
        if (status !== 'granted') return;
    }
    setIsScanning(true);
  };

  const handleBarCodeScanned = ({ data }: { data: string }) => {
    if (!isScanning) return;
    try {
      const config = JSON.parse(data);
      if (config.ip && config.port) {
        setIsScanning(false);
        setNetworkRole('worker');
        setSessionActive(true);
        if (!myName) setMyName('Worker');
        CollabManager.joinSession(config.ip, config.port, false, useCollabStore.getState().myName);
        showAlert({ title: 'Conexión', message: `Conectando a ${config.ip}...`, variant: 'success' });
      }
    } catch (e) {
      console.error('Invalid QR Code');
    }
  };

  const stop = async () => {
    const confirmed = await showConfirm({
        title: 'Finalizar Sesión',
        message: '¿Estás seguro de que deseas cerrar la sesión colaborativa?',
        confirmText: 'Sí, Finalizar',
        cancelText: 'Cancelar',
        variant: 'error'
    });

    if (confirmed) {
        if (networkRole === 'master') {
            CollabManager.sendMessage({ type: 'FINISH_SESSION' });
        }
        CollabManager.stopSession();
        resetSession();
    }
  };

  const assignRole = (roleKey: NonNullable<SpecializedRole>, memberId: string | null) => {
    setDraftRoles(prev => {
      const next = { ...prev };
      // If someone else had this role, remove it
      if (memberId) {
        Object.keys(next).forEach(k => {
          if (next[k as NonNullable<SpecializedRole>] === memberId) {
            next[k as NonNullable<SpecializedRole>] = null;
          }
        });
      }
      next[roleKey] = memberId;
      return next;
    });
  };

  const confirmRoles = () => {
    const allAssigned = Object.values(draftRoles).every(id => id !== null);
    if (!allAssigned && peers.length > 0) {
      // It's okay to not assign all if we don't have enough people
    }

    const masterBaseRole = Object.entries(draftRoles).find(([k, v]) => v === 'master')?.[0] as SpecializedRole || null;

    const { roleLocks, updatedPeers, masterNewRole } = autoAssignMissingRoles(
      peers,
      'master',
      myName,
      masterBaseRole,
      draftRoles
    );

    useCollabStore.getState().setSpecializedRole(masterNewRole);
    setPeers(updatedPeers);
    applyRoleLocks(roleLocks);

    // Broadcast
    CollabManager.sendMessage({
      type: 'ROLE_ASSIGNMENT',
      data: {
        roleLocks,
        peers: updatedPeers
      }
    });

    showAlert({ title: 'Éxito', message: 'Roles y pantallas asignadas correctamente', variant: 'success' });
  };

  const allMembersList = [{ id: 'master', name: 'Tú (Master)' }, ...peers.map(p => ({ id: p.id, name: p.name }))];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={[styles.header, isConnected ? styles.headerConnected : null]}>
            <View style={styles.headerTitleRow}>
                <MaterialIcons 
                    name={isConnected ? "cloud-done" : "groups"} 
                    size={24} 
                    color={isConnected ? colors.primary.green : "#fff"} 
                />
                <View>
                    <Text style={styles.title}>Inventario Colaborativo</Text>
                    {isConnected && <Text style={styles.onlineStatus}>EN LÍNEA</Text>}
                </View>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={15}>
              <MaterialIcons name="close" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.content}>
            {networkRole === 'none' && !isScanning && (
              <View style={styles.selectionGrid}>
                <Text style={styles.introText}>Configura tu equipo para el inventario colaborativo P2P.</Text>
                
                <TouchableOpacity style={styles.card} onPress={startMaster} disabled={isConnecting}>
                  <View style={[styles.iconCircle, { backgroundColor: 'rgba(160, 230, 126, 0.1)' }]}>
                    {isConnecting ? (
                        <ActivityIndicator color={colors.primary.green} />
                    ) : (
                        <MaterialIcons name="wifi-tethering" size={32} color={colors.primary.green} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Crear Sesión (Master)</Text>
                    <Text style={styles.cardDesc}>Tú centralizas los datos y asignas los roles al equipo.</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color="rgba(255,255,255,0.3)" />
                </TouchableOpacity>

                <TouchableOpacity style={styles.card} onPress={startWorker}>
                  <View style={[styles.iconCircle, { backgroundColor: 'rgba(33, 150, 243, 0.1)' }]}>
                    <MaterialIcons name="qr-code-scanner" size={32} color="#2196F3" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Unirse a Sesión (Worker)</Text>
                    <Text style={styles.cardDesc}>Escanea el código QR del Master para tomar un rol.</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color="rgba(255,255,255,0.3)" />
                </TouchableOpacity>

                <View style={styles.helpInfo}>
                    <MaterialIcons name="info-outline" size={16} color={colors.text.secondary} />
                    <Text style={styles.helpText}>Asegúrate de que todos estén en la misma red WiFi o Hotspot.</Text>
                </View>
              </View>
            )}

            {isScanning && (
                <View style={styles.scannerWrapper}>
                    <View style={styles.scannerHeader}>
                        <MaterialIcons name="qr-code-scanner" size={32} color={colors.primary.green} />
                        <Text style={styles.subtitle}>Escaneando Master...</Text>
                    </View>
                    <View style={styles.cameraContainer}>
                        <CameraView
                            style={styles.camera}
                            onBarcodeScanned={handleBarCodeScanned}
                        />
                        <View style={styles.scanOverlay}>
                            <View style={styles.scanBox} />
                        </View>
                    </View>
                    <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsScanning(false)}>
                        <Text style={styles.cancelBtnText}>Cancelar y volver</Text>
                    </TouchableOpacity>
                </View>
            )}

            {networkRole === 'master' && (
              <View style={styles.center}>
                {!rolesAssigned && ip && (
                  <View style={styles.qrWrapper}>
                    <Text style={styles.qrHint}>Muestra este código a tu equipo ({peers.length}/2):</Text>
                    <View style={styles.qrContainer}>
                        <QRCode 
                            value={JSON.stringify({ ip, port: CollabManager.getActivePort() })} 
                            size={140} 
                        />
                    </View>
                  </View>
                )}
                
                <View style={styles.teamSection}>
                    <View style={styles.sectionHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={styles.listTitle}>Equipo y Roles</Text>
                            <View style={styles.countBadge}>
                                <Text style={styles.countText}>{peers.length + 1}</Text>
                            </View>
                        </View>
                        {!rolesAssigned && peers.length > 0 && (
                            <TouchableOpacity style={styles.assignBtn} onPress={confirmRoles}>
                                <MaterialIcons name="check-circle" size={16} color={colors.primary.dark} />
                                <Text style={styles.assignBtnText}>Confirmar Roles</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    {rolesAssigned ? (
                        // VISTA DE ROLES ASIGNADOS
                        <View style={styles.rolesAssignedContainer}>
                            <View style={styles.assignedRoleRow}>
                                <MaterialIcons name="stars" size={20} color={colors.primary.green} />
                                <Text style={styles.assignedRoleUser}>{myName} (Master)</Text>
                                <View style={styles.roleBadgeAssigned}>
                                    <Text style={styles.roleBadgeAssignedText}>{roleDisplayName(specializedRole)}</Text>
                                </View>
                            </View>
                            {peers.map(p => (
                                <View key={p.id} style={styles.assignedRoleRow}>
                                    <MaterialIcons name="person" size={20} color="#fff" />
                                    <Text style={styles.assignedRoleUserWorker}>{p.name}</Text>
                                    <View style={styles.roleBadgeAssigned}>
                                        <Text style={styles.roleBadgeAssignedText}>{roleDisplayName(p.specializedRole)}</Text>
                                    </View>
                                </View>
                            ))}
                        </View>
                    ) : (
                        // VISTA DE ASIGNACIÓN (DRAFT)
                        <View style={styles.roleAssignGrid}>
                            {(['georreferencial', 'dasometrico', 'fitosanitario'] as const).map(roleKey => (
                                <View key={roleKey} style={styles.roleAssignCard}>
                                    <View style={styles.roleAssignHeader}>
                                        <Text style={styles.roleAssignTitle}>{ROLE_DISPLAY_NAMES[roleKey]}</Text>
                                    </View>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
                                        {allMembersList.map(member => {
                                            const isSelected = draftRoles[roleKey] === member.id;
                                            return (
                                                <TouchableOpacity 
                                                    key={member.id} 
                                                    style={[styles.memberSelectChip, isSelected && styles.memberSelectChipActive]}
                                                    onPress={() => assignRole(roleKey, isSelected ? null : member.id)}
                                                >
                                                    <Text style={[styles.memberSelectText, isSelected && styles.memberSelectTextActive]}>
                                                        {member.name}
                                                    </Text>
                                                </TouchableOpacity>
                                            )
                                        })}
                                    </ScrollView>
                                </View>
                            ))}
                        </View>
                    )}

                    {peers.length === 0 && !rolesAssigned && (
                        <View style={styles.emptyTeam}>
                            <Text style={styles.emptyTeamText}>Esperando a que se unan los workers...</Text>
                        </View>
                    )}
                </View>

                <TouchableOpacity style={styles.stopButton} onPress={stop}>
                  <MaterialIcons name="exit-to-app" size={20} color={colors.status.error} />
                  <Text style={styles.stopButtonText}>Cerrar Sesión Master</Text>
                </TouchableOpacity>
              </View>
            )}

            {networkRole === 'worker' && (
                <View style={styles.center}>
                    <View style={styles.statusWrapper}>
                        <View style={[styles.statusPulse, isConnected ? styles.pulseSuccess : styles.pulseError]}>
                            <MaterialIcons 
                                name={isConnected ? "cloud-done" : "cloud-off"} 
                                size={48} 
                                color={isConnected ? colors.primary.green : colors.status.error} 
                            />
                        </View>
                        <Text style={[styles.statusText, { color: isConnected ? colors.primary.green : colors.status.error }]}>
                            {isConnected ? 'Sincronizado' : 'Reconectando...'}
                        </Text>
                    </View>

                    {rolesAssigned ? (
                        <View style={styles.workerRoleCard}>
                            <Text style={styles.workerRoleTitle}>Tu Rol Asignado:</Text>
                            <View style={styles.workerRoleBadge}>
                                <MaterialIcons name="assignment-ind" size={24} color={colors.primary.dark} />
                                <Text style={styles.workerRoleName}>{roleDisplayName(specializedRole)}</Text>
                            </View>
                            <Text style={styles.infoDesc}>
                                El Master te ha asignado este rol. Las pantallas correspondientes a tu rol están desbloqueadas para ti.
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.infoCard}>
                            <View style={styles.infoIconBox}>
                                <MaterialIcons name="hourglass-empty" size={20} color={colors.primary.green} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.infoTitle}>Esperando Asignación</Text>
                                <Text style={styles.infoDesc}>
                                    El Master está configurando los roles del equipo. Pronto tendrás pantallas asignadas.
                                </Text>
                            </View>
                        </View>
                    )}

                    <TouchableOpacity style={styles.stopButton} onPress={stop}>
                        <MaterialIcons name="logout" size={20} color={colors.status.error} />
                        <Text style={styles.stopButtonText}>Abandonar Equipo</Text>
                    </TouchableOpacity>
                </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export default CollabSessionModal;

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', padding: spacing.md },
  container: { backgroundColor: '#15212b', borderRadius: borderRadius.xl, overflow: 'hidden', maxHeight: '90%', ...shadows.lg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.lg, backgroundColor: 'rgba(255,255,255,0.03)', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  headerConnected: { borderBottomColor: colors.primary.green + '40' },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 18, color: '#fff', fontWeight: '800', letterSpacing: 0.5 },
  onlineStatus: { fontSize: 10, color: colors.primary.green, fontWeight: 'bold', letterSpacing: 1 },
  
  content: { padding: spacing.lg },
  introText: { color: colors.text.secondary, marginBottom: spacing.xl, textAlign: 'center', fontSize: 14, lineHeight: 20 },
  selectionGrid: { gap: spacing.md },
  
  card: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.04)', padding: spacing.lg, borderRadius: borderRadius.lg, alignItems: 'center', gap: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  iconCircle: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  cardDesc: { color: colors.text.secondary, fontSize: 12, marginTop: 4, lineHeight: 16 },
  
  helpInfo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.xl, paddingHorizontal: spacing.md, opacity: 0.6 },
  helpText: { color: colors.text.secondary, fontSize: 11, flex: 1 },

  scannerWrapper: { alignItems: 'center', gap: spacing.xl },
  scannerHeader: { alignItems: 'center', gap: 8 },
  subtitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  cameraContainer: { width: '100%', aspectRatio: 1, borderRadius: borderRadius.xl, overflow: 'hidden', borderWidth: 2, borderColor: colors.primary.green },
  camera: { flex: 1 },
  scanOverlay: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.2)' },
  scanBox: { width: '70%', height: '70%', borderWidth: 2, borderColor: '#fff', borderRadius: borderRadius.lg, borderStyle: 'dashed' },
  cancelBtn: { padding: spacing.lg },
  cancelBtnText: { color: colors.text.secondary, fontWeight: 'bold', textDecorationLine: 'underline' },

  center: { alignItems: 'center', width: '100%' },
  qrWrapper: { alignItems: 'center', width: '100%', padding: spacing.lg, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: borderRadius.lg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  qrHint: { color: colors.text.secondary, marginBottom: spacing.sm, fontSize: 13, fontWeight: '500' },
  qrContainer: { padding: spacing.sm, backgroundColor: '#fff', borderRadius: borderRadius.lg },
  
  teamSection: { width: '100%', marginTop: spacing.xl },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  listTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  countBadge: { backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: borderRadius.sm },
  countText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  assignBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary.green, paddingHorizontal: 14, paddingVertical: 8, borderRadius: borderRadius.full, ...shadows.sm },
  assignBtnText: { color: colors.primary.dark, fontSize: 13, fontWeight: '900' },

  roleAssignGrid: { gap: spacing.sm },
  roleAssignCard: { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: borderRadius.md, padding: spacing.sm, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  roleAssignHeader: { marginBottom: spacing.xs },
  roleAssignTitle: { color: colors.primary.green, fontSize: 13, fontWeight: 'bold' },
  memberSelectChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: borderRadius.full, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'transparent' },
  memberSelectChipActive: { backgroundColor: 'rgba(160, 230, 126, 0.2)', borderColor: colors.primary.green },
  memberSelectText: { color: '#fff', fontSize: 12 },
  memberSelectTextActive: { color: colors.primary.green, fontWeight: 'bold' },

  rolesAssignedContainer: { gap: spacing.sm, backgroundColor: 'rgba(255,255,255,0.02)', padding: spacing.md, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  assignedRoleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  assignedRoleUser: { color: colors.primary.green, fontSize: 14, fontWeight: 'bold', flex: 1 },
  assignedRoleUserWorker: { color: '#fff', fontSize: 14, fontWeight: '500', flex: 1 },
  roleBadgeAssigned: { backgroundColor: 'rgba(160, 230, 126, 0.15)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  roleBadgeAssignedText: { color: colors.primary.green, fontSize: 11, fontWeight: 'bold' },

  emptyTeam: { padding: spacing.xl, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: borderRadius.lg, borderStyle: 'dashed', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  emptyTeamText: { color: colors.text.secondary, fontSize: 13, fontStyle: 'italic' },

  statusWrapper: { alignItems: 'center', marginVertical: spacing.xl },
  statusPulse: { width: 100, height: 100, borderRadius: 50, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 2 },
  pulseSuccess: { borderColor: colors.primary.green, backgroundColor: 'rgba(160, 230, 126, 0.1)' },
  pulseError: { borderColor: colors.status.error, backgroundColor: 'rgba(244, 67, 54, 0.1)' },
  statusText: { fontSize: 18, fontWeight: '900', marginTop: spacing.lg, letterSpacing: 0.5 },

  infoCard: { flexDirection: 'row', gap: 15, backgroundColor: 'rgba(255,255,255,0.03)', padding: spacing.lg, borderRadius: borderRadius.xl, width: '100%', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  infoIconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(160, 230, 126, 0.1)', justifyContent: 'center', alignItems: 'center' },
  infoTitle: { color: '#fff', fontWeight: 'bold', fontSize: 15, marginBottom: 4 },
  infoDesc: { color: colors.text.secondary, fontSize: 13, lineHeight: 18 },

  workerRoleCard: { backgroundColor: 'rgba(160, 230, 126, 0.05)', padding: spacing.lg, borderRadius: borderRadius.xl, width: '100%', borderWidth: 1, borderColor: colors.primary.green, alignItems: 'center' },
  workerRoleTitle: { color: colors.text.secondary, fontSize: 13, marginBottom: spacing.sm },
  workerRoleBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.primary.green, paddingHorizontal: 16, paddingVertical: 8, borderRadius: borderRadius.full, marginBottom: spacing.md },
  workerRoleName: { color: colors.primary.dark, fontWeight: 'bold', fontSize: 16 },

  stopButton: { flexDirection: 'row', gap: 10, marginTop: spacing['2xl'], padding: spacing.md, backgroundColor: 'rgba(244, 67, 54, 0.05)', borderRadius: borderRadius.lg, width: '100%', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(244, 67, 54, 0.2)' },
  stopButtonText: { color: colors.status.error, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1, fontSize: 13 }
});
