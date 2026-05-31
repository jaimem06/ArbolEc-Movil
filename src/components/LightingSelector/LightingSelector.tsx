import React, { useState, memo } from 'react';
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
import { colors, typography, spacing, borderRadius } from '@styles/theme';

type LightingPreset = 'day' | 'night' | 'dawn' | 'dusk';

const presetIcons: Record<LightingPreset, any> = {
  day: require('../../assets/lighting/dia.png'),
  night: require('../../assets/lighting/anochecer.png'),
  dawn: require('../../assets/lighting/amanecer.png'),
  dusk: require('../../assets/lighting/atardecer.png'),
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

const LightingSelector = memo(function LightingSelector({ preset, onSelectPreset }: LightingSelectorProps) {
  const [modalVisible, setModalVisible] = useState(false);

  const handleSelectPreset = (key: LightingPreset) => {
    onSelectPreset(key);
    setModalVisible(false);
  };

  return (
    <>
      <TouchableOpacity style={styles.container} onPress={() => setModalVisible(true)}>
        <View style={styles.content}>
          <Image source={presetIcons[preset]} style={styles.iconImage} />
          <Text style={styles.text}>{presetLabels[preset]}</Text>
        </View>
      </TouchableOpacity>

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
                    <Image source={presetIcons[key]} style={[styles.optionIcon]} />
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
});

export default LightingSelector;

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: spacing.xl + spacing.lg + (Platform.OS === 'ios' ? 0 : 0),
    left: spacing.lg,
    zIndex: 20,
    backgroundColor: colors.primary.dark,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.base,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.2)',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
      },
      android: {
        elevation: 4,
      },
    }),
  },

  // Texto principal
  text: {
    color: colors.primary.green,
    fontWeight: typography.fontWeight.bold,
    fontSize: typography.fontSize.sm,
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },

  // Contenedor del contenido
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  iconImage: {
    width: 20,
    height: 20,
    marginRight: spacing.xs,
    resizeMode: 'contain',
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  modalContent: {
    position: 'absolute',
    top: spacing.xl + spacing.lg + 50, // Slightly adjusted relative to the button
    left: spacing.lg,
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.sm,
    minWidth: 150,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.15)',
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 16 },
      android: { elevation: 12 },
    }),
  },
  modalHeader: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(160, 230, 126, 0.2)',
    marginBottom: spacing.xs,
  },
  modalTitle: {
    color: colors.primary.green,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    textAlign: 'center',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginHorizontal: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  selectedOption: {
    backgroundColor: colors.primary.green,
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  optionIcon: {
    marginRight: spacing.sm,
    width: 24,
    height: 24,
    resizeMode: 'contain',
  },
  optionText: {
    color: colors.primary.green,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
  },
  selectedOptionText: {
    color: colors.primary.dark,
    fontWeight: typography.fontWeight.bold,
  },
});
