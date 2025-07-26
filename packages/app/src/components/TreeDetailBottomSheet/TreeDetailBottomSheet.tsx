import React from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, TouchableWithoutFeedback } from 'react-native';
import { treeDetailBottomSheetStyles as styles } from './TreeDetailBottomSheetStyles';
import { colors } from '@styles/theme';
import { MaterialIcons } from '@expo/vector-icons';
import { MaterialCommunityIcons } from '@expo/vector-icons';

// Nueva interfaz para los datos del detalle del árbol,
// adaptada para coincidir con la estructura que construiremos en mapService.ts
export interface TreeDetailData {
  properties: {
    id: string;
    code: string;
    specie: {
      commonName: string; // "CEIBO"
      scientificName: string; // "Ceiba trischistandra (A.Gray) Bakh."
      family: string; // "Malvaceae"
    };
    site: {
      name: string; // "Río Zamora y Río Malacatos"
      section: string; // "Av. Emiliano Ortega"
    };
    diameter: string; // "110.45 cm"
    totalHeight: string; // "13.68 m"
    carbonStored: string; // "Sin estimar"
    health: {
      disease: number; // 1
      pest: number; // 1
      physicalProblem: number; // 3
      risks: string; // "B"
    };
  };
}

interface TreeDetailProps {
  visible: boolean;
  onClose: () => void;
  data: TreeDetailData | null;
  loadingDetail: boolean;
}

const TreeDetailBottomSheet: React.FC<TreeDetailProps> = ({ visible, onClose, data, loadingDetail }) => {
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.container}>
              <TouchableOpacity style={styles.closeButton} onPress={onClose}>
                <MaterialIcons name="close" size={24} color="#666" />
              </TouchableOpacity>
              <ScrollView>
                {loadingDetail ? (
                  <Text style={styles.loadingText}>Cargando detalle...</Text>
                ) : data ? (
                  <>
                    <View style={styles.header}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <MaterialCommunityIcons name="tree" size={22} color={colors.primary.green} />
                        <Text style={styles.commonName}>{data.properties.specie?.commonName || 'N/A'}</Text>
                      </View>
                      <Text style={styles.scientificName}>{data.properties.specie?.scientificName || 'N/A'}</Text>
                    </View>

                    <View style={styles.statsRow}>
                      <View style={styles.statBox}>
                        <Text style={styles.statLabel}>Diámetro</Text>
                        <Text style={styles.statValueGreen}>{data.properties.diameter || 'Sin estimar'}</Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={styles.statLabel}>Altura total</Text>
                        <Text style={styles.statValueGreen}>{data.properties.totalHeight || 'Sin estimar'}</Text>
                      </View>
                      <View style={styles.statBox}>
                        <Text style={styles.statLabel}>Carbono Alm.</Text>
                        <Text style={styles.statValueGreen}>{data.properties.carbonStored || 'Sin estimar'}</Text>
                      </View>
                    </View>

                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Familia:</Text>
                      <Text style={styles.infoValue}>{data.properties.specie?.family || 'N/A'}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Sitio:</Text>
                      <Text style={styles.infoValue}>{data.properties.site?.name || 'N/A'}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Sección:</Text>
                      <Text style={styles.infoValue}>{data.properties.site?.section || 'N/A'}</Text>
                    </View>

                    <View style={styles.healthContainer}>
                      {data.properties.health?.disease > 0 && (
                        <View style={styles.healthTag}>
                          <Text style={styles.healthTagText}>Enfermedad</Text>
                          <View style={styles.healthBadge}>
                            <Text style={styles.healthBadgeText}>{data.properties.health.disease}</Text>
                          </View>
                        </View>
                      )}
                      {data.properties.health?.pest > 0 && (
                        <View style={styles.healthTag}>
                          <Text style={styles.healthTagText}>Plaga</Text>
                          <View style={styles.healthBadge}>
                            <Text style={styles.healthBadgeText}>{data.properties.health.pest}</Text>
                          </View>
                        </View>
                      )}
                      {data.properties.health?.physicalProblem > 0 && (
                        <View style={styles.healthTag}>
                          <Text style={styles.healthTagText}>Problema físico</Text>
                          <View style={styles.healthBadge}>
                            <Text style={styles.healthBadgeText}>{data.properties.health.physicalProblem}</Text>
                          </View>
                        </View>
                      )}
                      {data.properties.health?.risks && (data.properties.health.risks !== '') && (
                        <View style={styles.healthTagYellow}>
                          <Text style={styles.healthTagText}>Riesgos</Text>
                          <View style={styles.healthBadge}>
                            <Text style={styles.healthBadgeText}>{data.properties.health.risks}</Text>
                          </View>
                        </View>
                      )}
                    </View>

                    <View style={styles.footer}>
                      <Text style={styles.codeText}>Código: {data.properties.code || 'N/A'}</Text>
                      <TouchableOpacity style={styles.viewMoreButton}>
                        <Text style={styles.viewMoreButtonText}>Ver más</Text>
                      </TouchableOpacity>
                      <MaterialIcons name="qr-code" size={24} color="#666" />
                    </View>
                  </>
                ) : (
                  <Text style={styles.infoValue}>No hay información disponible.</Text>
                )}
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

export default TreeDetailBottomSheet;