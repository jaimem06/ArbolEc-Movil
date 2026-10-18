import React, { useCallback, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { MaterialIcons } from '@expo/vector-icons';
import { parseSessionQr, SessionQrConfig } from '@modules/collab/collabSession';
import { COLLAB_UI, collabStyles } from './collabUi';

interface QrScanViewProps {
  onCancel: () => void;
  onScanned: (config: SessionQrConfig) => void;
}

/** Escáner del código del líder, con permiso de cámara y aviso de código inválido. */
export default function QrScanView({ onCancel, onScanned }: QrScanViewProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [invalid, setInvalid] = useState(false);
  const handledRef = useRef(false);
  const lastInvalidRef = useRef('');

  const handleScan = useCallback(({ data }: { data: string }) => {
    if (handledRef.current) return;
    const config = parseSessionQr(data);
    if (!config) {
      // Un QR ajeno (p. ej. el de un árbol) se reporta una vez, no en cada cuadro de la cámara.
      if (lastInvalidRef.current !== data) {
        lastInvalidRef.current = data;
        setInvalid(true);
      }
      return;
    }
    handledRef.current = true;
    onScanned(config);
  }, [onScanned]);

  const requestAccess = async () => {
    if (permission && !permission.canAskAgain) {
      Linking.openSettings();
      return;
    }
    await requestPermission();
  };

  if (!permission?.granted) {
    return (
      <View style={styles.container}>
        <View style={[collabStyles.card, styles.permissionCard]}>
          <MaterialIcons name="photo-camera" size={36} color={COLLAB_UI.accent} />
          <Text style={[collabStyles.title, styles.center]}>Permite el uso de la cámara</Text>
          <Text style={[collabStyles.body, styles.center]}>
            La necesitamos para leer el código QR del líder del grupo.
          </Text>
          <TouchableOpacity style={[collabStyles.primaryButton, styles.fullWidth]} onPress={requestAccess}>
            <Text style={collabStyles.primaryText}>
              {permission && !permission.canAskAgain ? 'Abrir configuración' : 'Permitir cámara'}
            </Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={collabStyles.secondaryButton} onPress={onCancel}>
          <Text style={collabStyles.secondaryText}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={[collabStyles.body, styles.center]}>Apunta al código QR que muestra el líder en su pantalla.</Text>
      <View style={styles.cameraBox}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={handleScan}
        />
        <View style={styles.frame} pointerEvents="none">
          {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
            <View key={corner} style={[styles.corner, styles[corner]]} />
          ))}
        </View>
      </View>
      {invalid ? (
        <View style={[collabStyles.hint, styles.invalid]}>
          <MaterialIcons name="error-outline" size={18} color={COLLAB_UI.warning} />
          <Text style={[collabStyles.body, styles.flex, { color: COLLAB_UI.warning }]}>
            Ese código no es de un grupo colaborativo. Escanea el QR de la pantalla del líder.
          </Text>
        </View>
      ) : null}
      <TouchableOpacity style={collabStyles.secondaryButton} onPress={onCancel}>
        <MaterialIcons name="arrow-back" size={18} color={COLLAB_UI.text} />
        <Text style={collabStyles.secondaryText}>Cancelar</Text>
      </TouchableOpacity>
    </View>
  );
}

const CORNER = 34;
const styles = StyleSheet.create({
  container: { gap: 16 },
  center: { textAlign: 'center' },
  flex: { flex: 1 },
  fullWidth: { alignSelf: 'stretch', flex: 0, marginTop: 6 },
  permissionCard: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  cameraBox: {
    alignSelf: 'center', width: '100%', maxWidth: 360, aspectRatio: 1, borderRadius: 22,
    overflow: 'hidden', backgroundColor: '#000',
  },
  frame: { ...StyleSheet.absoluteFill, margin: '14%' },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: COLLAB_UI.accent },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 14 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 14 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 14 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 14 },
  invalid: {
    padding: 12, borderRadius: 14, backgroundColor: 'rgba(251, 191, 36, 0.1)',
    borderWidth: 1, borderColor: 'rgba(251, 191, 36, 0.35)',
  },
});
