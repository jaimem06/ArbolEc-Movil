import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { spacing, borderRadius, shadows, typography } from '@styles/theme';
import { TreeFilters } from '../data/treeListService';
import { scale } from '@styles/utils';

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
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalOverlay}
      >
        <View style={styles.modalContent}>
          {/* Pull Handle */}
          <View style={styles.pullHandle} />

          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Filtros de Búsqueda</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <MaterialIcons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Code Filter */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Código del Árbol</Text>
              <View style={styles.inputWrapper}>
                <MaterialIcons name="qr-code" size={18} color="#64748B" />
                <TextInput
                  style={styles.input}
                  placeholder="Ej: AAME.S1.1"
                  placeholderTextColor="#94A3B8"
                  value={codigo}
                  onChangeText={setCodigo}
                  autoCapitalize="characters"
                />
                {codigo ? (
                  <TouchableOpacity onPress={() => setCodigo('')}>
                    <MaterialIcons name="cancel" size={18} color="#CBD5E1" />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Species Filter */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Especie Científica</Text>
              <View style={styles.inputWrapper}>
                <MaterialIcons name="nature" size={18} color="#64748B" />
                <TextInput
                  style={styles.input}
                  placeholder="Ej: Chionanthus pubescens"
                  placeholderTextColor="#94A3B8"
                  value={especie}
                  onChangeText={setEspecie}
                  autoCapitalize="words"
                />
                {especie ? (
                  <TouchableOpacity onPress={() => setEspecie('')}>
                    <MaterialIcons name="cancel" size={18} color="#CBD5E1" />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Site Filter */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Ubicación / Sitio</Text>
              <View style={styles.inputWrapper}>
                <MaterialIcons name="place" size={18} color="#64748B" />
                <TextInput
                  style={styles.input}
                  placeholder="Ej: Av. Alonso de Mercadillo"
                  placeholderTextColor="#94A3B8"
                  value={sitio}
                  onChangeText={setSitio}
                  autoCapitalize="words"
                />
                {sitio ? (
                  <TouchableOpacity onPress={() => setSitio('')}>
                    <MaterialIcons name="cancel" size={18} color="#CBD5E1" />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Section Filter */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Sección</Text>
              <View style={styles.inputWrapper}>
                <MaterialIcons name="layers" size={18} color="#64748B" />
                <TextInput
                  style={styles.input}
                  placeholder="Ej: Primera"
                  placeholderTextColor="#94A3B8"
                  value={section}
                  onChangeText={setSection}
                  autoCapitalize="words"
                />
                {section ? (
                  <TouchableOpacity onPress={() => setSection('')}>
                    <MaterialIcons name="cancel" size={18} color="#CBD5E1" />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            <View style={styles.spacer} />
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={[styles.button, styles.clearButton]}
              onPress={handleClear}
              activeOpacity={0.7}
            >
              <Text style={styles.buttonText}>Limpiar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.applyButton]}
              onPress={handleApply}
              activeOpacity={0.8}
            >
              <Text style={styles.applyButtonText}>Aplicar Filtros</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    maxHeight: '85%',
    ...shadows.lg,
  },
  pullHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  headerTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
  },
  closeButton: {
    padding: spacing.xs,
  },
  scrollContent: {
    paddingHorizontal: spacing.xl,
  },
  inputContainer: {
    marginBottom: spacing.xl,
  },
  label: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    color: '#64748B',
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  input: {
    flex: 1,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    fontSize: typography.fontSize.base,
    color: '#0F172A',
    fontFamily: typography.fontFamily.primary,
  },
  spacer: {
    height: spacing.xl,
  },
  buttonContainer: {
    flexDirection: 'row',
    padding: spacing.xl,
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  button: {
    flex: 1,
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearButton: {
    backgroundColor: '#F1F5F9',
  },
  applyButton: {
    backgroundColor: '#1E293B',
  },
  buttonText: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: '#475569',
  },
  applyButtonText: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
  },
});

