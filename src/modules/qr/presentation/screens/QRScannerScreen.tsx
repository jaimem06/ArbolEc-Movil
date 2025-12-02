import React, { useEffect, useRef } from 'react';
import { View, Text, Button, Image, Animated, Easing, Dimensions } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@navigation/AppNavigator';
import { styles } from '@modules/qr/styles/QRScannerStyles';
import { processQRCode } from '@modules/qr/data/qrService';
import { fetchTreeDetailById } from '@utils/mapService';
import { scale } from '@styles/utils';
import { ErrorAlert } from '@components/Alerts';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function QRScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = React.useState(false);
  const navigation = useNavigation<NavigationProp>();
  const isFocused = useIsFocused();
  
  // Estados para alertas de error
  const [errorDetailAlert, setErrorDetailAlert] = React.useState(false);
  const [errorNotFoundAlert, setErrorNotFoundAlert] = React.useState(false);
  const [errorProcessAlert, setErrorProcessAlert] = React.useState(false);

  const scanAnimation = useRef(new Animated.Value(0)).current;
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);

  const { height, width } = Dimensions.get('window');
  const isTablet = Math.max(width, height) >= 900;

  const scanLineMaxY = isTablet ? scale(275) : scale(220);
  const instructionsMarginTop = isTablet ? scale(-40) : scale(0);
  const suggestionFontSize = isTablet ? scale(12) : scale(16);
  const suggestionSmallFontSize = isTablet ? scale(8) : scale(16);
  const scannerFrameTop = isTablet ? scale(-90) : scale(-40);
  const marginTop = isTablet ? scale(70) : scale(0);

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

  const handleBarCode = async ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);
    
    try {
      // Procesar el código QR y buscar datos del árbol
      const treeData = await processQRCode(data);
      
      if (treeData && treeData.id) {
        // Obtener información detallada del árbol
        const detailedTreeInfo = await fetchTreeDetailById(treeData.id);
        
        if (detailedTreeInfo) {
          // Navegar a la pantalla de información del árbol
          navigation.navigate('QRInfo', { treeData: detailedTreeInfo });
        } else {
          setErrorDetailAlert(true);
        }
      } else {
        setErrorNotFoundAlert(true);
      }
    } catch (error) {
      setErrorProcessAlert(true);
    }
  };

  const scanLineTranslateY = scanAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, scanLineMaxY],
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
        <View style={[styles.scannerFrame, { top: scannerFrameTop }]}>
          <View style={[styles.corner, styles.topLeft]} />
          <View style={[styles.corner, styles.topRight]} />
          <View style={[styles.corner, styles.bottomLeft]} />
          <View style={[styles.corner, styles.bottomRight]} />
          <Animated.View style={[styles.scanLine, { transform: [{ translateY: scanLineTranslateY }] }]} />
        </View>
        <View style={[styles.instructionsContainer, { marginTop: instructionsMarginTop }]}>
          <Text
            style={[
              styles.suggestion,
              { fontSize: suggestionFontSize }
            ]}
          >
            Coloca el QR dentro del recuadro
          </Text>
          <Text
            style={[
              styles.suggestionSmall,
              { fontSize: suggestionSmallFontSize, marginTop}
            ]}
          >
            El escaneo es automático
          </Text>
        </View>
      </View>

      {/* Alertas de Error */}
      <ErrorAlert
        visible={errorDetailAlert}
        title="Error"
        message="No se pudo obtener la información detallada del árbol"
        onClose={() => { setErrorDetailAlert(false); setScanned(false); }}
      />

      <ErrorAlert
        visible={errorNotFoundAlert}
        title="Árbol no encontrado"
        message="Este código QR no corresponde a ningún árbol en los datos locales"
        onClose={() => { setErrorNotFoundAlert(false); setScanned(false); }}
      />

      <ErrorAlert
        visible={errorProcessAlert}
        title="Error"
        message="Error al procesar el código QR"
        onClose={() => { setErrorProcessAlert(false); setScanned(false); }}
      />
    </View>
  );
}