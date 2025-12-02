import React, { useState } from 'react';
import {
  View,
  TouchableOpacity,
  Image,
  Modal,
  TouchableWithoutFeedback,
  Text,
  Platform,
  StyleSheet,
} from 'react-native';

type LightingPreset = 'day' | 'night' | 'dawn' | 'dusk';

const presetIcons: Record<LightingPreset, any> = {
  day: require('../../assets/Lighting/dia.png'),
  night: require('../../assets/Lighting/anochecer.png'),
  dawn: require('../../assets/Lighting/amanecer.png'),
  dusk: require('../../assets/Lighting/atardecer.png'),
};

const presetLabels: Record<LightingPreset, string> = {
  day: 'Día',
  night: 'Noche',
  dawn: 'Amanecer',
  dusk: 'Atardecer',
};

type LightingSelectorProps = {
  preset: LightingPreset;
  onSelectPreset: (preset: LightingPreset) => void;
};

export default function LightingSelector({ preset, onSelectPreset }: LightingSelectorProps) {
  const [modalVisible, setModalVisible] = useState(false);

  const handleSelectPreset = (key: LightingPreset) => {
    onSelectPreset(key);
    setModalVisible(false);
  };

  return (
    <>
      <View style={styles.fabContainer}>
        <TouchableOpacity style={styles.fabButton} onPress={() => setModalVisible(true)}>
          <Image source={presetIcons[preset]} style={styles.icon} />
        </TouchableOpacity>
      </View>

      <Modal
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setModalVisible(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Iluminación</Text>
              </View>
              {(['day', 'night', 'dawn', 'dusk'] as LightingPreset[]).map((key) => (
                <TouchableOpacity
                  key={key}
                  style={[styles.option, preset === key && styles.selectedOption]}
                  onPress={() => handleSelectPreset(key)}
                >
                  <View style={styles.optionContent}>
                    <Image source={presetIcons[key]} style={[styles.icon, styles.optionIcon]} />
                    <Text style={[styles.optionText, preset === key && styles.selectedOptionText]}>
                      {presetLabels[key]}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </>
  );
};

const theme = {
  colors: {
    primary: { dark: '#2A2A2A', green: '#A0E67E' },
    white: '#FFFFFF',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  borderRadius: { sm: 4, lg: 12 },
  typography: {
    fontSize: { sm: 14 },
    fontWeight: { medium: '500' as '500', bold: '700' as '700' },
  },
};

const styles = StyleSheet.create({
  fabContainer: {
    position: 'absolute',
    top: 50,
    left: theme.spacing.lg,
    zIndex: 30,
  },
  fabButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.colors.primary.dark,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.2)',
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 },
      android: { elevation: 8 },
    }),
  },
  icon: { width: 28, height: 28 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  modalContent: {
    position: 'absolute',
    top: 105,
    left: theme.spacing.lg,
    backgroundColor: theme.colors.primary.dark,
    borderRadius: theme.borderRadius.lg,
    paddingVertical: theme.spacing.sm,
    minWidth: 150,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.15)',
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 16 },
      android: { elevation: 12 },
    }),
  },
  modalHeader: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(160, 230, 126, 0.2)',
    marginBottom: theme.spacing.xs,
  },
  modalTitle: {
    color: theme.colors.primary.green,
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.bold,
    textAlign: 'center',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    marginHorizontal: theme.spacing.xs,
    borderRadius: theme.borderRadius.sm,
  },
  selectedOption: {
    backgroundColor: theme.colors.primary.green,
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  optionIcon: {
    marginRight: theme.spacing.sm,
    width: 24,
    height: 24,
  },
  optionText: {
    color: theme.colors.primary.green,
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.medium,
  },
  selectedOptionText: {
    color: theme.colors.primary.dark,
    fontWeight: theme.typography.fontWeight.bold,
  },
});
