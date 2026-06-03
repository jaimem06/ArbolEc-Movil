import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Switch } from 'react-native';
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
  
  const [pipelineDraft, setPipelineDraft] = useState(false);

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

    if (pipelineDraft && masterBaseRole !== 'georreferencial') {
      showAlert({
        title: 'Acción no permitida',
        message: 'En modo Pipeline, el Líder (Tú) debe tener asignado el rol Georreferencial obligatoriamente.',
        variant: 'warning'
      });
      return;
    }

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
    useCollabStore.getState().setPipelineMode(pipelineDraft);

    // Broadcast
    CollabManager.sendMessage({
      type: 'ROLE_ASSIGNMENT',
      data: {
        roleLocks,
        peers: updatedPeers,
        pipelineMode: pipelineDraft
      }
    });

    showAlert({ title: 'Éxito', message: 'Roles y pantallas asignadas correctamente', variant: 'success' });
  };

  const allMembersList = [{ id: 'master', name: 'Tú (Líder)' }, ...peers.map(p => ({ id: p.id, name: p.name }))];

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
                <Text style={styles.introText}>Crea un grupo o únete a uno para trabajar en equipo sin internet.</Text>
                
                <TouchableOpacity style={[styles.card, { borderLeftWidth: 4, borderLeftColor: colors.primary.green }]} onPress={startMaster} disabled={isConnecting}>
                  <View style={styles.iconCircle}>
                    {isConnecting ? (
                        <ActivityIndicator color={colors.primary.green} />
                    ) : (
                        <MaterialIcons name="wifi-tethering" size={32} color={colors.primary.green} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Crear Grupo (Líder)</Text>
                    <Text style={styles.cardDesc}>Dirige el equipo, asigna las tareas y guarda el inventario final.</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={24} color={colors.text.secondary} />
                </TouchableOpacity>

                <TouchableOpacity style={[styles.card, { borderLeftWidth: 4, borderLeftColor: colors.accent.blue }]} onPress={startWorker}>
                  <View style={styles.iconCircle}>
                    <MaterialIcons name="qr-code-scanner" size={32} color={colors.accent.blue} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Unirse al Grupo (Colaborador)</Text>
                    <Text style={styles.cardDesc}>Escanea el código del Líder para empezar a recolectar datos.</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={24} color={colors.text.secondary} />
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
                        <Text style={styles.subtitle}>Buscando al Líder...</Text>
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
                                <Text style={styles.assignedRoleUser}>{myName} (Líder)</Text>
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

                            <View style={styles.pipelineToggleCard}>
                                <View style={{ flex: 1, paddingRight: 10 }}>
                                    <Text style={styles.pipelineToggleTitle}>Modo Multi-Árbol (Pipeline)</Text>
                                    <Text style={styles.pipelineToggleDesc}>Permite al Georreferencial crear múltiples árboles mientras los demás completan sus secciones en paralelo.</Text>
                                </View>
                                <Switch
                                    value={pipelineDraft}
                                    onValueChange={setPipelineDraft}
                                    trackColor={{ false: colors.background.dark, true: colors.primary.green }}
                                    thumbColor={pipelineDraft ? colors.primary.dark : "#f4f3f4"}
                                />
                            </View>
                        </View>
                    )}

                    {peers.length === 0 && !rolesAssigned && (
                        <View style={styles.emptyTeam}>
                            <Text style={styles.emptyTeamText}>Esperando a que se unan los colaboradores...</Text>
                        </View>
                    )}
                </View>

                <TouchableOpacity style={styles.stopButton} onPress={stop}>
                  <MaterialIcons name="exit-to-app" size={20} color={colors.text.white} />
                  <Text style={styles.stopButtonText}>Finalizar Grupo</Text>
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
                            <Text style={styles.workerRoleTitle}>Tu Tarea Asignada:</Text>
                            <View style={styles.workerRoleBadge}>
                                <MaterialIcons name="assignment-ind" size={24} color={colors.primary.green} />
                                <Text style={styles.workerRoleName}>{roleDisplayName(specializedRole)}</Text>
                            </View>
                            <Text style={styles.workerRoleDesc}>
                                El Líder del grupo te ha asignado esta tarea. Las secciones correspondientes están listas para ti.
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.infoCard}>
                            <View style={styles.infoIconBox}>
                                <MaterialIcons name="hourglass-empty" size={24} color={colors.primary.green} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.infoTitle}>Esperando Asignación</Text>
                                <Text style={styles.infoDesc}>
                                    El Líder está organizando el equipo. Pronto tendrás pantallas asignadas.
                                </Text>
                            </View>
                        </View>
                    )}

                    <TouchableOpacity style={styles.stopButton} onPress={stop}>
                        <MaterialIcons name="logout" size={20} color={colors.text.white} />
                        <Text style={styles.stopButtonText}>Abandonar Grupo</Text>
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
  overlay: { flex: 1, backgroundColor: '#060B10', justifyContent: 'center', padding: spacing.md },
  container: { backgroundColor: colors.background.dark, borderRadius: borderRadius.xl, overflow: 'hidden', maxHeight: '90%', elevation: 10 },
  
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.lg, backgroundColor: colors.primary.dark },
  headerConnected: { },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 18, color: '#fff', fontWeight: '800', letterSpacing: 0.5 },
  onlineStatus: { fontSize: 10, color: colors.primary.green, fontWeight: 'bold', letterSpacing: 1 },
  
  content: { padding: spacing.lg, backgroundColor: colors.background.dark },
  introText: { color: colors.text.secondary, marginBottom: spacing.xl, textAlign: 'center', fontSize: 15, lineHeight: 22 },
  selectionGrid: { gap: spacing.md },
  
  card: { flexDirection: 'row', backgroundColor: colors.primary.dark, padding: spacing.lg, borderRadius: borderRadius.lg, alignItems: 'center', gap: 15 },
  iconCircle: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background.dark },
  cardTitle: { color: colors.text.white, fontWeight: 'bold', fontSize: 16 },
  cardDesc: { color: colors.text.secondary, fontSize: 13, marginTop: 4, lineHeight: 18 },
  
  helpInfo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.xl, paddingHorizontal: spacing.md },
  helpText: { color: colors.text.secondary, fontSize: 13, flex: 1 },

  scannerWrapper: { alignItems: 'center', gap: spacing.xl },
  scannerHeader: { alignItems: 'center', gap: 8 },
  subtitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  cameraContainer: { width: '100%', aspectRatio: 1, borderRadius: borderRadius.xl, overflow: 'hidden', backgroundColor: colors.primary.dark },
  camera: { flex: 1 },
  scanOverlay: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center' },
  scanBox: { width: '70%', height: '70%', borderWidth: 2, borderColor: colors.primary.green, borderRadius: borderRadius.lg },
  cancelBtn: { padding: spacing.lg, backgroundColor: colors.primary.dark, borderRadius: borderRadius.md, width: '100%', alignItems: 'center' },
  cancelBtnText: { color: colors.text.white, fontWeight: 'bold', fontSize: 15 },

  center: { alignItems: 'center', width: '100%' },
  qrWrapper: { alignItems: 'center', width: '100%', padding: spacing.xl, backgroundColor: colors.primary.dark, borderRadius: borderRadius.xl },
  qrHint: { color: colors.text.white, marginBottom: spacing.md, fontSize: 15, fontWeight: '600' },
  qrContainer: { padding: spacing.md, backgroundColor: '#fff', borderRadius: borderRadius.md },
  
  teamSection: { width: '100%', marginTop: spacing.xl },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  listTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  countBadge: { backgroundColor: colors.primary.medium, paddingHorizontal: 10, paddingVertical: 4, borderRadius: borderRadius.sm },
  countText: { color: '#fff', fontSize: 13, fontWeight: 'bold' },
  assignBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary.green, paddingHorizontal: 16, paddingVertical: 10, borderRadius: borderRadius.full },
  assignBtnText: { color: colors.primary.dark, fontSize: 14, fontWeight: '900' },

  roleAssignGrid: { gap: spacing.sm },
  roleAssignCard: { backgroundColor: colors.primary.dark, borderRadius: borderRadius.md, padding: spacing.md },
  roleAssignHeader: { marginBottom: spacing.sm },
  roleAssignTitle: { color: colors.primary.green, fontSize: 14, fontWeight: 'bold' },
  memberSelectChip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: borderRadius.full, backgroundColor: colors.background.dark },
  memberSelectChipActive: { backgroundColor: colors.primary.green },
  memberSelectText: { color: colors.text.secondary, fontSize: 14, fontWeight: 'bold' },
  memberSelectTextActive: { color: colors.primary.dark, fontWeight: 'bold' },

  pipelineToggleCard: { flexDirection: 'row', backgroundColor: colors.primary.dark, borderRadius: borderRadius.md, padding: spacing.md, alignItems: 'center', marginTop: spacing.sm },
  pipelineToggleTitle: { color: colors.text.white, fontSize: 15, fontWeight: 'bold', marginBottom: 4 },
  pipelineToggleDesc: { color: colors.text.secondary, fontSize: 12, lineHeight: 16 },

  rolesAssignedContainer: { gap: spacing.md, backgroundColor: colors.primary.dark, padding: spacing.md, borderRadius: borderRadius.xl },
  assignedRoleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  assignedRoleUser: { color: colors.primary.green, fontSize: 16, fontWeight: 'bold', flex: 1 },
  assignedRoleUserWorker: { color: '#fff', fontSize: 16, fontWeight: '600', flex: 1 },
  roleBadgeAssigned: { backgroundColor: colors.background.dark, paddingHorizontal: 12, paddingVertical: 6, borderRadius: borderRadius.sm },
  roleBadgeAssignedText: { color: colors.primary.green, fontSize: 13, fontWeight: 'bold' },

  emptyTeam: { padding: spacing.xl, alignItems: 'center', backgroundColor: colors.primary.dark, borderRadius: borderRadius.lg },
  emptyTeamText: { color: colors.text.secondary, fontSize: 15 },

  statusWrapper: { alignItems: 'center', marginVertical: spacing.xl },
  statusPulse: { width: 100, height: 100, borderRadius: 50, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary.dark },
  pulseSuccess: { backgroundColor: colors.primary.dark },
  pulseError: { backgroundColor: colors.primary.dark },
  statusText: { fontSize: 18, fontWeight: '900', marginTop: spacing.lg, letterSpacing: 0.5 },

  infoCard: { flexDirection: 'row', gap: 15, backgroundColor: colors.primary.dark, padding: spacing.lg, borderRadius: borderRadius.xl, width: '100%', alignItems: 'center' },
  infoIconBox: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.background.dark, justifyContent: 'center', alignItems: 'center' },
  infoTitle: { color: '#fff', fontWeight: 'bold', fontSize: 16, marginBottom: 4 },
  infoDesc: { color: colors.text.secondary, fontSize: 14, lineHeight: 20 },

  workerRoleCard: { backgroundColor: colors.primary.dark, padding: spacing.xl, borderRadius: borderRadius.xl, width: '100%', alignItems: 'center' },
  workerRoleTitle: { color: colors.text.white, fontSize: 15, marginBottom: spacing.md, fontWeight: 'bold' },
  workerRoleBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.background.dark, paddingHorizontal: 24, paddingVertical: 14, borderRadius: borderRadius.full, marginBottom: spacing.md },
  workerRoleName: { color: colors.primary.green, fontWeight: '900', fontSize: 18 },
  workerRoleDesc: { color: colors.text.secondary, fontSize: 14, textAlign: 'center', lineHeight: 22 },

  stopButton: { flexDirection: 'row', gap: 10, marginTop: spacing['2xl'], padding: spacing.lg, backgroundColor: colors.status.error, borderRadius: borderRadius.lg, width: '100%', alignItems: 'center', justifyContent: 'center' },
  stopButtonText: { color: '#fff', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1, fontSize: 15 }
});
