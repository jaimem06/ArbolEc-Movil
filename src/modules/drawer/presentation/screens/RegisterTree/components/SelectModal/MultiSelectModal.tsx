import React, { useMemo, useState, useEffect, memo, useCallback } from 'react';
import { Keyboard, Modal, FlatList, TouchableOpacity, View, Text, TextInput, ScrollView } from 'react-native';
import { globalComponentStyles, colors, spacing } from '@styles/theme';
import { PickerState } from '../../types';
import { useNestedSetter } from '../../useNestedSetter';
import { MaterialIcons } from '@expo/vector-icons';
import AddNewItemModal from '../AddNewItemModal';
import { useScreenDimensions } from '../../../../hooks/useScreenDimensions';
import { createSelectModalStyles, getIconSizes } from './SelectModal.styles';

const CUSTOM_INPUT_PATTERNS = [
  'otras enfermedades',
  'otra ubicación',
  'otra ubicacion',
  'otras plagas',
  'otros sitios',
  'otros problemas físicos',
  'otros problemas fisicos',
  'otras recomendaciones',
  'otro',
  'otra',
  'otros',
  'otras',
];

const isCustomInputOption = (label: string): boolean => {
  const normalizedLabel = label.toLowerCase().trim();
  if (normalizedLabel.includes(':')) return false;
  return CUSTOM_INPUT_PATTERNS.some(pattern => normalizedLabel === pattern);
};

const MultiOptionItem = memo(({ option, isSelected, onPress, styles }: any) => (
  <TouchableOpacity
    onPress={() => onPress(option)}
    style={isSelected ? styles.selectedItemChip : styles.unselectedItemChip}
    activeOpacity={0.7}
  >
    <Text style={isSelected ? styles.selectedItemText : styles.unselectedItemText}>
      {option.label}
    </Text>
  </TouchableOpacity>
));

export default function MultiSelectModal({
  picker,
  setPicker,
  setForm,
  form,
}: {
  picker: PickerState;
  setPicker: (p: PickerState) => void;
  setForm: React.Dispatch<any>;
  form?: any;
}) {
  const { isTablet } = useScreenDimensions();
  const styles = createSelectModalStyles(isTablet);
  const iconSizes = getIconSizes(isTablet);

  const setField = useNestedSetter(setForm);
  const [query, setQuery] = useState('');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [showAddNew, setShowAddNew] = useState(false);
  const [customInputBaseOption, setCustomInputBaseOption] = useState<string | null>(null);

  useEffect(() => {
    if (picker.open && picker.field && form) {
      const currentValue = picker.field?.includes('.')
        ? picker.field.split('.').reduce((obj: any, key: string) => obj?.[key], form)
        : form[picker.field || ''];

      if (currentValue && typeof currentValue === 'string') {
        setSelectedItems(currentValue.split(', ').filter(Boolean));
      } else {
        setSelectedItems([]);
      }
    } else if (!picker.open) {
      setSelectedItems([]);
    }
  }, [picker.open, picker.field, form]);

  const filteredOptions = useMemo(() => {
    if (!picker.options || !Array.isArray(picker.options)) return [];

    const lowerQuery = query.toLowerCase().trim();
    if (!lowerQuery) return picker.options;

    return picker.options.filter(option => 
      option?.label && option.label.toLowerCase().includes(lowerQuery)
    );
  }, [picker.options, query]);

  // Combinar opciones filtradas con items custom agregados
  const combinedOptions = useMemo(() => {
    const optionLabels = new Set(filteredOptions.map(o => o.label));
    const customOptions = selectedItems
      .filter(item => !optionLabels.has(item))
      .map(item => ({ label: item, value: item }));
    return [...filteredOptions, ...customOptions];
  }, [filteredOptions, selectedItems]);

  const handleSelect = useCallback((option: { label: string; value: any }) => {
    if (isCustomInputOption(option.label)) {
      setCustomInputBaseOption(option.label);
      setShowAddNew(true);
      return;
    }

    setSelectedItems(prev => {
      const isSelected = prev.includes(option.label);
      if (isSelected) {
        return prev.filter(item => item !== option.label);
      } else {
        return [...prev, option.label];
      }
    });
  }, []);

  const renderItem = useCallback(({ item }: any) => {
    const isSelected = selectedItems.includes(item.label);
    return (
      <MultiOptionItem
        option={item}
        isSelected={isSelected}
        onPress={handleSelect}
        styles={styles}
      />
    );
  }, [selectedItems, handleSelect, styles]);

  const keyExtractor = useCallback((item: any, index: number) => 
    `${item.value}-${index}`, []);

  const handleAddNew = (value: string) => {
    const finalValue = value.trim();

    if (!finalValue) {
      return;
    }

    setSelectedItems(prev => {
      // Evitar duplicados (ignorando mayusculas/minusculas)
      const exists = prev.some(item => item.toLowerCase() === finalValue.toLowerCase());
      if (exists) {
        return prev;
      }
      return [...prev, finalValue];
    });
    setShowAddNew(false);
    setCustomInputBaseOption(null);
  };

  const handleConfirm = () => {
    if (!picker.field) return;
    const value = selectedItems.join(', ');
    setField(picker.field, value);
    handleClose();
  };

  const handleClose = () => {
    Keyboard.dismiss();
    setPicker({ open: false });
    setQuery('');
    setShowAddNew(false);
    setSelectedItems([]);
    setCustomInputBaseOption(null);
  };

  return (
    <Modal
      visible={picker.open}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.overlayContainer}>
        <View style={[styles.modalContainer]}>
          {/* Header */}
          <View style={styles.headerContainer}>
            <Text
              style={[styles.headerTitle]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {showAddNew
                ? customInputBaseOption
                  ? `Especificar: ${customInputBaseOption}`
                  : `Agregar nuevo`
                : `${picker.displayName || picker.field}`}
            </Text>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeButton}
            >
              <MaterialIcons name="close" size={iconSizes.closeIcon} color={colors.text.white} />
            </TouchableOpacity>
          </View>

          <View style={styles.contentWrapper}>
            {showAddNew ? (
              <AddNewItemModal
                fieldName={customInputBaseOption || picker.field || ''}
                onAdd={handleAddNew}
                onCancel={() => {
                  setShowAddNew(false);
                  setCustomInputBaseOption(null);
                }}
              />
            ) : (
              <>
                {/* Barra de búsqueda */}
                <View style={styles.searchContainer}>
                  <MaterialIcons
                    name="search"
                    size={iconSizes.searchIcon}
                    color={colors.text.secondary}
                    style={styles.searchIconContainer}
                  />
                  <TextInput
                    placeholder="Buscar..."
                    placeholderTextColor="rgba(255, 255, 255, 0.4)"
                    value={query}
                    onChangeText={setQuery}
                    style={[styles.searchInput]}
                  />
                </View>

                {combinedOptions.length === 0 ? (
                  <View style={styles.emptyContainer}>
                    <Text style={[styles.emptyText]}>
                      No hay opciones disponibles
                    </Text>
                  </View>
                ) : (
                  <ScrollView
                    style={styles.optionsListMultiSelect}
                    showsVerticalScrollIndicator={true}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ paddingBottom: spacing.md }}
                  >
                    <View style={styles.selectedItemsContainer}>
                      {combinedOptions.map((option, index) => (
                        <MultiOptionItem
                          key={`${option.value}-${index}`}
                          option={option}
                          isSelected={selectedItems.includes(option.label)}
                          onPress={handleSelect}
                          styles={styles}
                        />
                      ))}
                    </View>
                  </ScrollView>
                )}

                {/* Botón confirmar */}
                {combinedOptions.length > 0 && (
                  <TouchableOpacity
                    onPress={handleConfirm}
                    style={styles.confirmButton}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.confirmButtonText]}>
                      CONFIRMAR SELECCIÓN
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}
