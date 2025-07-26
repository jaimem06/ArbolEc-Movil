import React, { useRef, useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, Animated, Dimensions, PanResponder, } from 'react-native';
import { treeDetailBottomSheetStyles as styles } from './TreeDetailBottomSheetStyles';
import { colors } from '@styles/theme';
import { MaterialIcons } from '@expo/vector-icons';
import { MaterialCommunityIcons } from '@expo/vector-icons';

export interface TreeDetailData {
  properties: {
    id: string;
    code: string;
    specie: {
      commonName: string;
      scientificName: string;
      family: string;
    };
    site: {
      name: string;
      section: string;
    };
    diameter: string;
    totalHeight: string;
    carbonStored: string;
    health: {
      disease: number;
      pest: number;
      physicalProblem: number;
      risks: string;
    };
  };
}

interface TreeDetailProps {
  visible: boolean;
  onClose: () => void;
  data: TreeDetailData | null;
  loadingDetail: boolean;
}

const { height: screenHeight } = Dimensions.get('window');

const TreeDetailBottomSheet: React.FC<TreeDetailProps> = ({ visible, onClose, data, loadingDetail }) => {
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.95)).current;
  const [screenData, setScreenData] = useState(Dimensions.get('window'));

  const isTablet = screenData.width >= 768;

  useEffect(() => {
    const onChange = (result: { window: any }) => {
      setScreenData(result.window);
    };
    
    const subscription = Dimensions.addEventListener('change', onChange);
    return () => subscription?.remove();
  }, []);

  useEffect(() => {
    if (visible) {
      // Animación de entrada
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // Reset values
      translateY.setValue(screenHeight);
      opacity.setValue(0);
      scale.setValue(0.95);
    }
  }, [visible]);

  const closeModal = () => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: screenHeight,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 0.95,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  };

  const getHealthStatus = () => {
    if (!data?.properties.health) return 'Excelente';
    
    const { disease, pest, physicalProblem } = data.properties.health;
    const totalIssues = disease + pest + physicalProblem;
    
    if (totalIssues === 0) return 'Excelente';
    if (totalIssues <= 2) return 'Bueno';
    if (totalIssues <= 4) return 'Regular';
    return 'Crítico';
  };

  const getHealthColor = () => {
    const status = getHealthStatus();
    switch (status) {
      case 'Excelente': return colors.status.success;
      case 'Bueno': return colors.primary.green;
      case 'Regular': return colors.status.warning;
      case 'Crítico': return colors.status.error;
      default: return colors.status.success;
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return gestureState.dy > 0 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
      },
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dy > 0) {
          translateY.setValue(gestureState.dy);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy > 100 || gestureState.vy > 0.5) {
          closeModal();
        } else {
          Animated.spring(translateY, {
            toValue: 0,
            tension: 100,
            friction: 8,
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="none"
      transparent={true}
      onRequestClose={closeModal}
      statusBarTranslucent
    >
      <Animated.View style={[styles.overlay, { opacity }]}>        
        <Animated.View
          style={[
            styles.container,
            isTablet && styles.containerTablet,
            {
              transform: [
                { translateY },
                { scale }
              ],
            },
          ]}
          {...panResponder.panHandlers}
        >
          {/* Handle de arrastre */}
          <View style={styles.dragHandle} />

          <ScrollView 
            showsVerticalScrollIndicator={false}
            bounces={false}
            contentContainerStyle={styles.scrollContent}
            scrollEnabled={true}
          >
            {loadingDetail ? (
              <View style={styles.loadingContainer}>
                <MaterialCommunityIcons name="tree" size={48} color={colors.primary.green} />
                <Text style={[styles.loadingText, isTablet && styles.loadingTextTablet]}>
                  Cargando detalles del árbol...
                </Text>
              </View>
            ) : data ? (
              <>
                {/* Header con información principal */}
                <View style={styles.header}>
                  <View style={styles.titleRow}>
                    <View style={styles.treeIconContainer}>
                      <MaterialCommunityIcons 
                        name="tree" 
                        size={isTablet ? 32 : 26} 
                        color={colors.primary.green} 
                      />
                    </View>
                    <View style={styles.titleContent}>
                      <Text style={[
                        styles.commonName,
                        isTablet && styles.commonNameTablet
                      ]}>
                        {data.properties.specie?.commonName || 'Especie no identificada'}
                      </Text>
                      <Text style={[
                        styles.scientificName,
                        isTablet && styles.scientificNameTablet
                      ]}>
                        {data.properties.specie?.scientificName || 'N/A'}
                      </Text>
                    </View>
                  </View>
                  
                  {/* Estado de salud */}
                  <View style={[
                    styles.healthStatusBadge,
                    { backgroundColor: getHealthColor() }
                  ]}>
                    <MaterialIcons name="health-and-safety" size={16} color="white" />
                    <Text style={styles.healthStatusText}>{getHealthStatus()}</Text>
                  </View>
                </View>

                {/* Estadísticas principales */}
                <View style={styles.statsContainer}>
                  <View style={[styles.statCard, isTablet && styles.statCardTablet]}>
                    <MaterialIcons name="straighten" size={20} color={colors.primary.green} />
                    <Text style={styles.statLabel}>Diámetro</Text>
                    <Text style={[styles.statValue, isTablet && styles.statValueTablet]}>
                      {data.properties.diameter || 'N/A'}
                    </Text>
                  </View>
                  
                  <View style={[styles.statCard, isTablet && styles.statCardTablet]}>
                    <MaterialIcons name="height" size={20} color={colors.primary.green} />
                    <Text style={styles.statLabel}>Altura</Text>
                    <Text style={[styles.statValue, isTablet && styles.statValueTablet]}>
                      {data.properties.totalHeight || 'N/A'}
                    </Text>
                  </View>
                  
                  <View style={[styles.statCard, isTablet && styles.statCardTablet]}>
                    <MaterialCommunityIcons name="molecule-co2" size={20} color={colors.primary.green} />
                    <Text style={styles.statLabel}>Carbono</Text>
                    <Text style={[styles.statValue, isTablet && styles.statValueTablet]}>
                      {data.properties.carbonStored || 'N/A'}
                    </Text>
                  </View>
                </View>

                {/* Información adicional */}
                <View style={styles.infoSection}>
                  <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>
                    Información General
                  </Text>
                  
                  <View style={styles.infoItem}>
                    <MaterialIcons name="forest" size={18} color={colors.primary.green} />
                    <Text style={styles.infoLabel}>Familia:</Text>
                    <Text style={styles.infoValue}>{data.properties.specie?.family || 'N/A'}</Text>
                  </View>
                  
                  <View style={styles.infoItem}>
                    <MaterialIcons name="location-on" size={18} color={colors.primary.green} />
                    <Text style={styles.infoLabel}>Sitio:</Text>
                    <Text style={styles.infoValue}>{data.properties.site?.name || 'N/A'}</Text>
                  </View>
                  
                  <View style={styles.infoItem}>
                    <MaterialIcons name="map" size={18} color={colors.primary.green} />
                    <Text style={styles.infoLabel}>Sección:</Text>
                    <Text style={styles.infoValue}>{data.properties.site?.section || 'N/A'}</Text>
                  </View>
                </View>

                {/* Problemas de salud */}
                {(data.properties.health?.disease > 0 || 
                  data.properties.health?.pest > 0 || 
                  data.properties.health?.physicalProblem > 0 || 
                  data.properties.health?.risks) && (
                  <View style={styles.healthSection}>
                    <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>
                      Estado de Salud
                    </Text>
                    
                    <View style={styles.healthTags}>
                      {data.properties.health?.disease > 0 && (
                        <View style={styles.healthTag}>
                          <MaterialIcons name="coronavirus" size={16} color="white" />
                          <Text style={styles.healthTagText}>
                            Enfermedad
                          </Text>
                          <Text style={styles.healthTagSuperscript}>
                            {data.properties.health.disease}
                          </Text>
                        </View>
                      )}
                      
                      {data.properties.health?.pest > 0 && (
                        <View style={styles.healthTag}>
                          <MaterialCommunityIcons name="bacteria" size={16} color="white" />
                          <Text style={styles.healthTagText}>
                            Plaga
                          </Text>
                          <Text style={styles.healthTagSuperscript}>
                            {data.properties.health.pest}
                          </Text>
                        </View>
                      )}
                      
                      {data.properties.health?.physicalProblem > 0 && (
                        <View style={styles.healthTag}>
                          <MaterialIcons name="warning" size={16} color="white" />
                          <Text style={styles.healthTagText}>
                            Problema Físico
                          </Text>
                          <Text style={styles.healthTagSuperscript}>
                            {data.properties.health.physicalProblem}
                          </Text>
                        </View>
                      )}
                      
                      {data.properties.health?.risks && data.properties.health.risks !== '' && (
                        <View style={styles.healthTagWarning}>
                          <MaterialIcons name="priority-high" size={16} color="white" />
                          <Text style={styles.healthTagText}>
                            Riesgos: {data.properties.health.risks}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                )}

                {/* Footer con acciones */}
                <View style={styles.footer}>
                  <View style={styles.codeContainer}>
                    <MaterialIcons name="qr-code" size={20} color={colors.primary.green} />
                    <Text style={[styles.codeText, isTablet && styles.codeTextTablet]}>
                      {data.properties.code || 'Sin código'}
                    </Text>
                  </View>
                  
                  <TouchableOpacity 
                    style={[styles.actionButton, isTablet && styles.actionButtonTablet]}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons name="visibility" size={18} color="white" />
                    <Text style={styles.actionButtonText}>Ver más</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <View style={styles.errorContainer}>
                <MaterialIcons name="error-outline" size={48} color={colors.status.error} />
                <Text style={[styles.errorText, isTablet && styles.errorTextTablet]}>
                  No hay información disponible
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