import React from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { treeDetailBottomSheetStyles as styles } from './TreeDetailBottomSheetStyles';

interface Specie {
  id: string | null;
  name: string | null;
  family: any;
  pseudonym: any;
  classifier: string | null;
}

interface Site {
  id: string | null;
  name: string | null;
  type: string | null;
  siteAcronym: string | null;
  section: string | null;
  parish: any;
}

interface TreeDetailProps {
  visible: boolean;
  onClose: () => void;
  data: any | null;
}

const TreeDetailBottomSheet: React.FC<TreeDetailProps> = ({ visible, onClose, data }) => {
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.3)' }}>
        <View style={styles.container}>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeButtonText}>Cerrar</Text>
          </TouchableOpacity>
          <ScrollView>
            <Text style={styles.title}>Detalle del Árbol</Text>
            {data ? (
              <>
                <Text style={styles.label}>ID:</Text>
                <Text style={styles.value}>{data.properties?.id}</Text>
                <Text style={styles.label}>Código:</Text>
                <Text style={styles.value}>{data.properties?.code}</Text>
                <Text style={styles.label}>Verificado:</Text>
                <Text style={styles.value}>{data.properties?.treeVerified ? 'Sí' : 'No'}</Text>
                <Text style={styles.label}>Fecha de registro:</Text>
                <Text style={styles.value}>{data.properties?.dateLog || '-'}</Text>
                <Text style={styles.label}>Especie:</Text>
                <Text style={styles.value}>{data.properties?.specie?.name || '-'}</Text>
                <Text style={styles.label}>Sitio:</Text>
                <Text style={styles.value}>{data.properties?.site?.name || '-'}</Text>
                <Text style={styles.label}>Comentario:</Text>
                <Text style={styles.value}>{data.properties?.commit || '-'}</Text>
                {/* Puedes agregar más campos según lo que retorne tu backend */}
              </>
            ) : (
              <Text style={styles.value}>No hay información disponible.</Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export default TreeDetailBottomSheet;