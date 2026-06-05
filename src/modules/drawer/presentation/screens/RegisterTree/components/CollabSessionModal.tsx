import React, { useState, useEffect, useRef } from 'react';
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
    setSessionActive, applyRoleLocks, setPeers, pipelineMode, setRolesAssigned
  } = useCollabStore();
  
  const [ip, setIp] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [isScanning, setIsScanning] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [pipelineDraft, setPipelineDraft] = useState(pipelineMode);
  const [showQR, setShowQR] = useState(false);

  // Role assignment state for master
  const [draftRoles, setDraftRoles] = useState<Record<'dasometrico' | 'fitosanitario', string | null>>({
    dasometrico: null,
    fitosanitario: null,
  });
  const [countdown, setCountdown] = useState<number | null>(null);

  const isWorkerReady = networkRole === 'worker' && rolesAssigned && specializedRole !== null;
  const isMasterReady = networkRole === 'master' && rolesAssigned;
  const isReady = isWorkerReady || isMasterReady;

  const prevReady = useRef(false);

  useEffect(() => {
    if (!prevReady.current && isReady && sessionActive) {
      setCountdown(5);
    }
    prevReady.current = isReady;
  }, [isReady, sessionActive, visible]);

  useEffect(() => {
    if (countdown !== null && countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    } else if (countdown === 0) {
      onClose();
      setCountdown(null);
    }
  }, [countdown, onClose]);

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
          const roleKey = k as 'dasometrico' | 'fitosanitario';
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

  const assignRole = (roleKey: 'dasometrico' | 'fitosanitario', memberId: string | null) => {
    setDraftRoles(prev => ({ ...prev, [roleKey]: memberId }));
  };

  const confirmRoles = () => {
    if (!draftRoles.dasometrico || !draftRoles.fitosanitario) {
      showAlert({ title: 'Error', message: 'Debes asignar los roles Dasométrico y Fitosanitario antes de confirmar.', variant: 'warning' });
      return;
    }

    const finalRoles: Record<NonNullable<SpecializedRole>, string> = {
      georreferencial: 'master',
      dasometrico: draftRoles.dasometrico,
      fitosanitario: draftRoles.fitosanitario,
    };

    const assignedIds = Object.values(finalRoles);
    const unassignedPeers = peers.filter(p => !assignedIds.includes(p.id));

    if (unassignedPeers.length > 0) {
      const names = unassignedPeers.map(p => p.name).join(', ');
      showAlert({ 
        title: 'Roles Incompletos', 
        message: `Los siguientes colaboradores no tienen ninguna tarea asignada: ${names}. Todos deben participar.`, 
        variant: 'error' 
      });
      return;
    }

    const roleLocks: Record<string, any> = {};
    const updatedPeers = peers.map(p => ({ ...p, specializedRole: null as SpecializedRole }));
    
    const allMembersListLocal = [{ id: 'master', name: myName || 'Líder' }, ...peers.map(p => ({ id: p.id, name: p.name }))];

    Object.entries(finalRoles).forEach(([role, memberId]) => {
      const r = role as NonNullable<SpecializedRole>;
      const memberName = allMembersListLocal.find(m => m.id === memberId)?.name || memberId;
      
      ROLE_STEP_MAP[r].forEach((stepIdx: number) => {
        roleLocks[`step-${stepIdx}`] = { lockedBy: memberName, role: r };
      });

      if (memberId !== 'master') {
        const peerToUpdate = updatedPeers.find(p => p.id === memberId);
        if (peerToUpdate) peerToUpdate.specializedRole = r;
      }
    });

    useCollabStore.getState().setSpecializedRole('georreferencial');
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
            <View style={[styles.headerTitleRow, { flex: 1, marginRight: 8 }]}>
                <MaterialIcons 
                    name={isConnected ? "cloud-done" : "groups"} 
                    size={24} 
                    color={isConnected ? colors.primary.green : "#fff"} 
                />
                <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>Inventario Colab.</Text>
                    {isConnected && <Text style={styles.onlineStatus}>EN LÍNEA</Text>}
                </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {networkRole === 'master' && !rolesAssigned && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.1)', paddingLeft: 8, paddingRight: 4, paddingVertical: 2, borderRadius: 16 }}>
                        <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>PIPELINE</Text>
                        <Switch 
                            value={pipelineDraft} 
                            onValueChange={setPipelineDraft} 
                            trackColor={{ false: 'rgba(255,255,255,0.3)', true: colors.primary.green }}
                            thumbColor={colors.primary.white}
                        />
                    </View>
                )}
                <TouchableOpacity onPress={onClose} hitSlop={15} style={{ marginLeft: 4 }}>
                  <MaterialIcons name="close" size={24} color={colors.primary.white} />
                </TouchableOpacity>
            </View>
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
                    </View>

                    {rolesAssigned ? (
                        // VISTA DE ROLES ASIGNADOS (Panel de Control del Líder)
                        <View style={{ width: '100%' }}>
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
                                        <MaterialIcons name={p.isConnected ? "person" : "person-off"} size={20} color={p.isConnected ? "#fff" : colors.status.error} />
                                        <Text style={[styles.assignedRoleUserWorker, !p.isConnected && { color: colors.status.error }]}>
                                            {p.name} {!p.isConnected && "(Desconectado)"}
                                        </Text>
                                        <View style={[styles.roleBadgeAssigned, !p.isConnected && { backgroundColor: 'rgba(255,0,0,0.1)' }]}>
                                            <Text style={[styles.roleBadgeAssignedText, !p.isConnected && { color: colors.status.error }]}>{roleDisplayName(p.specializedRole)}</Text>
                                        </View>
                                        {!p.isConnected && networkRole === 'master' && (
                                            <TouchableOpacity 
                                                style={{ marginLeft: 8, padding: 4 }} 
                                                onPress={() => {
                                                    useCollabStore.getState().removePeerCompletely(p.id);
                                                    CollabManager.sendMessage({ type: 'PEER_LIST', data: { peers: useCollabStore.getState().peers } });
                                                }}
                                            >
                                                <MaterialIcons name="delete-outline" size={20} color={colors.status.error} />
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                ))}
                            </View>

                            {countdown !== null ? (
                                <Text style={[styles.countdownText, { textAlign: 'center', marginTop: 16 }]}>La pantalla se cerrará en {countdown} segundos...</Text>
                            ) : (
                                <View style={styles.controlPanel}>
                                    <Text style={styles.controlPanelTitle}>Acciones Rápidas</Text>
                                    
                                    {showQR && ip ? (
                                        <View style={styles.qrWrapper}>
                                            <Text style={styles.qrHint}>Escanea para reconectar:</Text>
                                            <View style={styles.qrContainer}>
                                                <QRCode value={JSON.stringify({ ip, port: CollabManager.getActivePort() })} size={120} />
                                            </View>
                                            <TouchableOpacity onPress={() => setShowQR(false)} style={styles.hideQrBtn}>
                                                <Text style={styles.hideQrText}>Ocultar Código QR</Text>
                                            </TouchableOpacity>
                                        </View>
                                    ) : (
                                        <TouchableOpacity 
                                            onPress={() => setShowQR(true)} 
                                            style={styles.actionButton}
                                        >
                                            <MaterialIcons name="qr-code-2" size={18} color={colors.primary.white} />
                                            <Text style={styles.actionButtonText}>Mostrar QR de Conexión</Text>
                                        </TouchableOpacity>
                                    )}

                                    <TouchableOpacity 
                                        onPress={() => setRolesAssigned(false)} 
                                        style={[styles.actionButton, styles.actionButtonOutline]}
                                    >
                                        <MaterialIcons name="edit" size={18} color={colors.primary.dark} />
                                        <Text style={[styles.actionButtonText, { color: colors.primary.dark }]}>Reasignar Tareas</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>
                    ) : (
                        // VISTA DE ASIGNACIÓN (ESTÁNDAR COMPACTA)
                        <View style={styles.rolesContainer}>
                            
                            {/* Tarjeta: Líder */}
                            <View style={[styles.roleCard, styles.roleCardLeader]}>
                                <View style={styles.roleHeader}>
                                    <View style={styles.roleIconWrapperLeader}>
                                        <MaterialIcons name="map" size={20} color={colors.primary.white} />
                                    </View>
                                    <View style={styles.roleInfo}>
                                        <Text style={styles.roleTitleLeader}>{ROLE_DISPLAY_NAMES['georreferencial']}</Text>
                                        <Text style={styles.roleSubtitleLeader}>Líder / Georreferenciador</Text>
                                    </View>
                                    <View style={styles.statusLocked}>
                                        <MaterialIcons name="lock" size={14} color={colors.primary.dark} />
                                        <Text style={styles.statusLockedText}>Tú (Fijo)</Text>
                                    </View>
                                </View>
                            </View>

                            {/* Tarjetas Dinámicas */}
                            {(['dasometrico', 'fitosanitario'] as const).map((roleKey) => (
                                <View key={roleKey} style={styles.roleCard}>
                                    <View style={styles.roleHeader}>
                                        <View style={styles.roleIconWrapper}>
                                            <MaterialIcons 
                                                name={roleKey === 'dasometrico' ? 'straighten' : 'eco'} 
                                                size={18} 
                                                color={colors.primary.dark} 
                                            />
                                        </View>
                                        <View style={styles.roleInfo}>
                                            <Text style={styles.roleTitle}>{ROLE_DISPLAY_NAMES[roleKey]}</Text>
                                        </View>
                                    </View>

                                    {/* Trabajadores en flexWrap */}
                                    <View style={styles.workerGrid}>
                                        {allMembersList.map(member => {
                                            const isSelected = draftRoles[roleKey] === member.id;
                                            return (
                                                <TouchableOpacity 
                                                    key={member.id} 
                                                    style={[styles.workerChip, isSelected && styles.workerChipActive]}
                                                    onPress={() => assignRole(roleKey, isSelected ? null : member.id)}
                                                    activeOpacity={0.7}
                                                >
                                                    <View style={[styles.workerAvatar, isSelected && styles.workerAvatarActive]}>
                                                        <MaterialIcons name="person" size={14} color={isSelected ? colors.primary.white : colors.text.medium} />
                                                    </View>
                                                    <Text style={[styles.workerName, isSelected && styles.workerNameActive]} numberOfLines={1}>
                                                        {member.name}
                                                    </Text>
                                                </TouchableOpacity>
                                            )
                                        })}
                                    </View>
                                </View>
                            ))}
                        </View>
                    )}

                    {peers.length === 0 && !rolesAssigned && (
                        <View style={styles.emptyTeam}>
                            <Text style={styles.emptyTeamText}>Esperando a que se unan los colaboradores...</Text>
                        </View>
                    )}
                </View>

                <View style={styles.masterActionsRow}>
                    <TouchableOpacity style={[styles.stopButton, { flex: 1, marginTop: 0 }]} onPress={stop}>
                      <MaterialIcons name="exit-to-app" size={20} color={colors.status.errorDark} />
                      <Text style={styles.stopButtonText}>Finalizar</Text>
                    </TouchableOpacity>

                    {!rolesAssigned && peers.length > 0 && (
                        <TouchableOpacity style={[styles.assignBtn, { flex: 1, justifyContent: 'center', paddingVertical: 12 }]} onPress={confirmRoles}>
                            <MaterialIcons name="check-circle" size={18} color={colors.primary.dark} />
                            <Text style={[styles.assignBtnText, { fontSize: 14 }]}>Asignar Roles</Text>
                        </TouchableOpacity>
                    )}
                </View>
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

                    {isWorkerReady ? (
                        <View style={styles.workerRoleCard}>
                            <Text style={styles.workerRoleTitle}>Tu Tarea Asignada:</Text>
                            <View style={styles.workerRoleBadge}>
                                <MaterialIcons name="assignment-ind" size={24} color={colors.status.successDark} />
                                <Text style={styles.workerRoleName}>{roleDisplayName(specializedRole)}</Text>
                            </View>
                            <Text style={styles.workerRoleDesc}>
                                El Líder del grupo te ha asignado esta tarea. Las secciones correspondientes están listas para ti.
                            </Text>
                            {countdown !== null && (
                                <Text style={styles.countdownText}>La pantalla se cerrará en {countdown} segundos...</Text>
                            )}
                        </View>
                    ) : (
                        <View style={styles.infoCard}>
                            <View style={styles.infoIconBox}>
                                <ActivityIndicator size="small" color={colors.status.successDark} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.infoTitle}>Esperando rol...</Text>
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
  overlay: { flex: 1, backgroundColor: colors.secondary.mediumOverlay, justifyContent: 'center', padding: spacing.md },
  container: { backgroundColor: colors.primary.white, borderRadius: borderRadius.xl, overflow: 'hidden', maxHeight: '85%', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 8 },
  
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, backgroundColor: colors.primary.dark },
  headerConnected: { borderBottomWidth: 2, borderBottomColor: colors.primary.green },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 17, color: colors.primary.white, fontWeight: '800', letterSpacing: 0.3 },
  onlineStatus: { fontSize: 10, color: colors.primary.green, fontWeight: '900', letterSpacing: 1 },
  
  content: { padding: spacing.md, backgroundColor: colors.primary.white },
  introText: { color: colors.text.medium, marginBottom: spacing.md, textAlign: 'center', fontSize: 13, lineHeight: 18 },
  selectionGrid: { gap: spacing.sm },
  
  card: { flexDirection: 'row', backgroundColor: '#fdfdfd', padding: spacing.md, borderRadius: borderRadius.lg, alignItems: 'center', gap: 12, borderWidth: 1, borderColor: '#e6e6e6' },
  iconCircle: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary.white, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2 },
  cardTitle: { color: colors.primary.dark, fontWeight: '800', fontSize: 15 },
  cardDesc: { color: colors.text.medium, fontSize: 12, marginTop: 2, lineHeight: 16 },
  
  helpInfo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.md, paddingHorizontal: spacing.sm },
  helpText: { color: colors.text.medium, fontSize: 12, flex: 1 },

  scannerWrapper: { alignItems: 'center', gap: spacing.md },
  scannerHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.sm },
  subtitle: { color: colors.primary.dark, fontSize: 16, fontWeight: '800' },
  cameraContainer: { width: '80%', aspectRatio: 1, borderRadius: borderRadius.lg, overflow: 'hidden', backgroundColor: '#000' },
  camera: { flex: 1 },
  scanOverlay: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center' },
  scanBox: { width: '65%', height: '65%', borderWidth: 2, borderColor: colors.primary.green, borderRadius: borderRadius.md },
  cancelBtn: { padding: spacing.md, backgroundColor: '#f5f5f5', borderRadius: borderRadius.md, width: '80%', alignItems: 'center', borderWidth: 1, borderColor: '#e0e0e0', marginTop: spacing.sm },
  cancelBtnText: { color: colors.text.dark, fontWeight: 'bold', fontSize: 14 },

  center: { alignItems: 'center', width: '100%' },
  qrWrapper: { alignItems: 'center', width: '100%', padding: spacing.md, backgroundColor: '#fafafa', borderRadius: borderRadius.lg, borderWidth: 1, borderColor: '#eee' },
  qrHint: { color: colors.primary.dark, marginBottom: spacing.sm, fontSize: 14, fontWeight: '700' },
  qrContainer: { padding: spacing.sm, backgroundColor: '#fff', borderRadius: borderRadius.md, elevation: 2 },
  
  teamSection: { width: '100%', marginTop: spacing.md },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  listTitle: { color: colors.primary.dark, fontSize: 15, fontWeight: '900' },
  countBadge: { backgroundColor: colors.primary.light, paddingHorizontal: 8, paddingVertical: 2, borderRadius: borderRadius.sm },
  countText: { color: colors.primary.white, fontSize: 11, fontWeight: 'bold' },
  assignBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primary.green, paddingHorizontal: 12, paddingVertical: 8, borderRadius: borderRadius.md },
  assignBtnText: { color: colors.primary.dark, fontSize: 13, fontWeight: '900' },

  roleAssignGrid: { gap: spacing.xs },
  roleAssignCard: { backgroundColor: '#fcfcfc', borderRadius: borderRadius.md, padding: 10, borderWidth: 1, borderColor: '#e6e6e6' },
  roleAssignHeader: { marginBottom: 6 },
  roleAssignTitle: { color: colors.primary.dark, fontSize: 13, fontWeight: '800' },
  memberSelectChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: borderRadius.full, backgroundColor: '#f0f0f0', borderWidth: 1, borderColor: 'transparent' },
  memberSelectChipActive: { backgroundColor: colors.primary.green, borderColor: colors.status.successDark },
  memberSelectText: { color: colors.text.medium, fontSize: 12, fontWeight: 'bold' },
  memberSelectTextActive: { color: colors.primary.dark, fontWeight: '900' },

  pipelineToggleCard: { flexDirection: 'row', backgroundColor: '#f9f9f9', borderRadius: borderRadius.md, padding: 10, alignItems: 'center', marginTop: spacing.sm, borderWidth: 1, borderColor: '#eee' },
  pipelineToggleTitle: { color: colors.primary.dark, fontSize: 13, fontWeight: 'bold', marginBottom: 2 },
  pipelineToggleDesc: { color: colors.text.medium, fontSize: 11, lineHeight: 14 },

  rolesAssignedContainer: { gap: spacing.sm, backgroundColor: '#fafafa', padding: spacing.md, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: '#eee' },
  assignedRoleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  assignedRoleUser: { color: colors.primary.dark, fontSize: 14, fontWeight: '900', flex: 1 },
  assignedRoleUserWorker: { color: colors.text.dark, fontSize: 14, fontWeight: '700', flex: 1 },
  roleBadgeAssigned: { backgroundColor: colors.primary.light, paddingHorizontal: 10, paddingVertical: 4, borderRadius: borderRadius.sm },
  roleBadgeAssignedText: { color: colors.primary.white, fontSize: 11, fontWeight: 'bold' },

  emptyTeam: { padding: spacing.md, alignItems: 'center', backgroundColor: '#f9f9f9', borderRadius: borderRadius.md, borderWidth: 1, borderColor: '#eee' },
  emptyTeamText: { color: colors.text.medium, fontSize: 13 },

  statusWrapper: { alignItems: 'center', marginVertical: spacing.md },
  statusPulse: { width: 70, height: 70, borderRadius: 35, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f0f0f0' },
  pulseSuccess: { backgroundColor: '#e8f5e9' },
  pulseError: { backgroundColor: '#ffebee' },
  statusText: { fontSize: 15, fontWeight: '900', marginTop: spacing.sm, letterSpacing: 0.5 },

  infoCard: { flexDirection: 'row', gap: 12, backgroundColor: '#fcfcfc', padding: spacing.md, borderRadius: borderRadius.lg, width: '100%', alignItems: 'center', borderWidth: 1, borderColor: '#e6e6e6' },
  infoIconBox: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#e8f5e9', justifyContent: 'center', alignItems: 'center' },
  infoTitle: { color: colors.primary.dark, fontWeight: '900', fontSize: 14, marginBottom: 2 },
  infoDesc: { color: colors.text.medium, fontSize: 12, lineHeight: 16 },

  workerRoleCard: { backgroundColor: '#fafafa', padding: spacing.lg, borderRadius: borderRadius.lg, width: '100%', alignItems: 'center', borderWidth: 1, borderColor: '#e6e6e6' },
  workerRoleTitle: { color: colors.primary.dark, fontSize: 14, marginBottom: spacing.sm, fontWeight: '800' },
  workerRoleBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary.green, paddingHorizontal: 16, paddingVertical: 10, borderRadius: borderRadius.full, marginBottom: spacing.sm },
  workerRoleName: { color: colors.primary.dark, fontWeight: '900', fontSize: 15 },
  workerRoleDesc: { color: colors.text.medium, fontSize: 12, textAlign: 'center', lineHeight: 18 },
  countdownText: { color: colors.status.errorDark, fontWeight: '900', marginTop: 10, fontSize: 13 },

  masterActionsRow: { flexDirection: 'row', gap: 12, marginTop: spacing.xl, width: '100%' },
  stopButton: { flexDirection: 'row', gap: 8, marginTop: spacing.xl, padding: 12, backgroundColor: '#FFF0F0', borderRadius: borderRadius.md, width: '100%', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FFD6D6' },
  stopButtonText: { color: colors.status.errorDark, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, fontSize: 13 },

  controlPanel: { marginTop: spacing.lg, width: '100%', backgroundColor: '#f5f5f5', padding: spacing.md, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: '#e0e0e0', gap: spacing.sm },
  controlPanelTitle: { color: colors.text.dark, fontSize: 14, fontWeight: '900', marginBottom: 4 },
  actionButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.primary.dark, paddingVertical: 10, borderRadius: borderRadius.md },
  actionButtonOutline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.primary.dark },
  actionButtonText: { color: colors.primary.white, fontSize: 13, fontWeight: 'bold' },
  hideQrBtn: { marginTop: spacing.sm, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: '#e6e6e6', borderRadius: borderRadius.sm },
  hideQrText: { color: colors.text.dark, fontSize: 12, fontWeight: 'bold' },

  // --- Standard Roles Styles ---
  rolesContainer: { width: '100%', gap: 10, paddingVertical: spacing.sm },
  
  roleCard: { backgroundColor: '#fff', borderRadius: borderRadius.lg, padding: 12, borderWidth: 1, borderColor: '#e0e0e0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
  roleCardLeader: { backgroundColor: colors.primary.dark, borderColor: colors.primary.dark },
  
  roleHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  roleIconWrapperLeader: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center' },
  roleIconWrapper: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#f5f7fa', justifyContent: 'center', alignItems: 'center' },
  roleInfo: { flex: 1, justifyContent: 'center' },
  roleTitleLeader: { color: colors.primary.white, fontSize: 14, fontWeight: '800' },
  roleSubtitleLeader: { color: 'rgba(255,255,255,0.7)', fontSize: 11, marginTop: 2 },
  roleTitle: { color: colors.primary.dark, fontSize: 14, fontWeight: '800' },
  
  statusLocked: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary.green, paddingHorizontal: 8, paddingVertical: 4, borderRadius: borderRadius.sm, gap: 4 },
  statusLockedText: { color: colors.text.dark, fontSize: 11, fontWeight: '800' },
  
  workerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f0f0f0' },
  workerChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fafafa', borderWidth: 1, borderColor: '#e6e6e6', borderRadius: borderRadius.full, paddingVertical: 4, paddingHorizontal: 8 },
  workerChipActive: { backgroundColor: '#e8f5e9', borderColor: colors.primary.green, borderWidth: 1, elevation: 1 },
  workerAvatar: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#e0e0e0', justifyContent: 'center', alignItems: 'center', marginRight: 6 },
  workerAvatarActive: { backgroundColor: colors.primary.green },
  workerName: { fontSize: 11, color: colors.text.medium, fontWeight: '600' },
  workerNameActive: { color: colors.primary.dark, fontWeight: '800' }
});
