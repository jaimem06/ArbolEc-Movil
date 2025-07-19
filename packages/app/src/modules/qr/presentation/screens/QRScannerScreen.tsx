import React, { useEffect } from 'react';
import { View, Text, Button, StyleSheet } from 'react-native';
import { CameraView, Camera, useCameraPermissions } from 'expo-camera';
import { fetchTreeDetailById } from '@modules/map/data/mapService';

export default function QRScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = React.useState(false);
  const [info, setInfo] = React.useState<any>(null);

  useEffect(() => {
    if (!permission?.granted) {
      requestPermission();
    }
  }, [permission, requestPermission]);

  const handleBarCode = ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);
    fetchTreeDetailById(data).then((tree: any) => setInfo(tree));
  };

  if (!permission) {
    return <Text>Solicitando permiso de cámara...</Text>;
  }

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={styles.message}>Necesitamos acceso a la cámara para escanear códigos QR</Text>
        <Button onPress={requestPermission} title="Otorgar permiso" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {!scanned ? (
        <CameraView
          style={styles.camera}
          facing="back"
          onBarcodeScanned={handleBarCode}
          barcodeScannerSettings={{
            barcodeTypes: ['qr'],
          }}
        />
      ) : info ? (
        <View style={styles.infoContainer}>
          <Text>ID: {info.id}</Text>
          <Text>Especie: {info.species}</Text>
          <Text>Altura: {info.height} m</Text>
          <Button title="Escanear otro" onPress={() => { setScanned(false); setInfo(null); }} />
        </View>
      ) : (
        <Text>No se encontró el árbol.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center' },
  camera: { flex: 1 },
  infoContainer: { padding: 16 },
  message: { textAlign: 'center', paddingBottom: 10 },
});