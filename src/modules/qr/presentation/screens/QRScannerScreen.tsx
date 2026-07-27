import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Image, Animated, Easing, Dimensions, Linking, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions, Camera } from 'expo-camera';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@navigation/AppNavigator';
import { styles } from '@modules/qr/styles/QRScannerStyles';
import { processQRCode } from '@modules/qr/data/qrService';
import { fetchTreeDetailById } from '@utils/mapService';
import { scale } from '@styles/utils';
import { ErrorAlert } from '@components/Alerts';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ErrorType = 'detail' | 'notFound' | 'process' | null;

export default function QRScannerScreen() {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [errorType, setErrorType] = useState<ErrorType>(null);
  const navigation = useNavigation<NavigationProp>();
  const isFocused = useIsFocused();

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
    if (!isFocused) {
      animationRef.current?.stop();
      return;
    }

    setScanned(false);
    animationRef.current = Animated.loop(
      Animated.sequence([
        Animated.timing(scanAnimation, {
          toValue: 1,
          duration: 2500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(scanAnimation, {
          toValue: 0,
          duration: 2500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
      ])
    );
    animationRef.current.start();

    return () => animationRef.current?.stop();
  }, [isFocused, scanAnimation]);

  const handleRequestPermission = async () => {
    const { granted, canAskAgain } = await Camera.requestCameraPermissionsAsync();
    
    if (!granted && !canAskAgain) {
      // Si el usuario denegó permanentemente, abrir configuración
      Linking.openSettings();
    }
  };

  const handleBarCode = async ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);

    try {
      // Procesar el código QR y buscar datos del árbol
      const treeData = await processQRCode(data);

      if (treeData?.id) {
        const detailedTreeInfo = await fetchTreeDetailById(treeData.id);

        if (detailedTreeInfo) {
          navigation.navigate('QRInfo', { treeData: detailedTreeInfo });
        } else {
          setErrorType('detail');
        }
      } else {
        setErrorType('notFound');
      }
    } catch (error) {
      setErrorType('process');
    }
  };

  const handleCloseError = () => {
    setErrorType(null);
    setScanned(false);
  };

  // Reporte ciudadano sin QR: el usuario elige el árbol registrado desde el mapa.
  const handleReportWithoutQR = () => {
    navigation.navigate('MainTabs', {
      screen: 'Map',
      params: { selectForReport: true },
    });
  };

  const scanLineTranslateY = scanAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, scanLineMaxY],
  });

  if (!permission) {
    return (
      <View style={styles.container}>
        <View style={styles.permissionContainer}>
          <Text style={styles.message}>Solicitando permiso de cámara...</Text>
        </View>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.permissionContainer}>
        <View style={styles.permissionContent}>
          <View style={styles.iconContainer}>
            <MaterialIcons name="camera-alt" size={scale(60)} color={colors.primary.green} />
          </View>
          <Text style={styles.permissionTitle}>Acceso a la Cámara</Text>
          <Text style={styles.permissionDescription}>
            Para poder identificar los árboles mediante códigos QR, necesitamos que nos otorgues permiso para utilizar la cámara de tu dispositivo.
          </Text>
          <TouchableOpacity 
            style={styles.permissionButton} 
            onPress={handleRequestPermission}
            activeOpacity={0.8}
          >
            <Text style={styles.permissionButtonText}>
              {!permission.canAskAgain ? 'Ir a Configuración' : 'Otorgar Permiso'}
            </Text>
          </TouchableOpacity>
        </View>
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
          <Text style={[styles.suggestion, { fontSize: suggestionFontSize }]}>
            Coloca el QR dentro del recuadro
          </Text>
          <Text style={[styles.suggestionSmall, { fontSize: suggestionSmallFontSize, marginTop }]}>
            El escaneo es automático
          </Text>
        </View>
      </View>

      {/* Acceso discreto: reportar un árbol registrado que no tiene QR */}
      <TouchableOpacity
        style={[fabStyles.reportButton, { top: insets.top + scale(12) }]}
        onPress={handleReportWithoutQR}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Reportar un árbol sin código QR"
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <MaterialIcons name="report-problem" size={scale(14)} color="#FFFFFF" />
        <Text style={fabStyles.reportButtonText}>Reportar</Text>
      </TouchableOpacity>

      <ErrorAlert
        visible={errorType === 'detail'}
        title="Error"
        message="No se pudo obtener la información detallada del árbol"
        onClose={handleCloseError}
      />

      <ErrorAlert
        visible={errorType === 'notFound'}
        title="Árbol no encontrado"
        message="Este código QR no corresponde a ningún árbol registrado"
        onClose={handleCloseError}
      />

      <ErrorAlert
        visible={errorType === 'process'}
        title="Error"
        message="Error al procesar el código QR"
        onClose={handleCloseError}
      />
    </View>
  );
}

const fabStyles = StyleSheet.create({
  reportButton: {
    position: 'absolute',
    right: scale(16),
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(5),
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    borderRadius: scale(14),
    paddingHorizontal: scale(10),
    paddingVertical: scale(6),
  },
  reportButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: scale(11),
  },
});