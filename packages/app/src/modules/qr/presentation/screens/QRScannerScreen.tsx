import React, { useEffect, useRef } from 'react';
import { View, Text, Button, Image, Animated, Easing } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { styles } from '@modules/qr/styles/QRScannerStyles';
// import { fetchTreeDetailById } from '@modules/qr/data/qrService';

export default function QRScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = React.useState(false);
  const navigation = useNavigation();
  const isFocused = useIsFocused();

  const scanAnimation = useRef(new Animated.Value(0)).current;
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (isFocused) {
      setScanned(false);
      animationRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnimation, {
            toValue: 1,
            duration: 2500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(scanAnimation, {
            toValue: 0,
            duration: 2500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      animationRef.current.start();
    } else {
      if (animationRef.current) {
        animationRef.current.stop();
      }
    }
    return () => {
      if (animationRef.current) {
        animationRef.current.stop();
      }
    };
  }, [isFocused, scanAnimation]);

  useEffect(() => {
    requestPermission();
  }, []);

  const handleBarCode = ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);
    alert(`Código QR escaneado: ${data}`);
    // navigation.navigate('TreeDetailScreen', { treeId: data });
  };

  const scanLineTranslateY = scanAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 280],
  });

  if (!permission) {
    return <View style={styles.container}><Text style={styles.message}>Solicitando permiso de cámara...</Text></View>;
  }

  if (!permission.granted) {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.message}>Necesitamos acceso a la cámara para escanear códigos QR</Text>
        <Button onPress={requestPermission} title="Otorgar permiso" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {isFocused && (
        <CameraView
          style={styles.camera}
          facing="back"
          onBarcodeScanned={scanned ? undefined : handleBarCode}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        />
      )}
      <View style={styles.overlay}>
        <View style={styles.headerContainer}>
          <Image source={require('@assets/logo-horiz.png')} style={styles.logo} resizeMode="contain" />
        </View>
        <View style={styles.scannerFrame}>
          <View style={[styles.corner, styles.topLeft]} />
          <View style={[styles.corner, styles.topRight]} />
          <View style={[styles.corner, styles.bottomLeft]} />
          <View style={[styles.corner, styles.bottomRight]} />
          <Animated.View style={[styles.scanLine, { transform: [{ translateY: scanLineTranslateY }] }]} />
        </View>
        <View style={styles.instructionsContainer}>
          <Text style={styles.suggestion}>Coloca el QR dentro del recuadro</Text>
          <Text style={styles.suggestionSmall}>El escaneo es automático</Text>
        </View>
      </View>
    </View>
  );
}