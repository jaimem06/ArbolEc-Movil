import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, shadows, globalTextStyles } from '@styles/theme';
import { TreeFilters } from '../../data/treeListService';

interface FilterModalProps {
  visible: boolean;
  onClose: () => void;
  onApply: (filters: TreeFilters) => void;
  initialFilters?: TreeFilters;
}

export default function FilterModal({
  visible,
  onClose,
  onApply,
  initialFilters = {},
}: FilterModalProps) {
  const [codigo, setCodigo] = useState(initialFilters.codigo || '');
  const [especie, setEspecie] = useState(initialFilters.especie || '');
  const [sitio, setSitio] = useState(initialFilters.sitio || '');
  const [section, setSection] = useState(initialFilters.section || '');

  const handleClear = () => {
    setCodigo('');
    setEspecie('');
    setSitio('');
    setSection('');
  };

  const handleApply = () => {
    const filters: TreeFilters = {};
    
    if (codigo.trim()) filters.codigo = codigo.trim();
    if (especie.trim()) filters.especie = especie.trim();
    if (sitio.trim()) filters.sitio = sitio.trim();
    if (section.trim()) filters.section = section.trim();

    onApply(filters);
    onClose();
  };

  const hasFilters = codigo || especie || sitio || section;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Filtrar Árboles</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <MaterialIcons name="close" size={24} color={colors.text.primary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollContent}>
            {/* Code Filter */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Código</Text>
              <View style={styles.inputWrapper}>
                <MaterialIcons
                  name="qr-code"
                  size={20}
                  color={colors.text.secondary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Ej: AAME.S1.1"
                  placeholderTextColor={colors.text.secondary}
                  value={codigo}
                  onChangeText={setCodigo}
                  autoCapitalize="characters"
                />
                {codigo ? (
                  <TouchableOpacity onPress={() => setCodigo('')}>
                    <MaterialIcons
                      name="clear"
                      size={20}
                      color={colors.text.secondary}
                    />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Species Filter */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Especie (Nombre Científico)</Text>
              <View style={styles.inputWrapper}>
                <MaterialIcons
                  name="eco"
                  size={20}
                  color={colors.text.secondary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Ej: Chionanthus pubescens"
                  placeholderTextColor={colors.text.secondary}
                  value={especie}
                  onChangeText={setEspecie}
                  autoCapitalize="words"
                />
                {especie ? (
                  <TouchableOpacity onPress={() => setEspecie('')}>
                    <MaterialIcons
                      name="clear"
                      size={20}
                      color={colors.text.secondary}
                    />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Site Filter */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Sitio</Text>
              <View style={styles.inputWrapper}>
                <MaterialIcons
                  name="location-on"
                  size={20}
                  color={colors.text.secondary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Ej: Av. Alonso de Mercadillo"
                  placeholderTextColor={colors.text.secondary}
                  value={sitio}
                  onChangeText={setSitio}
                  autoCapitalize="words"
                />
                {sitio ? (
                  <TouchableOpacity onPress={() => setSitio('')}>
                    <MaterialIcons
                      name="clear"
                      size={20}
                      color={colors.text.secondary}
                    />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Section Filter */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Sección</Text>
              <View style={styles.inputWrapper}>
                <MaterialIcons
                  name="map"
                  size={20}
                  color={colors.text.secondary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Ej: Primera"
                  placeholderTextColor={colors.text.secondary}
                  value={section}
                  onChangeText={setSection}
                  autoCapitalize="words"
                />
                {section ? (
                  <TouchableOpacity onPress={() => setSection('')}>
                    <MaterialIcons
                      name="clear"
                      size={20}
                      color={colors.text.secondary}
                    />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            <Text style={styles.helpText}>
              Los filtros buscan coincidencias parciales en los campos correspondientes.
            </Text>
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={[styles.button, styles.clearButton]}
              onPress={handleClear}
              disabled={!hasFilters}
            >
              <MaterialIcons
                name="clear-all"
                size={20}
                color={hasFilters ? colors.text.primary : colors.text.secondary}
              />
              <Text
                style={[
                  styles.buttonText,
                  !hasFilters && styles.buttonTextDisabled,
                ]}
              >
                Limpiar
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.applyButton]}
              onPress={handleApply}
            >
              <MaterialIcons name="check" size={20} color="#FFFFFF" />
              <Text style={styles.applyButtonText}>Aplicar Filtros</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.background.card,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '80%',
    ...shadows.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.light,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text.primary,
  },
  closeButton: {
    padding: spacing.xs,
  },
  scrollContent: {
    padding: spacing.lg,
  },
  inputContainer: {
    marginBottom: spacing.md,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text.primary,
    marginBottom: spacing.xs,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background.primary,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border.light,
  },
  inputIcon: {
    marginRight: spacing.sm,
  },
  input: {
    flex: 1,
    paddingVertical: spacing.md,
    fontSize: 15,
    color: colors.text.primary,
  },
  helpText: {
    fontSize: 12,
    color: colors.text.secondary,
    fontStyle: 'italic',
    marginTop: spacing.sm,
    lineHeight: 18,
  },
  buttonContainer: {
    flexDirection: 'row',
    padding: spacing.lg,
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border.light,
  },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    gap: spacing.xs,
  },
  clearButton: {
    backgroundColor: colors.background.primary,
    borderWidth: 1,
    borderColor: colors.border.light,
  },
  applyButton: {
    backgroundColor: colors.primary.green,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text.primary,
  },
  buttonTextDisabled: {
    color: colors.text.secondary,
  },
  applyButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
