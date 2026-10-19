import React, { useEffect, useState } from 'react';
import { 
  View, 
  Text, 
  TouchableOpacity, 
  ScrollView, 
  Dimensions, 
} from 'react-native';
import { NavigationProp, useNavigation } from '@react-navigation/native';
import { useRoute, RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { qrInfoScreenStyles as styles } from '../styles/QRInfoScreenStyles';
import { colors } from '@styles/theme';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { scale } from '@styles/utils';
import { RootStackParamList } from '@navigation/AppNavigator';
import { isReportableTreeId } from '@modules/citizenReport/domain/reportRules';
import { StorageService } from '@utils/storage';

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
  /** Abierto desde la bandeja de reportes: no se ofrece crear otro reporte. */
  hideReport?: boolean;
};

const QRInfoScreen: React.FC = () => {
  const route = useRoute<RouteProp<{ QRInfo: QRInfoRouteParams }, 'QRInfo'>>();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const { treeData, hideReport } = route.params;
  // Modo prueba: no se reportan árboles (se resuelve al montar; mientras tanto, oculto).
  const [isTestMode, setIsTestMode] = useState<boolean | null>(null);

  const isTablet = screenData.width >= 768;
  const canReport = !hideReport && isTestMode === false && isReportableTreeId(treeData?.properties?.id);

  useEffect(() => {
    let active = true;
    StorageService.getPublicMode()
      .then((publicMode) => { if (active) setIsTestMode(publicMode); })
      .catch(() => { if (active) setIsTestMode(false); });
    return () => { active = false; };
  }, []);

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
    const totalIssues = (disease || 0) + (pest || 0) + (physicalProblem || 0);
    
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

  const handleReport = () => {
    const { id, code, specie } = treeData.properties;
    const commonName = specie?.commonName && specie.commonName !== 'N/A' ? specie.commonName : '';
    navigation.navigate('CitizenReport', {
      treeId: id,
      treeCode: code || undefined,
      specieName: commonName || specie?.scientificName || undefined,
    });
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
      navigation.navigate('MainTabs', {
        screen: 'Map',
        params: { targetId: treeData.properties.id },
      });
    }
  };

  return (
    <View style={styles.container}>
      {/* Header Bar */}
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
            <MaterialIcons name="arrow-back" size={scale(20)} color="#1E293B" />
          </View>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]}>
          Detalles del Árbol
        </Text>
      </View>

      <ScrollView 
        style={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Hero Header Symmetrical */}
        <View style={styles.heroHeader}>
          <View style={styles.treeIconContainer}>
            <MaterialCommunityIcons 
              name="tree" 
              size={scale(40)} 
              color={colors.primary.green} 
            />
          </View>
          
          <Text style={[styles.commonName, isTablet && styles.commonNameTablet]}>
            {treeData.properties.specie?.commonName || 'Especie no identificada'}
          </Text>
          <Text style={[styles.scientificName, isTablet && styles.scientificNameTablet]}>
            {treeData.properties.specie?.scientificName || 'N/A'}
          </Text>
          
          <View style={styles.statusRow}>
            <View style={[styles.healthStatusBadge, { backgroundColor: getHealthColor() }]}>
              <MaterialIcons name="health-and-safety" size={scale(14)} color="white" />
              <Text style={styles.healthStatusText}>{getHealthStatus()}</Text>
            </View>
            
            <View style={styles.codeTag}>
              <MaterialIcons name="qr-code" size={scale(14)} color={colors.primary.green} />
              <Text style={styles.codeTagText}>{treeData.properties.code || 'Sin código'}</Text>
            </View>
          </View>
        </View>

        {/* Stats Row Compact */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Diámetro</Text>
            <Text style={styles.statValue}>{treeData.properties.diameter || 'N/A'}</Text>
          </View>
          
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Altura</Text>
            <Text style={styles.statValue}>{treeData.properties.totalHeight || 'N/A'}</Text>
          </View>
          
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Carbono</Text>
            <Text style={styles.statValue}>{treeData.properties.carbonStored || 'N/A'}</Text>
          </View>
        </View>

        {/* Info Section - Modern Dividers */}
        <View style={styles.infoSection}>
          <Text style={styles.sectionTitle}>Detalles Taxonómicos</Text>
          
          <View style={styles.infoItem}>
            <View style={styles.infoLabelContainer}>
              <MaterialIcons name="category" size={scale(18)} color="#64748B" />
              <Text style={styles.infoLabel}>Familia</Text>
            </View>
            <Text style={styles.infoValue}>{treeData.properties.specie?.family || 'N/A'}</Text>
          </View>
          
          <View style={styles.infoItem}>
            <View style={styles.infoLabelContainer}>
              <MaterialIcons name="place" size={scale(18)} color="#64748B" />
              <Text style={styles.infoLabel}>Ubicación</Text>
            </View>
            <Text style={styles.infoValue}>{treeData.properties.site?.name || 'N/A'}</Text>
          </View>
          
          <View style={styles.infoItem}>
            <View style={styles.infoLabelContainer}>
              <MaterialIcons name="layers" size={scale(18)} color="#64748B" />
              <Text style={styles.infoLabel}>Sección</Text>
            </View>
            <Text style={styles.infoValue}>{treeData.properties.site?.section || 'N/A'}</Text>
          </View>
        </View>

        {/* Health Tags - Modern List */}
        {(treeData.properties.health?.disease > 0 || 
          treeData.properties.health?.pest > 0 || 
          treeData.properties.health?.physicalProblem > 0) && (
          <View style={styles.healthSection}>
            <Text style={styles.sectionTitle}>Alertas de Salud</Text>
            <View style={styles.healthTags}>
              {treeData.properties.health?.disease > 0 && (
                <View style={styles.healthTag}>
                  <MaterialIcons name="error-outline" size={scale(20)} color="#991B1B" />
                  <Text style={styles.healthTagText}>Enfermedad detectada ({treeData.properties.health.disease})</Text>
                </View>
              )}
              {treeData.properties.health?.pest > 0 && (
                <View style={[styles.healthTag, { backgroundColor: '#FFFBEB', borderColor: '#FEF3C7' }]}>
                  <MaterialIcons name="bug-report" size={scale(20)} color="#92400E" />
                  <Text style={[styles.healthTagText, { color: '#92400E' }]}>Plaga identificada ({treeData.properties.health.pest})</Text>
                </View>
              )}
              {treeData.properties.health?.physicalProblem > 0 && (
                <View style={styles.healthTag}>
                  <MaterialIcons name="warning-amber" size={scale(20)} color="#991B1B" />
                  <Text style={styles.healthTagText}>Daño físico visible ({treeData.properties.health.physicalProblem})</Text>
                </View>
              )}
            </View>
          </View>
        )}


        {/* Footer Actions */}
        <View style={styles.footer}>
          {canReport && (
            <TouchableOpacity 
              style={styles.mainButton}
              onPress={handleReport}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <MaterialIcons name="report-problem" size={scale(20)} color="#FFFFFF" />
              <Text style={styles.mainButtonText}>Reportar un problema</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={handleGoToLocation}
            activeOpacity={0.8}
          >
            <MaterialIcons name="location-searching" size={scale(20)} color="#475569" />
            <Text style={styles.secondaryButtonText}>Ver en el Mapa</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

export default QRInfoScreen;