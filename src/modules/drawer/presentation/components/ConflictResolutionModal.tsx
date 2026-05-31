import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, shadows } from '@styles/theme';
import { ConflictData, FieldDifference } from '../screens/TreeList/data/TreeApiService';

interface ConflictResolutionModalProps {
  visible: boolean;
  conflictData: ConflictData | null;
  onUseLocal: () => void;
  onUseServer: () => void;
  onCancel: () => void;
}

export default function ConflictResolutionModal({
  visible,
  conflictData,
  onUseLocal,
  onUseServer,
  onCancel,
}: ConflictResolutionModalProps) {
  if (!conflictData) return null;

  const renderDifference = (diff: FieldDifference, index: number) => (
    <View key={index} style={styles.diffItem}>
      <Text style={styles.diffLabel}>{diff.label}</Text>
      <View style={styles.diffValues}>
        <View style={styles.diffValueContainer}>
          <View style={[styles.diffBadge, styles.localBadge]}>
            <MaterialCommunityIcons name="cellphone" size={12} color="#fff" />
            <Text style={styles.diffBadgeText}>Local</Text>
          </View>
          <Text style={styles.diffValue} numberOfLines={2}>
            {diff.localValue || '(vacío)'}
          </Text>
        </View>
        <MaterialIcons name="compare-arrows" size={20} color={colors.text.secondary} />
        <View style={styles.diffValueContainer}>
          <View style={[styles.diffBadge, styles.serverBadge]}>
            <MaterialCommunityIcons name="cloud" size={12} color="#fff" />
            <Text style={styles.diffBadgeText}>Servidor</Text>
          </View>
          <Text style={styles.diffValue} numberOfLines={2}>
            {diff.serverValue || '(vacío)'}
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <MaterialIcons name="warning" size={32} color={colors.status.warning} />
            <Text style={styles.title}>Conflicto de Datos</Text>
          </View>

          <Text style={styles.description}>
            Los datos de este árbol han sido modificados en el servidor desde que los cargaste.
            Por favor elige qué versión deseas conservar:
          </Text>

          {/* Differences */}
          {conflictData.differences.length > 0 && (
            <View style={styles.diffSection}>
              <Text style={styles.sectionTitle}>Diferencias detectadas:</Text>
              <ScrollView style={styles.diffScroll} showsVerticalScrollIndicator={false}>
                {conflictData.differences.map(renderDifference)}
              </ScrollView>
            </View>
          )}

          {/* Actions */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.button, styles.localButton]}
              onPress={onUseLocal}
            >
              <MaterialCommunityIcons name="cellphone-check" size={20} color="#fff" />
              <Text style={styles.buttonText}>Usar mis cambios</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.serverButton]}
              onPress={onUseServer}
            >
              <MaterialCommunityIcons name="cloud-download" size={20} color="#fff" />
              <Text style={styles.buttonText}>Usar datos del servidor</Text>
            </TouchableOpacity>
          </View>

          {/* Cancel */}
          <TouchableOpacity style={styles.cancelButton} onPress={onCancel}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  container: {
    backgroundColor: colors.background.card,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
    ...shadows.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text.primary,
  },
  description: {
    fontSize: 14,
    color: colors.text.secondary,
    lineHeight: 20,
    marginBottom: spacing.lg,
  },
  diffSection: {
    flex: 1,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text.primary,
    marginBottom: spacing.sm,
  },
  diffScroll: {
    maxHeight: 200,
  },
  diffItem: {
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  diffLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary.green,
    marginBottom: spacing.xs,
  },
  diffValues: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  diffValueContainer: {
    flex: 1,
    alignItems: 'center',
  },
  diffBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    marginBottom: spacing.xs,
    gap: 4,
  },
  localBadge: {
    backgroundColor: colors.accent.blue,
  },
  serverBadge: {
    backgroundColor: colors.status.warning,
  },
  diffBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#fff',
  },
  diffValue: {
    fontSize: 12,
    color: colors.text.secondary,
    textAlign: 'center',
  },
  actions: {
    gap: spacing.sm,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    gap: spacing.sm,
  },
  localButton: {
    backgroundColor: colors.accent.blue,
  },
  serverButton: {
    backgroundColor: colors.status.warning,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  cancelButton: {
    alignItems: 'center',
    marginTop: spacing.md,
    padding: spacing.sm,
  },
  cancelText: {
    fontSize: 14,
    color: colors.text.secondary,
  },
});
