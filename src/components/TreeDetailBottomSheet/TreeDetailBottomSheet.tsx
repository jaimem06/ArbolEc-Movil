import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable, ScrollView, Animated, PanResponder, Platform, ActivityIndicator, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { treeDetailBottomSheetStyles as styles } from './TreeDetailBottomSheetStyles';
import { colors, spacing } from '@styles/theme';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { scale } from '@styles/utils';
import * as Clipboard from 'expo-clipboard';
import TreeQrLabelModal from '@components/TreeQrLabel/TreeQrLabelModal';
import { formatKg } from '@utils/carbonEstimate';

export interface TreeDetailData {
  properties: {
    id: string; code: string;
    specie: { commonName: string; scientificName: string; family: string; };
    site: { name: string; section: string; };
    diameter: string; totalHeight: string; carbonStored: string;
    carbon?: { biomassKg: number; carbonKg: number } | null;
    location?: { lat: number; lng: number } | null;
    health: { disease: number; pest: number; physicalProblem: number; risks: string; };
    corrections?: { id?: string; texto: string }[];
    /** El servidor devolvió solo la proyección pública: la ficha completa es para cuentas autorizadas. */
    accessRestricted?: boolean;
  };
}

export type TreeEditControlState = 'checking' | 'download' | 'preparing' | 'ready';

export interface TreeEditControl {
  state: TreeEditControlState;
  // false ⇒ solo se muestra Editar (sin Descargar): borrador local sin datos en backend.
  downloadable: boolean;
  onPrepare: () => void;
  onEdit: () => void;
  // Opcional: elimina (deshabilita) el árbol. Solo se pasa para árboles de prueba de la sesión.
  onDelete?: () => void;
}

interface TreeDetailProps {
  visible: boolean;
  onClose: () => void;
  data: TreeDetailData | null;
  loadingDetail: boolean;
  // Botón opcional de descarga/edición en el header. Si no se pasa, el panel es solo lectura.
  editControl?: TreeEditControl;
  // Modo prueba: aviso de por qué NO hay controles (árbol real fuera de la sesión de evento).
  readOnlyHint?: string;
  // Mapa público: abre el reporte ciudadano del árbol (se llama tras cerrar el panel). Sin él no hay botón.
  onReport?: () => void;
}

const EMPTY_VALUES = new Set(['', 'N/A', 'Sin estimar']);
const clean = (value: string | null | undefined): string => {
  const text = (value ?? '').trim();
  return EMPTY_VALUES.has(text) ? '' : text;
};
const isEmptyValue = (value: string | null | undefined): boolean => !clean(value);

// Umbral de velocidad del source (0.55): el 0.8 anterior exigia un flick muy agresivo en campo.
const VELOCITY_THRESHOLD = 0.55;
const COPIED_FEEDBACK_DURATION = 1500;

const TreeDetailBottomSheet = React.memo(({
  visible,
  onClose,
  data,
  loadingDetail,
  editControl,
  readOnlyHint,
  onReport
}: TreeDetailProps) => {
  // useWindowDimensions (no Dimensions.get congelado en render): el sheet responde a rotación
  // y a tablets con umbrales/tamaños propios (U-7).
  const { height: screenHeight, width: screenWidth } = useWindowDimensions();
  // Con edge-to-edge el Modal se dibuja bajo la barra de navegación de Android: sin este margen los
  // botones de editar/descargar quedaban detrás de los botones del sistema.
  const insets = useSafeAreaInsets();
  const isTablet = screenWidth >= 768;
  const dragHandleHeight = isTablet ? 112 : 88;
  const closeThreshold = isTablet ? scale(108) : scale(72);
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;
  // REF y no estado: el panResponder se crea una sola vez (useRef) y capturaba el isScrollAtTop
  // del PRIMER render para siempre (stale closure) — el guard quedaba congelado y el sheet "no se
  // cerraba". De paso elimina el setState a 60Hz durante el scroll (O-7).
  const isScrollAtTopRef = useRef(true);
  const scrollViewRef = useRef<ScrollView>(null);
  const [codeCopied, setCodeCopied] = useState(false);
  // Etiqueta QR del árbol sobre la plantilla: se monta solo al pulsar el botón.
  const [qrLabelVisible, setQrLabelVisible] = useState(false);
  const copiedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Limpia el timeout del feedback "Copiado" al desmontar.
  useEffect(() => {
    return () => {
      if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
    };
  }, []);

  const handleCopyCode = useCallback(async () => {
    const code = data?.properties.code;
    if (!code) return;
    try {
      await Clipboard.setStringAsync(code);
      setCodeCopied(true);
      if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
      copiedTimeoutRef.current = setTimeout(() => setCodeCopied(false), COPIED_FEEDBACK_DURATION);
    } catch (error) {
      console.warn('No se pudo copiar el código del árbol:', error);
    }
  }, [data]);

  useEffect(() => {
    if (visible) {
      scrollViewRef.current?.scrollTo({ y: 0, animated: false });
      isScrollAtTopRef.current = true;
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: 0, tension: 100, friction: 8, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, tension: 100, friction: 8, useNativeDriver: true })
      ]).start();
    } else {
      translateY.setValue(screenHeight); opacity.setValue(0); scaleAnim.setValue(0.95);
      setCodeCopied(false);
      if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
    }
  }, [visible, screenHeight, opacity, translateY, scaleAnim]);

  const animateOut = useCallback((after?: () => void) => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
      Animated.timing(scaleAnim, { toValue: 0.95, duration: 250, useNativeDriver: true })
    ]).start(() => {
      onClose();
      after?.();
    });
  }, [onClose, opacity, translateY, scaleAnim, screenHeight]);

  // Sin argumentos: se usa directo como handler de onPress/onRequestClose (que pasan un evento).
  const closeModal = useCallback(() => animateOut(), [animateOut]);

  // Navegar con el Modal ya cerrado: abrir otra pantalla encima de un Modal visible lo deja tapándola.
  const handleReport = useCallback(() => {
    if (onReport) animateOut(onReport);
  }, [animateOut, onReport]);

  const getHealthStatus = useCallback(() => {
    if (!data?.properties.health) return 'Excelente';
    const { disease, pest, physicalProblem } = data.properties.health;
    const totalIssues = disease + pest + physicalProblem;
    if (totalIssues === 0) return 'Excelente';
    if (totalIssues <= 2) return 'Bueno';
    if (totalIssues <= 4) return 'Regular';
    return 'Crítico';
  }, [data]);

  const getHealthColor = useCallback(() => {
    const status = getHealthStatus();
    switch (status) {
      case 'Excelente': return colors.status.success;
      case 'Bueno': return colors.primary.green;
      case 'Regular': return colors.status.warning;
      case 'Crítico': return colors.status.error;
      default: return colors.status.success;
    }
  }, [getHealthStatus]);

  // useMemo (no useRef): los umbrales dependen de tablet/rotación y el guard de scroll lee la REF
  // (siempre fresca), así el responder puede recrearse sin stale closures.
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (evt, gestureState) =>
          evt.nativeEvent.locationY <= dragHandleHeight &&
          isScrollAtTopRef.current &&
          gestureState.numberActiveTouches === 1,
        onMoveShouldSetPanResponder: (evt, gestureState) =>
          evt.nativeEvent.locationY <= dragHandleHeight &&
          isScrollAtTopRef.current &&
          gestureState.numberActiveTouches === 1 &&
          gestureState.dy > 10 &&
          Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.numberActiveTouches !== 1) return;

          if (gestureState.dy > 0 && isScrollAtTopRef.current) {
            translateY.setValue(gestureState.dy);
            opacity.setValue(1 - Math.min(gestureState.dy / screenHeight, 0.4));
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.numberActiveTouches > 1) return;

          if (gestureState.dy > closeThreshold || gestureState.vy > VELOCITY_THRESHOLD) {
            closeModal();
          } else {
            Animated.parallel([
              Animated.spring(translateY, { toValue: 0, tension: 100, friction: 8, useNativeDriver: true }),
              Animated.spring(opacity, { toValue: 1, tension: 100, friction: 8, useNativeDriver: true }),
            ]).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.parallel([
            Animated.spring(translateY, { toValue: 0, tension: 100, friction: 8, useNativeDriver: true }),
            Animated.spring(opacity, { toValue: 1, tension: 100, friction: 8, useNativeDriver: true }),
          ]).start();
        },
      }),
    [dragHandleHeight, closeThreshold, screenHeight, translateY, opacity, closeModal],
  );

  // Escritura directa a la ref: sin setState por frame durante el scroll (O-7).
  const handleScroll = useCallback((event: any) => {
    isScrollAtTopRef.current = event.nativeEvent.contentOffset.y <= 5;
  }, []);

  if (!visible) return null;

  const props = data?.properties;
  const health = props?.health ?? { disease: 0, pest: 0, physicalProblem: 0, risks: '' };
  const healthStatus = getHealthStatus();
  const healthColor = getHealthColor();
  const commonName = clean(props?.specie?.commonName);
  const scientificName = clean(props?.specie?.scientificName);
  const title = commonName || scientificName || 'Especie no identificada';
  const subtitle = commonName ? scientificName : '';
  const familyName = clean(props?.specie?.family);

  const healthChips: { key: string; label: string; icon: keyof typeof MaterialIcons.glyphMap; color: string }[] = [];
  if (health.disease > 0) healthChips.push({ key: 'disease', label: `${health.disease} ${health.disease === 1 ? 'enfermedad' : 'enfermedades'}`, icon: 'coronavirus', color: colors.status.error });
  if (health.pest > 0) healthChips.push({ key: 'pest', label: `${health.pest} ${health.pest === 1 ? 'plaga' : 'plagas'}`, icon: 'bug-report', color: colors.status.warning });
  if (health.physicalProblem > 0) healthChips.push({ key: 'physical', label: `${health.physicalProblem} ${health.physicalProblem === 1 ? 'daño físico' : 'daños físicos'}`, icon: 'healing', color: colors.status.info });
  if (health.risks) healthChips.push({ key: 'risks', label: 'Riesgos evaluados', icon: 'shield', color: colors.primary.green });

  const metrics: { key: string; label: string; value: string; caption?: string; icon: React.ReactNode }[] = props ? [
    { key: 'dap', label: 'Diámetro', value: props.diameter, icon: <MaterialIcons name="straighten" size={scale(18)} color={colors.primary.green} /> },
    { key: 'ht', label: 'Altura', value: props.totalHeight, icon: <MaterialIcons name="height" size={scale(18)} color={colors.primary.green} /> },
    {
      key: 'carbon', label: 'Carbono', value: props.carbonStored,
      caption: props.carbon ? `Biomasa ${formatKg(props.carbon.biomassKg)}` : undefined,
      icon: <MaterialCommunityIcons name="molecule-co2" size={scale(18)} color={colors.primary.green} />,
    },
  ] : [];

  const facts: { key: string; label: string; value: string }[] = props ? [
    { key: 'family', label: 'Familia', value: familyName || 'Sin registrar' },
    { key: 'site', label: 'Sitio', value: clean(props.site?.name) || 'Sin registrar' },
    { key: 'section', label: 'Sección', value: clean(props.site?.section) || 'Sin registrar' },
    { key: 'health', label: 'Estado general', value: healthStatus },
  ] : [];

  const editDisabled = Boolean(editControl?.downloadable && editControl.state !== 'ready');

  return (
    <Modal
      visible={visible}
      animationType="none"
      transparent
      onRequestClose={closeModal}
      statusBarTranslucent
      hardwareAccelerated
    >
      <Animated.View style={[styles.overlay, { opacity }]}>
        {/* Tocar fuera del panel también lo cierra: sustituye a la X. */}
        <Pressable style={styles.backdrop} onPress={closeModal} accessibilityLabel="Cerrar detalle del árbol" />
        <Animated.View
          style={[
            styles.container,
            isTablet && styles.containerTablet,
            { paddingBottom: spacing.lg + insets.bottom },
            { transform: [{ translateY }, { scale: scaleAnim }] },
          ]}
        >
          {/* Franja superior completa de arrastre: deslizar hacia abajo cierra. */}
          <View style={[styles.dragHandle, { height: dragHandleHeight }]} {...panResponder.panHandlers}>
            <View style={[styles.dragIndicator, isTablet && { width: 76, height: 6 }]} />
            {props ? (
              <TouchableOpacity
                style={styles.codePill}
                activeOpacity={0.7}
                onPress={handleCopyCode}
                disabled={!props.code}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel={props.code ? 'Copiar código del árbol' : 'Árbol sin código'}
              >
                <MaterialIcons name="qr-code-2" size={scale(14)} color={colors.primary.green} />
                <Text style={styles.codePillText} selectable>{props.code || 'Sin código'}</Text>
                {props.code ? (
                  <MaterialIcons
                    name={codeCopied ? 'check' : 'content-copy'}
                    size={scale(13)}
                    color={codeCopied ? colors.status.success : 'rgba(255,255,255,0.5)'}
                  />
                ) : null}
              </TouchableOpacity>
            ) : null}
          </View>

          <ScrollView
            ref={scrollViewRef}
            showsVerticalScrollIndicator={false}
            bounces={Platform.OS === 'ios'}
            contentContainerStyle={styles.scrollContent}
            scrollEnabled
            onScroll={handleScroll}
            scrollEventThrottle={16}
            keyboardShouldPersistTaps="handled"
          >
            {loadingDetail ? (
              <View style={styles.stateContainer}>
                <ActivityIndicator size="large" color={colors.primary.green} />
                <Text style={styles.stateText}>Cargando el detalle del árbol…</Text>
              </View>
            ) : props ? (
              <>
                {/* Identidad, centrada */}
                <View style={styles.identity}>
                  <Text style={[styles.commonName, isTablet && styles.commonNameTablet]} numberOfLines={2}>{title}</Text>
                  {subtitle ? <Text style={styles.scientificName} numberOfLines={2}>{subtitle}</Text> : null}
                  <View style={styles.identityMetaRow}>
                    <View style={[styles.healthDot, { backgroundColor: healthColor }]} />
                    <Text style={[styles.identityMeta, { color: healthColor }]}>{healthStatus}</Text>
                    {familyName ? (
                      <>
                        <Text style={styles.identityMetaSeparator}>·</Text>
                        <Text style={styles.identityMeta} numberOfLines={1}>{familyName}</Text>
                      </>
                    ) : null}
                  </View>
                </View>

                {/* Métricas: tres columnas iguales separadas por líneas finas, sin tarjetas. */}
                <View style={styles.metricsRow}>
                  {metrics.map((metric, index) => {
                    const empty = isEmptyValue(metric.value);
                    return (
                      <View key={metric.key} style={[styles.metric, index > 0 && styles.metricDivider]}>
                        {metric.icon}
                        <Text style={[styles.metricValue, empty && styles.metricValueEmpty]} numberOfLines={1} adjustsFontSizeToFit>
                          {empty ? 'Sin dato' : metric.value}
                        </Text>
                        <Text style={styles.metricLabel}>{metric.label}</Text>
                        {metric.caption && !empty ? <Text style={styles.metricCaption} numberOfLines={1}>{metric.caption}</Text> : null}
                      </View>
                    );
                  })}
                </View>

                {/* Avisos: línea lateral de color, sin recuadro. */}
                {props.accessRestricted ? (
                  <View style={[styles.notice, { borderLeftColor: colors.status.info }]}>
                    <MaterialIcons name="lock-outline" size={scale(16)} color={colors.status.info} />
                    <Text style={styles.noticeText}>Ficha pública. El detalle completo es para cuentas con asignación en la institución del árbol.</Text>
                  </View>
                ) : null}
                {!editControl && readOnlyHint ? (
                  <View style={[styles.notice, { borderLeftColor: 'rgba(255,255,255,0.35)' }]}>
                    <MaterialIcons name="lock-outline" size={scale(16)} color="rgba(255,255,255,0.7)" />
                    <Text style={styles.noticeText}>{readOnlyHint}</Text>
                  </View>
                ) : null}
                {props.corrections && props.corrections.length > 0 ? (
                  <View style={[styles.notice, { borderLeftColor: colors.status.warning }]}>
                    <MaterialIcons name="rate-review" size={scale(16)} color={colors.status.warning} />
                    <View style={styles.noticeBody}>
                      <Text style={styles.noticeTitle}>Correcciones por aplicar</Text>
                      {props.corrections.map((correction, index) => (
                        <Text key={correction.id ?? `correction-${index}`} style={styles.noticeText}>• {correction.texto}</Text>
                      ))}
                    </View>
                  </View>
                ) : null}

                {/* Datos en cuadrícula 2 × 2: etiqueta arriba, valor abajo. */}
                <View style={styles.factsGrid}>
                  {facts.map((fact) => (
                    <View key={fact.key} style={[styles.fact, isTablet && styles.factTablet]}>
                      <Text style={styles.factLabel}>{fact.label}</Text>
                      <Text style={[styles.factValue, fact.key === 'health' && { color: healthColor }]} numberOfLines={2}>
                        {fact.value}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Salud */}
                <View style={styles.healthRow}>
                  {healthChips.length > 0 ? (
                    healthChips.map((chip) => (
                      <View key={chip.key} style={[styles.healthChip, { borderColor: `${chip.color}66` }]}>
                        <MaterialIcons name={chip.icon} size={scale(14)} color={chip.color} />
                        <Text style={[styles.healthChipText, { color: chip.color }]}>{chip.label}</Text>
                      </View>
                    ))
                  ) : (
                    <View style={styles.healthOk}>
                      <MaterialIcons name="check-circle" size={scale(16)} color={colors.primary.green} />
                      <Text style={styles.healthOkText}>Sin enfermedades, plagas ni daños físicos registrados</Text>
                    </View>
                  )}
                </View>

                {/* Acciones: botones del mismo ancho. */}
                <View style={styles.actions}>
                  {props.code ? (
                    <TouchableOpacity
                      style={styles.actionButton}
                      activeOpacity={0.8}
                      onPress={() => setQrLabelVisible(true)}
                      accessibilityRole="button"
                      accessibilityLabel="Generar etiqueta QR del árbol"
                    >
                      <MaterialIcons name="qr-code-2" size={scale(18)} color={colors.primary.green} />
                      <Text style={styles.actionButtonText}>Etiqueta QR</Text>
                    </TouchableOpacity>
                  ) : null}

                  {onReport ? (
                    <TouchableOpacity
                      style={[styles.actionButton, styles.actionButtonWarning]}
                      activeOpacity={0.8}
                      onPress={handleReport}
                      accessibilityRole="button"
                      accessibilityLabel="Reportar un problema de este árbol"
                    >
                      <MaterialIcons name="report-problem" size={scale(18)} color={colors.status.warning} />
                      <Text style={[styles.actionButtonText, { color: colors.status.warning }]}>Reportar</Text>
                    </TouchableOpacity>
                  ) : null}

                  {editControl ? (
                    editControl.state === 'checking' ? (
                      <View style={styles.actionButton}>
                        <ActivityIndicator size="small" color={colors.primary.green} />
                      </View>
                    ) : (
                      <>
                        {editControl.downloadable && editControl.state !== 'ready' ? (
                          <TouchableOpacity
                            style={styles.actionButton}
                            activeOpacity={0.8}
                            disabled={editControl.state === 'preparing'}
                            onPress={editControl.onPrepare}
                            accessibilityRole="button"
                            accessibilityLabel="Descargar datos del árbol"
                          >
                            {editControl.state === 'preparing' ? (
                              <ActivityIndicator size="small" color={colors.primary.green} />
                            ) : (
                              <MaterialIcons name="cloud-download" size={scale(18)} color={colors.primary.green} />
                            )}
                            <Text style={styles.actionButtonText}>{editControl.state === 'preparing' ? 'Descargando' : 'Descargar'}</Text>
                          </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity
                          style={[styles.actionButton, styles.actionButtonPrimary, editDisabled && styles.actionButtonDisabled]}
                          activeOpacity={0.8}
                          disabled={editDisabled}
                          onPress={editControl.onEdit}
                          accessibilityRole="button"
                          accessibilityLabel="Editar árbol"
                        >
                          <MaterialIcons name="edit" size={scale(18)} color={colors.primary.dark} />
                          <Text style={[styles.actionButtonText, styles.actionButtonPrimaryText]}>Editar</Text>
                        </TouchableOpacity>
                      </>
                    )
                  ) : null}
                </View>

                {/* Eliminar: acción destructiva separada, solo para árboles de prueba de la sesión. */}
                {editControl?.onDelete ? (
                  <TouchableOpacity
                    style={styles.deleteButton}
                    activeOpacity={0.85}
                    disabled={editControl.state === 'preparing'}
                    onPress={editControl.onDelete}
                    accessibilityRole="button"
                    accessibilityLabel="Eliminar árbol"
                  >
                    <MaterialIcons name="delete-outline" size={scale(18)} color={colors.status.error} />
                    <Text style={styles.deleteButtonText}>Eliminar árbol</Text>
                  </TouchableOpacity>
                ) : null}

                {props.code ? (
                  <TreeQrLabelModal
                    visible={qrLabelVisible}
                    onClose={() => setQrLabelVisible(false)}
                    code={props.code}
                    commonName={props.specie?.commonName}
                    scientificName={props.specie?.scientificName}
                  />
                ) : null}
              </>
            ) : (
              <View style={styles.stateContainer}>
                <MaterialIcons name="cloud-off" size={scale(34)} color={colors.status.warning} />
                <Text style={styles.stateText}>No hay información disponible. Verifica la conexión e inténtalo de nuevo.</Text>
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
});

export default TreeDetailBottomSheet;
