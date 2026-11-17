import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, Animated, PanResponder, Platform, ActivityIndicator, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { treeDetailBottomSheetStyles as styles } from './TreeDetailBottomSheetStyles';
import { colors, spacing } from '@styles/theme';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { scale } from '@styles/utils';
import * as Clipboard from 'expo-clipboard';

export interface TreeDetailData {
  properties: {
    id: string; code: string;
    specie: { commonName: string; scientificName: string; family: string; };
    site: { name: string; section: string; };
    diameter: string; totalHeight: string; carbonStored: string;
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

  // Responsive sizes
  const getIconSize = () => scale(38);
  const getSecondaryIconSize = () => scale(22);
  const getSuperscriptSize = () => (isTablet ? scale(8) : scale(10));

  if (!visible) return null;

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
        <Animated.View
          style={[
            styles.container,
            { paddingBottom: spacing.xl + insets.bottom },
            { transform: [{ translateY }, { scale: scaleAnim }] },
          ]}
        >
          {/* Botón X: alternativa accesible al gesto (el arrastre exige pulso fino en campo). */}
          <TouchableOpacity
            style={[styles.closeButton, isTablet && { width: 44, height: 44, borderRadius: 22 }]}
            onPress={closeModal}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Cerrar detalle del árbol"
          >
            <MaterialIcons name="close" size={isTablet ? 26 : 22} color="rgba(255,255,255,0.9)" />
          </TouchableOpacity>

          {/* Drag Handle (ancho completo: toda la franja superior arrastra) */}
          <View
            style={[styles.dragHandle, { height: dragHandleHeight }]}
            {...panResponder.panHandlers}
          >
            <View style={[styles.dragIndicator, isTablet && { width: 76, height: 6 }]} />
          </View>

          {/* ScrollView */}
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
              <View style={styles.loadingContainer}>
                <MaterialCommunityIcons
                  name="tree"
                  size={getIconSize()}
                  color={colors.primary.green}
                />
                <Text style={styles.loadingText}>
                  Cargando detalles del árbol...
                </Text>
              </View>
            ) : data ? (
              <>
                {/* Header */}
                <View style={styles.header}>
                  <View style={styles.titleRow}>
                    <View
                      style={[
                        styles.treeIconContainer,
                        { width: scale(48), height: scale(48), borderRadius: scale(24) }
                      ]}
                    >
                      <MaterialCommunityIcons
                        name="tree"
                        size={getIconSize()}
                        color={colors.primary.green}
                      />
                    </View>
                    <View style={styles.titleContent}>
                      <Text style={styles.commonName}>
                        {data.properties.specie?.commonName || 'Especie no identificada'}
                      </Text>
                      <Text style={styles.scientificName}>
                        {data.properties.specie?.scientificName || 'N/A'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.statusRow}>
                    <View style={[styles.healthStatusBadge, { backgroundColor: getHealthColor() }]}>
                      <MaterialIcons
                        name="health-and-safety"
                        size={getSecondaryIconSize()}
                        color="white"
                      />
                      <Text style={styles.healthStatusText}>{getHealthStatus()}</Text>
                    </View>

                    {!editControl && readOnlyHint ? (
                      <View style={styles.readOnlyHintRow}>
                        <MaterialIcons name="lock-outline" size={16} color="rgba(255,255,255,0.8)" />
                        <Text style={styles.readOnlyHintText}>{readOnlyHint}</Text>
                      </View>
                    ) : null}
                    {editControl && (
                      <View style={styles.editControlGroup}>
                        {editControl.state === 'checking' ? (
                          <View style={styles.editControlButton}>
                            <ActivityIndicator size="small" color="white" />
                          </View>
                        ) : (
                          <>
                            {editControl.downloadable && (
                              <TouchableOpacity
                                style={styles.editControlButton}
                                activeOpacity={0.8}
                                disabled={editControl.state === 'preparing'}
                                onPress={editControl.onPrepare}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                accessibilityRole="button"
                                accessibilityLabel="Descargar datos del árbol"
                              >
                                {editControl.state === 'preparing' ? (
                                  <ActivityIndicator size="small" color="white" />
                                ) : (
                                  <>
                                    <MaterialIcons
                                      name="cloud-download"
                                      size={getSecondaryIconSize()}
                                      color="white"
                                    />
                                  </>
                                )}
                              </TouchableOpacity>
                            )}

                            <TouchableOpacity
                              style={[
                                styles.editControlButton,
                                styles.editControlButtonReady,
                                editControl.downloadable &&
                                  editControl.state !== 'ready' &&
                                  styles.editControlButtonDisabled,
                              ]}
                              activeOpacity={0.8}
                              disabled={editControl.downloadable && editControl.state !== 'ready'}
                              onPress={editControl.onEdit}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              accessibilityRole="button"
                              accessibilityLabel="Editar árbol"
                            >
                              <MaterialIcons name="edit" size={getSecondaryIconSize()} color="white" />
                            </TouchableOpacity>

                          </>
                        )}
                      </View>
                    )}
                  </View>
                </View>

                {/* Stats */}
                <View style={styles.statsContainer}>
                  <View style={styles.statCard}>
                    <MaterialIcons
                      name="straighten"
                      size={getSecondaryIconSize()}
                      color={colors.primary.green}
                    />
                    <Text style={styles.statLabel}>Diámetro</Text>
                    <Text style={styles.statValue}>
                      {data.properties.diameter || 'N/A'}
                    </Text>
                  </View>
                  <View style={styles.statCard}>
                    <MaterialIcons
                      name="height"
                      size={getSecondaryIconSize()}
                      color={colors.primary.green}
                    />
                    <Text style={styles.statLabel}>Altura</Text>
                    <Text style={styles.statValue}>
                      {data.properties.totalHeight || 'N/A'}
                    </Text>
                  </View>
                  <View style={styles.statCard}>
                    <MaterialCommunityIcons
                      name="molecule-co2"
                      size={getSecondaryIconSize()}
                      color={colors.primary.green}
                    />
                    <Text style={styles.statLabel}>Carbono</Text>
                    <Text style={styles.statValue}>
                      {data.properties.carbonStored || 'N/A'}
                    </Text>
                  </View>
                </View>

                {/* Ficha restringida: sin asignación activa al tenant del árbol solo llega la vista pública */}
                {data.properties.accessRestricted && (
                  <View style={styles.infoSection}>
                    <View style={styles.correctionItem}>
                      <MaterialIcons
                        name="lock-outline"
                        size={getSecondaryIconSize()}
                        color={colors.status.warning}
                      />
                      <Text style={styles.correctionText}>
                        Detalle solo para cuentas autorizadas. Se muestra la información pública del árbol.
                      </Text>
                    </View>
                  </View>
                )}

                {/* Correcciones por aplicar (solo logueados, árboles en revisión) */}
                {data.properties.corrections && data.properties.corrections.length > 0 && (
                  <View style={styles.infoSection}>
                    <Text style={styles.sectionTitle}>Correcciones por aplicar</Text>
                    {data.properties.corrections.map((correction, index) => (
                      <View
                        key={correction.id ?? `correction-${index}`}
                        style={styles.correctionItem}
                      >
                        <MaterialIcons
                          name="error-outline"
                          size={getSecondaryIconSize()}
                          color={colors.status.warning}
                        />
                        <Text style={styles.correctionText}>{correction.texto}</Text>
                      </View>
                    ))}
                  </View>
                )}

                {/* Info */}
                <View style={styles.infoSection}>
                  <Text style={styles.sectionTitle}>Información General</Text>
                  <View style={styles.infoItem}>
                    <MaterialIcons
                      name="forest"
                      size={getSecondaryIconSize()}
                      color={colors.primary.green}
                    />
                    <Text style={styles.infoLabel}>Familia:</Text>
                    <Text style={styles.infoValue}>{data.properties.specie?.family || 'N/A'}</Text>
                  </View>
                  <View style={styles.infoItem}>
                    <MaterialIcons
                      name="location-on"
                      size={getSecondaryIconSize()}
                      color={colors.primary.green}
                    />
                    <Text style={styles.infoLabel}>Sitio:</Text>
                    <Text style={styles.infoValue}>{data.properties.site?.name || 'N/A'}</Text>
                  </View>
                  <View style={styles.infoItem}>
                    <MaterialIcons
                      name="map"
                      size={getSecondaryIconSize()}
                      color={colors.primary.green}
                    />
                    <Text style={styles.infoLabel}>Sección:</Text>
                    <Text style={styles.infoValue}>{data.properties.site?.section || 'N/A'}</Text>
                  </View>
                </View>

                {/* Health Problems */}
                {(data.properties.health?.disease > 0 ||
                  data.properties.health?.pest > 0 ||
                  data.properties.health?.physicalProblem > 0 ||
                  data.properties.health?.risks) && (
                  <View style={styles.healthSection}>
                    <Text style={styles.sectionTitle}>Estado de Salud</Text>
                    <View style={styles.healthTags}>
                      {data.properties.health?.disease > 0 && (
                        <View style={styles.healthTag}>
                          <MaterialIcons
                            name="coronavirus"
                            size={getSecondaryIconSize()}
                            color="white"
                          />
                          <Text style={styles.healthTagText}>Enfermedad</Text>
                          <View style={[
                            styles.healthTagBadge,
                            { 
                              width: scale(14), 
                              height: scale(14),
                              borderRadius: scale(7)
                            }
                          ]}>
                            <Text style={[
                              styles.healthTagSuperscript,
                              { fontSize: getSuperscriptSize() }
                            ]}>
                              {data.properties.health.disease}
                            </Text>
                          </View>
                        </View>
                      )}
                      {data.properties.health?.pest > 0 && (
                        <View style={styles.healthTag}>
                          <MaterialCommunityIcons
                            name="bacteria"
                            size={getSecondaryIconSize()}
                            color="white"
                          />
                          <Text style={styles.healthTagText}>Plaga</Text>
                          <View style={[
                            styles.healthTagBadge,
                            { 
                              width: scale(14), 
                              height: scale(14),
                              borderRadius: scale(7)
                            }
                          ]}>
                            <Text style={[
                              styles.healthTagSuperscript,
                              { fontSize: getSuperscriptSize() }
                            ]}>
                              {data.properties.health.pest}
                            </Text>
                          </View>
                        </View>
                      )}
                      {data.properties.health?.physicalProblem > 0 && (
                        <View style={styles.healthTag}>
                          <MaterialIcons
                            name="warning"
                            size={getSecondaryIconSize()}
                            color="white"
                          />
                          <Text style={styles.healthTagText}>Problema Físico</Text>
                          <View style={[
                            styles.healthTagBadge,
                            { 
                              width: scale(14), 
                              height: scale(14),
                              borderRadius: scale(7)
                            }
                          ]}>
                            <Text style={[
                              styles.healthTagSuperscript,
                              { fontSize: getSuperscriptSize() }
                            ]}>
                              {data.properties.health.physicalProblem}
                            </Text>
                          </View>
                        </View>
                      )}
                      {data.properties.health?.risks && data.properties.health.risks !== '' && (
                        <View style={styles.healthTagWarning}>
                          <MaterialIcons
                            name="priority-high"
                            size={getSecondaryIconSize()}
                            color="white"
                          />
                          <Text style={styles.healthTagText}>
                            Riesgos: {data.properties.health.risks}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                )}

                {/* Footer */}
                <View style={styles.footer}>
                  <View style={styles.codeContainer}>
                    <MaterialIcons
                      name="qr-code"
                      size={getSecondaryIconSize()}
                      color={colors.primary.green}
                    />
                    <Text style={styles.codeText} selectable>
                      {data.properties.code || 'Sin código'}
                    </Text>
                    {data.properties.code ? (
                      <TouchableOpacity
                        style={styles.copyButton}
                        activeOpacity={0.7}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityRole="button"
                        accessibilityLabel="Copiar código del árbol"
                        onPress={handleCopyCode}
                      >
                        <MaterialIcons
                          name={codeCopied ? 'check' : 'content-copy'}
                          size={getSecondaryIconSize()}
                          color={codeCopied ? colors.status.success : colors.primary.green}
                        />
                        {codeCopied && (
                          <Text style={styles.copyFeedbackText}>Copiado</Text>
                        )}
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  {onReport && (
                    <TouchableOpacity
                      style={[styles.actionButton, styles.reportButton]}
                      activeOpacity={0.8}
                      onPress={handleReport}
                      accessibilityRole="button"
                      accessibilityLabel="Reportar un problema de este árbol"
                    >
                      <MaterialIcons
                        name="report-problem"
                        size={getSecondaryIconSize()}
                        color="white"
                      />
                      <Text style={styles.actionButtonText}>Reportar</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Eliminar full-width al pie (U-3): acción destructiva separada de las de edición
                    del header — en la misma fila era fácil tocarla por error. Solo llega onDelete
                    para árboles de prueba de la sesión. */}
                {editControl?.onDelete && (
                  <TouchableOpacity
                    style={styles.deleteButton}
                    activeOpacity={0.85}
                    disabled={editControl.state === 'preparing'}
                    onPress={editControl.onDelete}
                    accessibilityRole="button"
                    accessibilityLabel="Eliminar árbol"
                  >
                    <MaterialIcons name="delete" size={getSecondaryIconSize()} color="white" />
                    <Text style={styles.deleteButtonText}>Eliminar árbol</Text>
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <View style={styles.errorContainer}>
                <MaterialIcons
                  name="error-outline"
                  size={getIconSize()}
                  color={colors.status.error}
                />
                <Text style={styles.errorText}>
                  No hay información disponible.
                  Verifique su conexión o intente nuevamente más tarde.
                </Text>
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
    );
    });

export default TreeDetailBottomSheet;
