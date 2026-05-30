import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, shadows } from '@styles/theme';
import CollabManager from '@modules/collab/CollabManager';
import { useCollabStore } from '../../../../../../store/slices/collabSlice';
import { showAlert, showConfirm } from '@components/Alerts';
import { getLocalIpAddress } from '@utils/networkService';

interface CollabSessionModalProps {
  visible: boolean;
  onClose: () => void;
}

const SECTIONS = [
    { id: 'step-1', name: 'Ubicación' },
    { id: 'step-2', name: 'Identidad' },
    { id: 'step-3', name: 'Mediciones' },
    { id: 'step-4', name: 'Salud' },
    { id: 'step-5', name: 'Riesgos' },
];

const CollabSessionModal: React.FC<CollabSessionModalProps> = ({ visible, onClose }) => {
  const { clients, role, setRole, resetSession, isConnected, setMyName } = useCollabStore();
  const [ip, setIp] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [isScanning, setIsScanning] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  useEffect(() => {
    if (role === 'master' && !ip) {
        const fetchIp = async () => {
            const address = await getLocalIpAddress();
            if (address) {
                setIp(address);
            }
        };
        fetchIp();
    }
  }, [role, ip]);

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
    setRole('master');
    setMyName('Master');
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
        setRole('worker');
        CollabManager.joinSession(config.ip, config.port);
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
        CollabManager.stopSession();
        resetSession();
    }
  };

  const assignEquitably = () => {
    if (clients.length === 0) return;
    
    const assignments: Record<string, string> = {};
    const team = ['Master', ...clients];
    
    SECTIONS.forEach((section, index) => {
        const workerIndex = index % team.length;
        assignments[section.id] = team[workerIndex];
    });

    CollabManager.sendMessage({ type: 'ASSIGN_SECTIONS', data: assignments });
    showAlert({ title: 'Éxito', message: 'Secciones distribuidas equitativamente', variant: 'success' });
  };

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
                    <Text style={styles.title}>Colaboración P2P</Text>
                    {isConnected && <Text style={styles.onlineStatus}>EN LÍNEA</Text>}
                </View>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={15}>
              <MaterialIcons name="close" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.content}>
            {role === 'none' && !isScanning && (
              <View style={styles.selectionGrid}>
                <Text style={styles.introText}>Configura tu equipo para el inventario colaborativo.</Text>
                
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
                    <Text style={styles.cardDesc}>Tú centralizas los datos. Los demás se conectan a ti.</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color="rgba(255,255,255,0.3)" />
                </TouchableOpacity>

                <TouchableOpacity style={styles.card} onPress={startWorker}>
                  <View style={[styles.iconCircle, { backgroundColor: 'rgba(33, 150, 243, 0.1)' }]}>
                    <MaterialIcons name="qr-code-scanner" size={32} color="#2196F3" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Unirse a Sesión (Worker)</Text>
                    <Text style={styles.cardDesc}>Escanea el código QR del Master para colaborar.</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color="rgba(255,255,255,0.3)" />
                </TouchableOpacity>

                <View style={styles.helpInfo}>
                    <MaterialIcons name="info-outline" size={16} color={colors.text.secondary} />
                    <Text style={styles.helpText}>Asegúrate de que todos los dispositivos estén en la misma red WiFi o Hotspot.</Text>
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

            {role === 'master' && (
              <View style={styles.center}>
                {ip && (
                  <View style={styles.qrWrapper}>
                    <Text style={styles.qrHint}>Muestra este código a tu equipo:</Text>
                    <View style={styles.qrContainer}>
                        <QRCode 
                            value={JSON.stringify({ ip, port: CollabManager.getActivePort() })} 
                            size={180} 
                        />
                    </View>
                    <View style={styles.ipBadge}>
                        <MaterialIcons name="lan" size={14} color={colors.primary.green} />
                        <Text style={styles.ipText}>{ip}:{CollabManager.getActivePort()}</Text>
                    </View>
                  </View>
                )}
                
                <View style={styles.teamSection}>
                    <View style={styles.sectionHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={styles.listTitle}>Equipo Conectado</Text>
                            <View style={styles.countBadge}>
                                <Text style={styles.countText}>{clients.length + 1}</Text>
                            </View>
                        </View>
                        <TouchableOpacity style={styles.assignBtn} onPress={assignEquitably}>
                            <MaterialIcons name="auto-fix-high" size={16} color={colors.primary.dark} />
                            <Text style={styles.assignBtnText}>Auto-Repartir</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.clientItemMaster}>
                        <View style={styles.clientInfo}>
                            <View style={styles.avatarMaster}>
                                <MaterialIcons name="stars" size={20} color={colors.primary.dark} />
                            </View>
                            <Text style={styles.clientNameMaster}>Tú (Master)</Text>
                        </View>
                        <View style={styles.statusDotActive} />
                    </View>

                    {clients.map((c: string, i: number) => (
                        <View key={i} style={styles.clientItem}>
                            <View style={styles.clientInfo}>
                                <View style={styles.avatar}>
                                    <MaterialIcons name="person" size={20} color="#fff" />
                                </View>
                                <Text style={styles.clientName}>{c}</Text>
                            </View>
                            <View style={styles.statusDotActive} />
                        </View>
                    ))}

                    {clients.length === 0 && (
                        <View style={styles.emptyTeam}>
                            <Text style={styles.emptyTeamText}>Esperando a que los demás se unan...</Text>
                        </View>
                    )}
                </View>

                <TouchableOpacity style={styles.stopButton} onPress={stop}>
                  <MaterialIcons name="exit-to-app" size={20} color={colors.status.error} />
                  <Text style={styles.stopButtonText}>Cerrar Sesión Master</Text>
                </TouchableOpacity>
              </View>
            )}

            {role === 'worker' && (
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
                            {isConnected ? 'Sincronizado con Master' : 'Reconectando...'}
                        </Text>
                    </View>

                    <View style={styles.infoCard}>
                        <View style={styles.infoIconBox}>
                            <MaterialIcons name="lock" size={20} color={colors.primary.green} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.infoTitle}>Edición Protegida</Text>
                            <Text style={styles.infoDesc}>
                                El Master te asignará secciones. Solo podrás editar lo que tengas asignado para evitar conflictos.
                            </Text>
                        </View>
                    </View>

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
  scanOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.2)' },
  scanBox: { width: '70%', height: '70%', borderWidth: 2, borderColor: '#fff', borderRadius: borderRadius.lg, borderStyle: 'dashed' },
  cancelBtn: { padding: spacing.lg },
  cancelBtnText: { color: colors.text.secondary, fontWeight: 'bold', textDecorationLine: 'underline' },

  center: { alignItems: 'center', width: '100%' },
  qrWrapper: { alignItems: 'center', width: '100%', padding: spacing.xl, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: borderRadius.xl, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  qrHint: { color: colors.text.secondary, marginBottom: spacing.lg, fontSize: 13, fontWeight: '500' },
  qrContainer: { padding: spacing.lg, backgroundColor: '#fff', borderRadius: borderRadius.xl, ...shadows.md },
  ipBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(160, 230, 126, 0.1)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: borderRadius.full, marginTop: spacing.lg },
  ipText: { color: colors.primary.green, fontWeight: 'bold', fontSize: 13, letterSpacing: 0.5 },

  teamSection: { width: '100%', marginTop: spacing['2xl'] },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  listTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  countBadge: { backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: borderRadius.sm },
  countText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  assignBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary.green, paddingHorizontal: 14, paddingVertical: 8, borderRadius: borderRadius.full, ...shadows.sm },
  assignBtnText: { color: colors.primary.dark, fontSize: 13, fontWeight: '900' },

  clientItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  clientItemMaster: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, backgroundColor: 'rgba(160, 230, 126, 0.05)', borderRadius: borderRadius.lg, marginBottom: 4 },
  clientInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center', alignItems: 'center' },
  avatarMaster: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary.green, justifyContent: 'center', alignItems: 'center' },
  clientName: { color: '#fff', fontSize: 15, fontWeight: '500' },
  clientNameMaster: { color: colors.primary.green, fontSize: 15, fontWeight: 'bold' },
  statusDotActive: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary.green, ...shadows.sm },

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

  stopButton: { flexDirection: 'row', gap: 10, marginTop: spacing['3xl'], padding: spacing.lg, backgroundColor: 'rgba(244, 67, 54, 0.05)', borderRadius: borderRadius.xl, width: '100%', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(244, 67, 54, 0.2)' },
  stopButtonText: { color: colors.status.error, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1, fontSize: 13 }
});
