import React, { useEffect, useState } from 'react';
import { 
  View, 
  Text, 
  TouchableOpacity, 
  ScrollView, 
  Dimensions, 
  Modal, 
  TextInput,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { NavigationProp, useNavigation } from '@react-navigation/native';
import { useRoute, RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { qrInfoScreenStyles as styles } from '../styles/QRInfoScreenStyles';
import { colors } from '@styles/theme';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { scale } from '@styles/utils';
import { RootStackParamList } from '@navigation/AppNavigator';
import { SuccessAlert } from '@components/Alerts'; 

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

const ISSUE_TYPES = ['Enfermedad', 'Plaga', 'Daño Físico', 'Riesgo', 'Otro'];

const QRInfoScreen: React.FC = () => {
  const route = useRoute<RouteProp<{ QRInfo: QRInfoRouteParams }, 'QRInfo'>>();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const { treeData } = route.params;

  const isTablet = screenData.width >= 768;
  
  // Estados para el Modal de Reporte
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportSuccessAlert, setReportSuccessAlert] = useState(false);
  
  // Estados del formulario
  const [selectedIssue, setSelectedIssue] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [description, setDescription] = useState('');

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

  const handleSubmitReport = () => {
    // Aquí se conectaría con el backend en el futuro
    setReportModalVisible(false);
    setReportSuccessAlert(true);
    // Limpiar formulario
    setSelectedIssue('');
    setContactInfo('');
    setDescription('');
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
          <TouchableOpacity 
            style={styles.mainButton}
            onPress={() => setReportModalVisible(true)}
            activeOpacity={0.8}
          >
            <MaterialIcons name="report-problem" size={scale(20)} color="#FFFFFF" />
            <Text style={styles.mainButtonText}>Reportar Incidencia</Text>
          </TouchableOpacity>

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

      {/* Modern Report Modal Form */}
      <Modal
        visible={reportModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setReportModalVisible(false)}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContainer}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <MaterialIcons name="campaign" size={scale(40)} color={colors.primary.green} />
                <Text style={styles.modalTitle}>Reportar Incidencia</Text>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Tipo de Problema</Text>
                <View style={styles.pillContainer}>
                  {ISSUE_TYPES.map((type) => (
                    <TouchableOpacity
                      key={type}
                      style={[styles.pill, selectedIssue === type && styles.pillActive]}
                      onPress={() => setSelectedIssue(type)}
                    >
                      <Text style={[styles.pillText, selectedIssue === type && styles.pillTextActive]}>
                        {type}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Tu Nombre / Contacto (Opcional)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ej. Juan Pérez o juan@correo.com"
                  placeholderTextColor={colors.text.tertiary}
                  value={contactInfo}
                  onChangeText={setContactInfo}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Descripción del Problema</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Describe lo que observas en el árbol..."
                  placeholderTextColor={colors.text.tertiary}
                  multiline
                  numberOfLines={4}
                  value={description}
                  onChangeText={setDescription}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Evidencia Fotográfica</Text>
                <TouchableOpacity style={styles.photoPlaceholder} activeOpacity={0.7}>
                  <MaterialIcons name="add-a-photo" size={scale(32)} color={colors.primary.green} />
                  <Text style={styles.photoPlaceholderText}>Adjuntar Foto</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.modalFooter}>
                <TouchableOpacity 
                  style={[styles.modalButton, styles.modalButtonCancel]} 
                  onPress={() => setReportModalVisible(false)}
                >
                  <Text style={styles.modalButtonText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.modalButton, styles.modalButtonSubmit]} 
                  onPress={handleSubmitReport}
                >
                  <Text style={[styles.modalButtonText, styles.modalButtonTextSubmit]}>Enviar</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <SuccessAlert
        visible={reportSuccessAlert}
        title="Reporte Enviado"
        message="Gracias por tu colaboración. Tu reporte ha sido registrado exitosamente."
        onClose={() => setReportSuccessAlert(false)}
      />
    </View>
  );
};

export default QRInfoScreen;