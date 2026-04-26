import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Network from 'expo-network';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, globalTextStyles } from '@styles/theme';
import CollabManager from '@modules/collab/CollabManager';
import { useCollabStore } from '../../../../../../store/slices/collabSlice';

interface CollabSessionModalProps {
  visible: boolean;
  onClose: () => void;
}

const CollabSessionModal: React.FC<CollabSessionModalProps> = ({ visible, onClose }) => {
  const { clients, setRole, resetSession } = useCollabStore();
  const [mode, setStep] = useState<'selection' | 'master' | 'worker'>('selection');
  const [ip, setIp] = useState<string | null>(null);
  const [, requestPermission] = useCameraPermissions();

  const startMaster = async () => {
    const address = await Network.getIpAddressAsync();
    setIp(address);
    setRole('master');
    CollabManager.startMasterSession();
    setStep('master');
  };

  const startWorker = async () => {
    const { status } = await requestPermission();
    if (status === 'granted') {
      setRole('worker');
      setStep('worker');
    }
  };

  const handleBarCodeScanned = ({ data }: { data: string }) => {
    try {
      const config = JSON.parse(data);
      if (config.ip && config.port) {
        CollabManager.joinSession(config.ip, config.port);
        onClose();
      }
    } catch (e) {
      console.error('Invalid QR Code');
    }
  };

  const stop = () => {
    CollabManager.stopSession();
    resetSession();
    setStep('selection');
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>Sesión Colaborativa</Text>
            <TouchableOpacity onPress={onClose}>
              <MaterialIcons name="close" size={24} color={colors.text.primary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.content}>
            {mode === 'selection' && (
              <View style={styles.selectionGrid}>
                <TouchableOpacity style={styles.card} onPress={startMaster}>
                  <MaterialIcons name="wifi-tethering" size={40} color={colors.primary.green} />
                  <Text style={styles.cardTitle}>Ser Master</Text>
                  <Text style={styles.cardDesc}>Crea una sesión y deja que otros se unan.</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.card} onPress={startWorker}>
                  <MaterialIcons name="qr-code-scanner" size={40} color={colors.primary.green} />
                  <Text style={styles.cardTitle}>Ser Worker</Text>
                  <Text style={styles.cardDesc}>Escanea el QR del Master para unirte.</Text>
                </TouchableOpacity>
              </View>
            )}

            {mode === 'master' && (
              <View style={styles.center}>
                <Text style={styles.subtitle}>Comparte este QR con tu equipo</Text>
                {ip && (
                  <View style={styles.qrContainer}>
                    <QRCode value={JSON.stringify({ ip, port: 8888 })} size={200} />
                  </View>
                )}
                <Text style={styles.ipText}>IP: {ip}</Text>
                
                <View style={styles.clientList}>
                  <Text style={styles.listTitle}>Workers Conectados ({clients.length})</Text>
                  {clients.map((c: string, i: number) => (
                    <View key={i} style={styles.clientItem}>
                      <MaterialIcons name="person" size={16} color={colors.primary.green} />
                      <Text style={styles.clientName}>{c}</Text>
                    </View>
                  ))}
                </View>

                <TouchableOpacity style={styles.stopButton} onPress={stop}>
                  <Text style={styles.stopButtonText}>Finalizar Sesión</Text>
                </TouchableOpacity>
              </View>
            )}

            {mode === 'worker' && (
              <View style={styles.cameraContainer}>
                <CameraView
                  style={styles.camera}
                  onBarcodeScanned={handleBarCodeScanned}
                />
                <Text style={styles.cameraHint}>Enfoca el código QR del Master</Text>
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
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.lg },
  container: { backgroundColor: colors.primary.dark, borderRadius: borderRadius.lg, overflow: 'hidden', maxHeight: '80%' },
  header: { flexDirection: 'row', justifyContent: 'space-between', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)' },
  title: { ...globalTextStyles.bodyLarge, color: '#fff', fontWeight: 'bold' },
  content: { padding: spacing.lg },
  selectionGrid: { gap: spacing.md },
  card: { backgroundColor: 'rgba(255,255,255,0.05)', padding: spacing.lg, borderRadius: borderRadius.md, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(160,230,126,0.2)' },
  cardTitle: { color: '#fff', fontWeight: 'bold', marginTop: spacing.sm },
  cardDesc: { color: colors.text.secondary, textAlign: 'center', fontSize: 12, marginTop: 4 },
  center: { alignItems: 'center' },
  subtitle: { color: '#fff', marginBottom: spacing.md },
  qrContainer: { padding: spacing.md, backgroundColor: '#fff', borderRadius: borderRadius.md },
  ipText: { color: colors.primary.green, marginTop: spacing.md, fontWeight: 'bold' },
  clientList: { width: '100%', marginTop: spacing.xl },
  listTitle: { color: '#fff', fontSize: 14, fontWeight: '600', marginBottom: spacing.sm },
  clientItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  clientName: { color: colors.text.secondary },
  stopButton: { marginTop: spacing.xl, padding: spacing.md, backgroundColor: colors.status.error, borderRadius: borderRadius.md, width: '100%', alignItems: 'center' },
  stopButtonText: { color: '#fff', fontWeight: 'bold' },
  cameraContainer: { height: 300, borderRadius: borderRadius.md, overflow: 'hidden' },
  camera: { flex: 1 },
  cameraHint: { color: '#fff', textAlign: 'center', marginTop: spacing.md }
});
