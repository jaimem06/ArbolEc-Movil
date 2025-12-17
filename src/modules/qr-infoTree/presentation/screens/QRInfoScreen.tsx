import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Dimensions, SafeAreaView } from 'react-native';
import { NavigationProp, useNavigation } from '@react-navigation/native';
import { useRoute, RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { qrInfoScreenStyles as styles } from '../styles/QRInfoScreenStyles';
import { colors } from '@styles/theme';
import { MaterialIcons } from '@expo/vector-icons';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { scale } from '@styles/utils';
import { RootStackParamList } from '@navigation/AppNavigator';
import { SuccessAlert, ConfirmationAlert, WarningAlert } from '@components/Alerts'; 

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

type QRInfoRouteParams = {
  treeData: TreeDetailData;
};

const QRInfoScreen: React.FC = () => {
  const route = useRoute<RouteProp<{ QRInfo: QRInfoRouteParams }, 'QRInfo'>>();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const { treeData } = route.params;

  const isTablet = screenData.width >= 768;
  
  // Estados para alertas personalizadas
  const [reportConfirmAlert, setReportConfirmAlert] = useState(false);
  const [reportSuccessAlert, setReportSuccessAlert] = useState(false);
  const [viewMoreAlert, setViewMoreAlert] = useState(false);

  useEffect(() => {
    const onChange = (result: { window: any }) => {
      setScreenData(result.window);
    };
    
    const subscription = Dimensions.addEventListener('change', onChange);
    return () => subscription?.remove();
  }, []);

  const getHealthStatus = () => {
    if (!treeData?.properties.health) return 'Excelente';
    
    const { disease, pest, physicalProblem } = treeData.properties.health;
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

  const handleReportProblem = () => {
    setReportConfirmAlert(true);
  };

  const handleReportConfirm = () => {
    setReportConfirmAlert(false);
    setReportSuccessAlert(true);
  };

  const handleGoToLocation = () => {
    const latRaw = (treeData as any).lat ?? (treeData.properties as any).lat;
    const lngRaw = (treeData as any).lng ?? (treeData.properties as any).lng;
    const lat = typeof latRaw === 'string' ? Number(latRaw) : latRaw;
    const lng = typeof lngRaw === 'string' ? Number(lngRaw) : lngRaw;

    if (!isNaN(lat) && !isNaN(lng)) {
      navigation.navigate('MainTabs', {
        screen: 'Map',
        params: { centerLat: lat, centerLng: lng },
      });
    } else {
      // Fallback: pasa el id para centrar en el mapa al cargar
      navigation.navigate('MainTabs', {
        screen: 'Map',
        params: { targetId: treeData.properties.id },
      });
    }
  };

  return (
    <View style={styles.container}>
      {/* Header con safe area */}
      <View style={[
        styles.headerBar,
        { 
          paddingTop: insets.top + 8,
          minHeight: insets.top + 56
        }
      ]}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
        >
          <View style={styles.backButtonContainer}>
            <MaterialIcons name="arrow-back" size={scale(24)} color={colors.primary.green} />
          </View>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]}>
          Información del Árbol
        </Text>
      </View>

      <ScrollView 
        style={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header principal */}
        <View style={styles.heroHeader}>
          <View style={styles.titleRow}>
            <View style={styles.treeIconContainer}>
              <MaterialCommunityIcons 
                name="tree" 
                size={isTablet ? scale(32) : scale(26)} 
                color={colors.primary.green} 
              />
            </View>
            <View style={styles.titleContent}>
              <Text style={[
                styles.commonName,
                isTablet && styles.commonNameTablet
              ]}>
                {treeData.properties.specie?.commonName || 'Especie no identificada'}
              </Text>
              <Text style={[
                styles.scientificName,
                isTablet && styles.scientificNameTablet
              ]}>
                {treeData.properties.specie?.scientificName || 'N/A'}
              </Text>
            </View>
          </View>
          
          {/* Estado de salud y código */}
          <View style={[
            styles.statusRow,
            isTablet && { justifyContent: 'space-between', paddingHorizontal: scale(8) }
          ]}>
            <View style={[
              styles.healthStatusBadge,
              { backgroundColor: getHealthColor() },
              isTablet && { 
                paddingHorizontal: scale(16), 
                paddingVertical: scale(8),
                minWidth: scale(120)
              }
            ]}>
              <MaterialIcons 
                name="health-and-safety" 
                size={isTablet ? scale(14) : scale(16)} 
                color="white" 
              />
              <Text style={[
                styles.healthStatusText,
                isTablet && { fontSize: scale(10), marginLeft: scale(6) }
              ]}>
                {getHealthStatus()}
              </Text>
            </View>
            
            <View style={[
              styles.codeTag,
              isTablet && { 
                paddingHorizontal: scale(16), 
                paddingVertical: scale(8),
                minWidth: scale(120)
              }
            ]}>
              <MaterialIcons 
                name="qr-code" 
                size={isTablet ? scale(12) : scale(14)} 
                color={colors.primary.green} 
              />
              <Text style={[
                styles.codeTagText,
                isTablet && { fontSize: scale(10), marginLeft: scale(6) }
              ]}>
                {treeData.properties.code || 'Sin código'}
              </Text>
            </View>
          </View>
        </View>

        {/* Estadísticas principales */}
        <View style={styles.statsContainer}>
          <View style={[styles.statCard, isTablet && styles.statCardTablet]}>
            <MaterialIcons name="straighten" size={scale(24)} color={colors.primary.green} />
            <Text style={styles.statLabel}>Diámetro</Text>
            <Text style={[styles.statValue, isTablet && styles.statValueTablet]}>
              {treeData.properties.diameter || 'N/A'}
            </Text>
          </View>
          
          <View style={[styles.statCard, isTablet && styles.statCardTablet]}>
            <MaterialIcons name="height" size={scale(24)} color={colors.primary.green} />
            <Text style={styles.statLabel}>Altura</Text>
            <Text style={[styles.statValue, isTablet && styles.statValueTablet]}>
              {treeData.properties.totalHeight || 'N/A'}
            </Text>
          </View>
          
          <View style={[styles.statCard, isTablet && styles.statCardTablet]}>
            <MaterialCommunityIcons name="molecule-co2" size={scale(24)} color={colors.primary.green} />
            <Text style={styles.statLabel}>Carbono</Text>
            <Text style={[styles.statValue, isTablet && styles.statValueTablet]}>
              {treeData.properties.carbonStored || 'N/A'}
            </Text>
          </View>
        </View>

        {/* Información adicional */}
        <View style={styles.infoSection}>
          <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>
            Información General
          </Text>
          
          <View style={styles.infoItem}>
            <MaterialIcons name="forest" size={scale(18)} color={colors.primary.green} />
            <Text style={styles.infoLabel}>Familia:</Text>
            <Text style={styles.infoValue}>{treeData.properties.specie?.family || 'N/A'}</Text>
          </View>
          
          <View style={styles.infoItem}>
            <MaterialIcons name="location-on" size={scale(18)} color={colors.primary.green} />
            <Text style={styles.infoLabel}>Sitio:</Text>
            <Text style={styles.infoValue}>{treeData.properties.site?.name || 'N/A'}</Text>
          </View>
          
          <View style={styles.infoItem}>
            <MaterialIcons name="map" size={scale(18)} color={colors.primary.green} />
            <Text style={styles.infoLabel}>Sección:</Text>
            <Text style={styles.infoValue}>{treeData.properties.site?.section || 'N/A'}</Text>
          </View>
        </View>

        {/* Problemas de salud */}
        {(treeData.properties.health?.disease > 0 || 
          treeData.properties.health?.pest > 0 || 
          treeData.properties.health?.physicalProblem > 0 || 
          treeData.properties.health?.risks) && (
          <View style={styles.healthSection}>
            <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>
              Estado de Salud
            </Text>
            
            <View style={styles.healthTags}>
              {treeData.properties.health?.disease > 0 && (
                <View style={styles.healthTag}>
                  <MaterialIcons name="coronavirus" size={scale(16)} color="white" />
                  <Text style={styles.healthTagText}>Enfermedad</Text>
                  <Text style={styles.healthTagSuperscript}>
                    {treeData.properties.health.disease}
                  </Text>
                </View>
              )}
              
              {treeData.properties.health?.pest > 0 && (
                <View style={[styles.healthTag, { backgroundColor: colors.status.warning }]}>
                  <MaterialCommunityIcons name="bacteria" size={scale(16)} color="white" />
                  <Text style={styles.healthTagText}>Plaga</Text>
                  <Text style={styles.healthTagSuperscript}>
                    {treeData.properties.health.pest}
                  </Text>
                </View>
              )}
              
              {treeData.properties.health?.physicalProblem > 0 && (
                <View style={styles.healthTag}>
                  <MaterialIcons name="warning" size={scale(16)} color="white" />
                  <Text style={styles.healthTagText}>Problema Físico</Text>
                  <Text style={styles.healthTagSuperscript}>
                    {treeData.properties.health.physicalProblem}
                  </Text>
                </View>
              )}
              
              {treeData.properties.health?.risks && treeData.properties.health.risks !== '' && (
                <View style={styles.healthTagWarning}>
                  <MaterialIcons name="priority-high" size={scale(16)} color="white" />
                  <Text style={styles.healthTagText}>
                    Riesgos: {treeData.properties.health.risks}
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Footer */}
        <View style={styles.footer}>
          <View style={styles.buttonRow}>            
            <TouchableOpacity 
              style={styles.reportButton}
              onPress={handleReportProblem}
              activeOpacity={0.8}
            >
              <MaterialIcons name="report" size={scale(16)} color={colors.text.white} />
              <Text style={styles.reportButtonText}>Reportar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.reportButton}
              onPress={handleGoToLocation}
              activeOpacity={0.8}
            >
              <MaterialIcons name="location-searching" size={scale(16)} color={colors.text.white} />
              <Text style={styles.reportButtonText}>Ir a la Ubicación</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Alertas Personalizadas */}
      <ConfirmationAlert
        visible={reportConfirmAlert}
        title="Reportar Problema"
        message={`¿Deseas reportar un problema con el árbol ${treeData.properties.code}?`}
        onCancel={() => setReportConfirmAlert(false)}
        onConfirm={handleReportConfirm}
        cancelText="Cancelar"
        confirmText="Reportar"
        variant="warning"
      />

      <SuccessAlert
        visible={reportSuccessAlert}
        title="Reporte Enviado"
        message="Tu reporte ha sido enviado exitosamente."
        onClose={() => setReportSuccessAlert(false)}
      />
    </View>
  );
};

export default QRInfoScreen;