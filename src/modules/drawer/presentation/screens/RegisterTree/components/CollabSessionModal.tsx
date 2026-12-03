import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useCollabStore } from '@store/slices/collabSlice';
import {
  joinSession,
  leaveSession,
  SessionQrConfig,
  startMasterSession,
} from '@modules/collab/collabSession';
import { showAlert, showConfirm } from '@components/Alerts';
import { useCollabForm } from '@services/CollabProvider';
import { getLocalIpAddress } from '@utils/networkService';
import { dismissDuration, dragOffset, isVerticalDownDrag, shouldDismiss } from '@utils/swipeToDismiss';
import { COLLAB_UI, StatusDot } from './collab/collabUi';
import SessionStartView from './collab/SessionStartView';
import QrScanView from './collab/QrScanView';
import LeaderLobbyView from './collab/LeaderLobbyView';
import LeaderControlView from './collab/LeaderControlView';
import WorkerView from './collab/WorkerView';

interface CollabSessionModalProps {
  visible: boolean;
  onClose: () => void;
}

const AUTO_CLOSE_SECONDS = 5;

const CollabSessionModal: React.FC<CollabSessionModalProps> = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // El panel entra y sale con animaciones propias en el hilo nativo (como TreeDetailBottomSheet): el
  // valor queda manejado por el driver nativo desde que se abre y el arrastre lo mueve sin depender
  // de que React vuelva a pintar.
  const translateY = useRef(new Animated.Value(windowHeight)).current;
  const sheetHeight = useRef(0);
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  /** Saca el panel por abajo y recién entonces avisa el cierre (X, fondo, Atrás, cuenta regresiva o gesto). */
  const animateOut = useCallback((fromDy = 0, velocity = 0) => {
    if (closing.current) return;
    closing.current = true;
    const distance = (sheetHeight.current || windowHeight) + 24;
    Animated.timing(translateY, {
      toValue: distance,
      duration: dismissDuration(distance - fromDy, velocity),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onCloseRef.current());
  }, [translateY, windowHeight]);

  const requestClose = useCallback(() => animateOut(), [animateOut]);

  const { bindToSession } = useCollabForm();
  const { networkRole, isConnected, rolesAssigned, specializedRole, sessionActive } = useCollabStore(useShallow((s) => ({
    networkRole: s.networkRole, isConnected: s.isConnected, rolesAssigned: s.rolesAssigned,
    specializedRole: s.specializedRole, sessionActive: s.sessionActive,
  })));
  const [scanning, setScanning] = useState(false);
  const [creating, setCreating] = useState(false);
  const [ip, setIp] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  const isReady = sessionActive && rolesAssigned && (networkRole === 'master' || specializedRole !== null);
  const wasReady = useRef(isReady);

  // Al quedar listo (roles asignados) se cierra solo, salvo que el usuario quiera quedarse.
  useEffect(() => {
    if (isReady && !wasReady.current && visible) setCountdown(AUTO_CLOSE_SECONDS);
    if (!isReady) setCountdown(null);
    wasReady.current = isReady;
  }, [isReady, visible]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      requestClose();
      return;
    }
    const timer = setTimeout(() => setCountdown((value) => (value === null ? null : value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [countdown, requestClose]);

  useEffect(() => {
    if (!visible) {
      setScanning(false);
      return;
    }
    // Entrada: desde abajo, con el driver nativo (también deja listo el valor para el arrastre).
    closing.current = false;
    translateY.setValue(sheetHeight.current || windowHeight);
    Animated.spring(translateY, { toValue: 0, useNativeDriver: true, tension: 80, friction: 12 }).start();
    // windowHeight queda fuera a propósito: rotar con el panel abierto no debe repetir la entrada.
  }, [visible, translateY]);

  const swipeResponder = useMemo(() => {
    const springBack = () => {
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 4 }).start();
    };
    return PanResponder.create({
      // La franja superior toma el gesto desde el primer contacto (lo más fiable dentro de un Modal en
      // Android). La X está más adentro: el sistema de toques le da prioridad y sigue siendo un botón.
      onStartShouldSetPanResponder: (_, g) => g.numberActiveTouches === 1 && !closing.current,
      // Un arrastre que empieza justo sobre la X también cierra.
      onMoveShouldSetPanResponderCapture: (_, g) => !closing.current && isVerticalDownDrag(g),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (closing.current || g.numberActiveTouches > 1) return;
        translateY.setValue(dragOffset(g.dy));
      },
      onPanResponderRelease: (_, g) => {
        if (closing.current) return;
        // Distancia relativa a la altura real del panel (en dp) o un lanzamiento rápido: ver swipeToDismiss.
        if (shouldDismiss(g, sheetHeight.current)) animateOut(g.dy, g.vy);
        else springBack();
      },
      onPanResponderTerminate: () => {
        if (!closing.current) springBack();
      },
    });
  }, [translateY, animateOut]);

  const onSheetLayout = useCallback((event: LayoutChangeEvent) => {
    sheetHeight.current = event.nativeEvent.layout.height;
  }, []);

  // El fondo se aclara a medida que el panel baja (memorizado: la cuenta regresiva re-renderiza cada segundo).
  const backdropOpacity = useMemo(() => translateY.interpolate({
    inputRange: [0, Math.max(1, windowHeight * 0.6)],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  }), [translateY, windowHeight]);

  // La IP del líder puede cambiar (otro hotspot): se consulta al mostrar el panel.
  useEffect(() => {
    if (!visible || networkRole !== 'master') return;
    let active = true;
    getLocalIpAddress().then((address) => { if (active && address) setIp(address); }).catch(() => {});
    return () => { active = false; };
  }, [visible, networkRole]);

  const createGroup = async () => {
    setCreating(true);
    try {
      const address = await getLocalIpAddress();
      if (!address) {
        showAlert({
          variant: 'error',
          title: 'Sin red local',
          message: 'No se detectó una dirección IP. Conéctate a una red Wi-Fi o activa el hotspot del teléfono.',
        });
        return;
      }
      setIp(address);
      bindToSession();
      startMasterSession(address);
    } finally {
      setCreating(false);
    }
  };

  const handleScanned = useCallback((config: SessionQrConfig) => {
    setScanning(false);
    bindToSession();
    void joinSession(config);
  }, [bindToSession]);

  const confirmLeave = async () => {
    const isMaster = networkRole === 'master';
    const confirmed = await showConfirm({
      title: isMaster ? 'Finalizar sesión' : 'Salir del grupo',
      message: isMaster
        ? 'Se cerrará la sesión para todo el equipo. Los datos del formulario se conservan en cada teléfono.'
        : 'Dejarás de sincronizar con el equipo. Lo que escribiste se conserva en tu formulario.',
      confirmText: isMaster ? 'Finalizar' : 'Salir',
      cancelText: 'Cancelar',
      variant: 'error',
    });
    if (!confirmed) return;
    await leaveSession();
    setIp(null);
  };

  const status: { color: string; text: string; pulse?: boolean } = (() => {
    if (networkRole === 'master') {
      return { color: COLLAB_UI.success, text: rolesAssigned ? 'Eres el líder · sesión en curso' : 'Eres el líder · armando el equipo' };
    }
    if (networkRole === 'worker') {
      return isConnected
        ? { color: COLLAB_UI.success, text: 'Conectado al grupo' }
        : { color: COLLAB_UI.warning, text: 'Reconectando con el líder…', pulse: true };
    }
    return { color: COLLAB_UI.subtle, text: scanning ? 'Escanea el código del líder' : 'Sin sesión activa' };
  })();

  return (
    <Modal visible={visible} animationType="none" transparent onRequestClose={requestClose} statusBarTranslucent hardwareAccelerated>
      <View style={styles.overlay}>
        <Animated.View pointerEvents="none" style={[styles.backdrop, { opacity: backdropOpacity }]} />
        <TouchableOpacity style={styles.dismiss} activeOpacity={1} onPress={requestClose} accessibilityLabel="Cerrar" />
        <Animated.View
          onLayout={onSheetLayout}
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12), transform: [{ translateY }] }]}
        >
          {/* Franja superior (barra + encabezado): deslizar hacia abajo desde aquí cierra el panel. */}
          <View collapsable={false} {...swipeResponder.panHandlers}>
            <View style={styles.handleZone} accessibilityHint="Desliza hacia abajo para cerrar">
              <View style={styles.handle} />
            </View>
            <View style={styles.header}>
              <View style={styles.headerIcon}>
                <MaterialCommunityIcons name="account-group" size={24} color={COLLAB_UI.accent} />
              </View>
              <View style={styles.headerText}>
                <Text style={styles.title}>Inventario colaborativo</Text>
                <View style={styles.statusRow}>
                  <StatusDot color={status.color} size={7} pulse={Boolean(status.pulse)} />
                  <Text style={styles.statusText} numberOfLines={1}>{status.text}</Text>
                </View>
              </View>
              <TouchableOpacity onPress={requestClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Cerrar">
                <MaterialIcons name="close" size={22} color={COLLAB_UI.text} />
              </TouchableOpacity>
            </View>
          </View>

          {countdown !== null ? (
            <View style={styles.countdown}>
              <MaterialIcons name="check-circle" size={18} color={COLLAB_UI.onAccent} />
              <Text style={styles.countdownText}>Todo listo. Cerrando en {countdown} s</Text>
              <TouchableOpacity onPress={() => setCountdown(null)} style={styles.stayButton}>
                <Text style={styles.stayText}>Quedarme aquí</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {networkRole === 'none' && (scanning
              ? <QrScanView onCancel={() => setScanning(false)} onScanned={handleScanned} />
              : <SessionStartView creating={creating} onCreate={createGroup} onJoin={() => setScanning(true)} />)}
            {networkRole === 'master' && (rolesAssigned
              ? <LeaderControlView ip={ip} onFinish={confirmLeave} />
              : <LeaderLobbyView ip={ip} onFinish={confirmLeave} />)}
            {networkRole === 'worker' && <WorkerView onLeave={confirmLeave} />}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

export default CollabSessionModal;

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: COLLAB_UI.overlay },
  dismiss: { flex: 1, minHeight: 40 },
  sheet: {
    maxHeight: '92%',
    backgroundColor: COLLAB_UI.sheet,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.14)',
  },
  // Zona táctil amplia alrededor de la barra: el dedo no tiene que atinarle a 4 px.
  handleZone: { alignItems: 'center', paddingTop: 10, paddingBottom: 4 },
  handle: {
    width: 42, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12 },
  headerIcon: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(160, 230, 126, 0.12)',
  },
  headerText: { flex: 1 },
  title: { color: COLLAB_UI.text, fontSize: 19, fontWeight: '800' },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginLeft: -4 },
  statusText: { color: COLLAB_UI.muted, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  closeButton: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLLAB_UI.cardStrong,
  },
  countdown: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, marginBottom: 8,
    paddingLeft: 14, paddingRight: 6, paddingVertical: 6, borderRadius: 14, backgroundColor: COLLAB_UI.accent,
  },
  countdownText: { flex: 1, color: COLLAB_UI.onAccent, fontSize: 13, fontWeight: '800' },
  stayButton: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(15, 42, 28, 0.15)' },
  stayText: { color: COLLAB_UI.onAccent, fontSize: 12, fontWeight: '800' },
  body: { flexGrow: 0 },
  bodyContent: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 18 },
});
