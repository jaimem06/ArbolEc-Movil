import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, Animated, PanResponder, Platform, ActivityIndicator, useWindowDimensions } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { treeDetailBottomSheetStyles as styles } from './TreeDetailBottomSheetStyles';
import { colors } from '@styles/theme';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { moderateScale, scale } from '@styles/utils';

const COPIED_FEEDBACK_DURATION = 1500;

export interface TreeDetailData {
  properties: {
    id: string; code: string;
    specie: { commonName: string; scientificName: string; family: string; };
    site: { name: string; section: string; };
    diameter: string; totalHeight: string; carbonStored: string;
    health: { disease: number; pest: number; physicalProblem: number; risks: string; };
    corrections?: { id?: string; texto: string }[];
  };
}

export type TreeEditControlState = 'checking' | 'download' | 'preparing' | 'ready';

export interface TreeEditControl {
  state: TreeEditControlState;
  // false ⇒ solo se muestra Editar (sin Descargar): borrador local sin datos en backend.
  downloadable: boolean;
  onPrepare: () => void;
  onEdit: () => void;
}

interface TreeDetailProps {
  visible: boolean;
  onClose: () => void;
  data: TreeDetailData | null;
  loadingDetail: boolean;
  // Botón opcional de descarga/edición en el header. Si no se pasa, el panel es solo lectura.
  editControl?: TreeEditControl;
}

const PHONE_BREAKPOINT = 768;
const VELOCITY_THRESHOLD = 0.55;

const TreeDetailBottomSheet: React.FC<TreeDetailProps> = ({
  visible,
  onClose,
  data,
  loadingDetail,
  editControl,
}) => {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isTablet = screenWidth >= PHONE_BREAKPOINT;
  const dragHandleHeight = isTablet ? 112 : 88;
  const closeThreshold = isTablet ? 108 : 72;
  const closeButtonSize = isTablet ? 56 : 48;
  const closeButtonIconSize = isTablet ? moderateScale(28, 0.25) : moderateScale(24, 0.25);
  const dragIndicatorWidth = isTablet ? 76 : 64;
  const dragIndicatorHeight = isTablet ? 6 : 5;
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;
  const [codeCopied, setCodeCopied] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const copiedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      setCodeCopied(false);
      if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
    }
  }, [visible]);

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
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: 0, tension: 100, friction: 8, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, tension: 100, friction: 8, useNativeDriver: true })
      ]).start();
    } else {
      translateY.setValue(screenHeight); opacity.setValue(0); scaleAnim.setValue(0.95);
    }
  }, [visible, screenHeight, opacity, translateY, scaleAnim]);

  const closeModal = useCallback(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: screenHeight, duration: 250, useNativeDriver: true }),
      Animated.timing(scaleAnim, { toValue: 0.95, duration: 250, useNativeDriver: true })
    ]).start(onClose);
  }, [onClose, opacity, translateY, scaleAnim, screenHeight]);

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

  const panResponder = useMemo(
    () => PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) =>
        gestureState.numberActiveTouches === 1 &&
        gestureState.dy > 4 &&
        Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.numberActiveTouches !== 1) return;

        if (gestureState.dy > 0) {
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
    })
  , [closeModal, closeThreshold, opacity, screenHeight, translateY]);

  // Responsive sizes
  const getIconSize = () => scale(38);
  const getSecondaryIconSize = () => scale(22);
  const getSuperscriptSize = () => {
    return isTablet ? scale(8) : scale(10);
  };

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
            { transform: [{ translateY }, { scale: scaleAnim }] },
          ]}
        >
          {/* Drag Handle */}
          <View
            style={[styles.dragHandle, { height: dragHandleHeight }]}
            {...panResponder.panHandlers}
          >
            <View
              pointerEvents="none"
              style={[
                styles.dragIndicator,
                {
                  width: dragIndicatorWidth,
                  height: dragIndicatorHeight,
                  borderRadius: dragIndicatorHeight / 2,
                },
              ]}
            />
            <TouchableOpacity
              style={[
                styles.closeButton,
                {
                  width: closeButtonSize,
                  height: closeButtonSize,
                  borderRadius: closeButtonSize / 2,
                  marginTop: -closeButtonSize / 2,
                },
              ]}
              activeOpacity={0.75}
              hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
              accessibilityRole="button"
              accessibilityLabel="Cerrar detalle del árbol"
              onPress={closeModal}
            >
              <MaterialIcons name="close" size={closeButtonIconSize} color={colors.primary.green} />
            </TouchableOpacity>
          </View>

          {/* ScrollView */}
          <ScrollView
            ref={scrollViewRef}
            showsVerticalScrollIndicator={false}
            bounces={Platform.OS === 'ios'}
            contentContainerStyle={styles.scrollContent}
            scrollEnabled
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
                    {editControl && (
                      <View style={styles.editControlGroup}>
                        {editControl.state === 'checking' ? (
                          // Resolviendo el tipo de marcador: un único spinner (evita parpadeo
                          // entre "Descargar+Editar" y "solo Editar").
                          <View style={styles.editControlButton}>
                            <ActivityIndicator size="small" color="white" />
                          </View>
                        ) : (
                          <>
                            {/* Descargar: solo para árboles con datos en backend; fuerza re-traerlos. */}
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
                                    <Text style={styles.editControlText}>Descargar</Text>
                                  </>
                                )}
                              </TouchableOpacity>
                            )}

                            {/* Editar: si es descargable, habilitado solo con datos completos
                                (state 'ready'); si no (borrador local), siempre habilitado. */}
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
                              <Text style={styles.editControlText}>Editar</Text>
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
                  <TouchableOpacity
                    style={styles.actionButton}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons
                      name="visibility"
                      size={getSecondaryIconSize()}
                      color="white"
                    />
                    <Text style={styles.actionButtonText}>Ver más</Text>
                  </TouchableOpacity>
                </View>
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
};

export default TreeDetailBottomSheet;
