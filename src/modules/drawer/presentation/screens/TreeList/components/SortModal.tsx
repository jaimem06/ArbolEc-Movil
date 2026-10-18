import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { borderRadius, spacing } from '@styles/theme';
import type { TreeSort } from '../data/treeListService';
import { LIST_COLORS, SORT_OPTIONS } from './treeListUi';

interface SortModalProps {
  visible: boolean;
  value: TreeSort;
  onSelect: (sort: TreeSort) => void;
  onClose: () => void;
}

export default function SortModal({ visible, value, onSelect, onClose }: SortModalProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose} accessibilityLabel="Cerrar">
        {/* Absorbe los toques en la hoja: solo el fondo oscuro cierra. */}
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]} onStartShouldSetResponder={() => true}>
          <Text style={styles.title}>Ordenar por</Text>
          {SORT_OPTIONS.map((option) => {
            const active = option.value === value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.option, active && styles.optionActive]}
                onPress={() => {
                  onSelect(option.value);
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <MaterialIcons name={option.icon} size={20} color={active ? LIST_COLORS.accent : LIST_COLORS.textMuted} />
                <Text style={[styles.optionText, active && styles.optionTextActive]}>{option.label}</Text>
                {active ? <MaterialIcons name="check" size={20} color={LIST_COLORS.accent} /> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  sheet: {
    backgroundColor: '#13283A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.md,
    borderTopWidth: 1,
    borderColor: LIST_COLORS.cardBorder,
  },
  title: {
    color: LIST_COLORS.textStrong,
    fontSize: 18,
    fontWeight: '800',
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderRadius: borderRadius.lg,
  },
  optionActive: {
    backgroundColor: 'rgba(160, 230, 126, 0.1)',
  },
  optionText: {
    flex: 1,
    color: LIST_COLORS.textStrong,
    fontSize: 15,
  },
  optionTextActive: {
    color: LIST_COLORS.accent,
    fontWeight: '700',
  },
});
