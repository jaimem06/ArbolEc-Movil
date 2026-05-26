import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Network from 'expo-network';
import { NetworkInfo } from 'react-native-network-info';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, globalTextStyles, shadows } from '@styles/theme';
import CollabManager from '@modules/collab/CollabManager';
import { useCollabStore } from '../../../../../../store/slices/collabSlice';
import { showAlert, showConfirm } from '@components/Alerts';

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
  const { clients, role, setRole, resetSession, isConnected, locks, setMyName } = useCollabStore();
  const [ip, setIp] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    if (role === 'master' && !ip) {
        const fetchIp = async () => {
            try {
                // NetworkInfo requires a native rebuild to work. 
                // We use it as primary for Hotspot support, falling back to Expo Network.
                let ipv4 = null;
                if (NetworkInfo && typeof NetworkInfo.getIPV4Address === 'function') {
                    console.log('[Collab] Attempting to get IPv4 from NetworkInfo...');
                    ipv4 = await NetworkInfo.getIPV4Address();
                }
                
                if (ipv4 && ipv4 !== '0.0.0.0') {
                    console.log('[Collab] NetworkInfo IPv4:', ipv4);
                    setIp(ipv4);
                } else {
                    console.log('[Collab] NetworkInfo failed or returned 0.0.0.0, falling back to Expo Network');
                    const address = await Network.getIpAddressAsync();
                    setIp(address);
                }
            } catch (e) {
                console.error('[Collab] Error calling NetworkInfo.getIPV4Address:', e);
                const address = await Network.getIpAddressAsync();
                setIp(address);
            }
        };
        fetchIp();
    }
  }, [role]);

  const startMaster = async () => {
    let address = null;
    
    try {
        if (NetworkInfo && typeof NetworkInfo.getIPV4Address === 'function') {
            address = await NetworkInfo.getIPV4Address();
        }
    } catch (err) {
        console.error('[Collab] NetworkInfo native call failed:', err);
    }
    
    if (!address || address === '0.0.0.0') {
        try {
            address = await Network.getIpAddressAsync();
        } catch (err) {
            console.error('[Collab] Error fetching IP from Expo:', err);
        }
    }

    if (!address || address === '0.0.0.0') {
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
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
                <MaterialIcons name="groups" size={24} color={colors.primary.green} />
                <Text style={styles.title}>Colaboración P2P</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={15}>
              <MaterialIcons name="close" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.content}>
            {role === 'none' && !isScanning && (
              <View style={styles.selectionGrid}>
                <Text style={styles.introText}>Elige tu rol para iniciar el inventario en equipo.</Text>
                
                <TouchableOpacity style={styles.card} onPress={startMaster}>
                  <View style={styles.iconCircle}>
                    <MaterialIcons name="wifi-tethering" size={32} color={colors.primary.green} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Crear Sesión (Master)</Text>
                    <Text style={styles.cardDesc}>Tú tendrás el control de los datos y el guardado final.</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity style={styles.card} onPress={startWorker}>
                  <View style={styles.iconCircle}>
                    <MaterialIcons name="qr-code-scanner" size={32} color={colors.primary.green} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Unirse a Sesión (Worker)</Text>
                    <Text style={styles.cardDesc}>Escanea el código de un Master para colaborar.</Text>
                  </View>
                </TouchableOpacity>
              </View>
            )}

            {isScanning && (
                <View style={styles.scannerWrapper}>
                    <Text style={styles.subtitle}>Escaneando Master...</Text>
                    <View style={styles.cameraContainer}>
                        <CameraView
                            style={styles.camera}
                            onBarcodeScanned={handleBarCodeScanned}
                        />
                    </View>
                    <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsScanning(false)}>
                        <Text style={styles.cancelBtnText}>Cancelar</Text>
                    </TouchableOpacity>
                </View>
            )}

            {role === 'master' && (
              <View style={styles.center}>
                {ip && (
                  <View style={styles.qrWrapper}>
                    <Text style={styles.qrHint}>Tu equipo debe escanear esto:</Text>
                    <View style={styles.qrContainer}>
                        <QRCode 
                            value={JSON.stringify({ ip, port: CollabManager.getActivePort() })} 
                            size={180} 
                        />
                    </View>
                    <Text style={styles.ipText}>IP: {ip} | PUERTO: {CollabManager.getActivePort()}</Text>
                  </View>
                )}
                
                <View style={styles.teamSection}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.listTitle}>Equipo Conectado ({clients.length + 1})</Text>
                        <TouchableOpacity style={styles.assignBtn} onPress={assignEquitably}>
                            <MaterialIcons name="auto-fix-high" size={16} color="#fff" />
                            <Text style={styles.assignBtnText}>Repartir Secciones</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.clientItem}>
                        <MaterialIcons name="stars" size={18} color={colors.status.warning} />
                        <Text style={[styles.clientName, { color: colors.primary.green }]}>Tú (Master)</Text>
                    </View>

                    {clients.map((c: string, i: number) => (
                        <View key={i} style={styles.clientItem}>
                            <MaterialIcons name="person-outline" size={18} color="#fff" />
                            <Text style={styles.clientName}>{c}</Text>
                        </View>
                    ))}
                </View>

                <TouchableOpacity style={styles.stopButton} onPress={stop}>
                  <Text style={styles.stopButtonText}>Cerrar Sesión Colaborativa</Text>
                </TouchableOpacity>
              </View>
            )}

            {role === 'worker' && (
                <View style={styles.center}>
                    <View style={styles.statusBadge}>
                        <MaterialIcons 
                            name={isConnected ? "cloud-done" : "cloud-off"} 
                            size={40} 
                            color={isConnected ? colors.primary.green : colors.status.error} 
                        />
                        <Text style={styles.statusText}>
                            {isConnected ? 'Vinculado al Master' : 'Buscando Master...'}
                        </Text>
                    </View>

                    <View style={styles.infoCard}>
                        <Text style={styles.infoTitle}>Instrucciones:</Text>
                        <Text style={styles.infoDesc}>
                            Espera a que el Master te asigne una sección. Solo podrás editar los campos de las tareas que tengas asignadas.
                        </Text>
                    </View>

                    <TouchableOpacity style={styles.stopButton} onPress={stop}>
                        <Text style={styles.stopButtonText}>Abandonar Sesión</Text>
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
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: spacing.md },
  container: { backgroundColor: '#15212b', borderRadius: borderRadius.xl, overflow: 'hidden', maxHeight: '90%', ...shadows.lg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.lg, backgroundColor: 'rgba(255,255,255,0.03)' },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 18, color: '#fff', fontWeight: '800', letterSpacing: 0.5 },
  content: { padding: spacing.lg },
  introText: { color: colors.text.secondary, marginBottom: spacing.xl, textAlign: 'center' },
  selectionGrid: { gap: spacing.md },
  card: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.05)', padding: spacing.lg, borderRadius: borderRadius.lg, alignItems: 'center', gap: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  iconCircle: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(160, 230, 126, 0.1)', justifyContent: 'center', alignItems: 'center' },
  cardTitle: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  cardDesc: { color: colors.text.secondary, fontSize: 12, marginTop: 2 },
  center: { alignItems: 'center' },
  subtitle: { color: '#fff', marginBottom: spacing.md, fontSize: 16, fontWeight: 'bold' },
  qrWrapper: { alignItems: 'center', width: '100%', padding: spacing.lg, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: borderRadius.lg },
  qrHint: { color: colors.text.secondary, marginBottom: spacing.md, fontSize: 13 },
  qrContainer: { padding: spacing.md, backgroundColor: '#fff', borderRadius: borderRadius.md, ...shadows.md },
  ipText: { color: colors.primary.green, marginTop: spacing.md, fontWeight: '800', fontSize: 12 },
  teamSection: { width: '100%', marginTop: spacing.xl },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  listTitle: { color: '#fff', fontSize: 15, fontWeight: '800' },
  assignBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.primary.green, paddingHorizontal: 12, paddingVertical: 6, borderRadius: borderRadius.full },
  assignBtnText: { color: colors.primary.dark, fontSize: 12, fontWeight: 'bold' },
  clientItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  clientName: { color: '#fff', fontSize: 14, fontWeight: '500' },
  statusBadge: { alignItems: 'center', padding: spacing.xl },
  statusText: { color: '#fff', marginTop: spacing.md, fontWeight: 'bold', fontSize: 16 },
  infoCard: { backgroundColor: 'rgba(160, 230, 126, 0.05)', padding: spacing.lg, borderRadius: borderRadius.lg, width: '100%', borderWidth: 1, borderColor: 'rgba(160, 230, 126, 0.2)' },
  infoTitle: { color: colors.primary.green, fontWeight: 'bold', marginBottom: 5 },
  infoDesc: { color: colors.text.secondary, fontSize: 13, lineHeight: 18 },
  stopButton: { marginTop: spacing['2xl'], padding: spacing.lg, backgroundColor: 'rgba(244, 67, 54, 0.1)', borderRadius: borderRadius.lg, width: '100%', alignItems: 'center', borderWidth: 1, borderColor: colors.status.error },
  stopButtonText: { color: colors.status.error, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 },
  scannerWrapper: { alignItems: 'center' },
  cameraContainer: { width: '100%', height: 300, borderRadius: borderRadius.xl, overflow: 'hidden', borderWidth: 2, borderColor: colors.primary.green },
  camera: { flex: 1 },
  cancelBtn: { marginTop: spacing.lg, padding: spacing.md },
  cancelBtnText: { color: colors.text.secondary, fontWeight: 'bold' }
});
