import React, { useMemo, useState, useEffect, memo, useCallback, useRef } from 'react';
import { Keyboard, TouchableOpacity, View, Text, StyleSheet, Dimensions } from 'react-native';
import { colors, globalTextStyles } from '@styles/theme';
import { PickerState } from '../../types';
import { useNestedSetter } from '../../useNestedSetter';
import { MaterialIcons } from '@expo/vector-icons';
import AddNewItemModal from '../AddNewItemModal';
import BottomSheet, { BottomSheetScrollView, BottomSheetBackdrop, BottomSheetTextInput, BottomSheetView } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const CUSTOM_INPUT_PATTERNS = ['otras enfermedades', 'otra ubicación', 'otra ubicacion', 'otras plagas', 'otros sitios', 'otros problemas físicos', 'otros problemas fisicos', 'otras recomendaciones', 'otro', 'otra', 'otros', 'otras'];
const isCustomInputOption = (label: string): boolean => {
  const normalizedLabel = label.toLowerCase().trim();
  if (normalizedLabel.includes(':')) return false;
  return CUSTOM_INPUT_PATTERNS.some(pattern => normalizedLabel === pattern);
};

const MultiOptionItem = memo(({ option, isSelected, onPress, styles }: any) => (
  <TouchableOpacity
    onPress={() => onPress(option)}
    style={[isSelected ? styles.selectedItemChip : styles.unselectedItemChip, { flexDirection: 'row', alignItems: 'center' }]}
    activeOpacity={0.7}
  >
    <Text style={isSelected ? styles.selectedItemText : styles.unselectedItemText}>{option.label}</Text>
    {isSelected && <MaterialIcons name="check-circle" size={16} color={colors.primary.dark} style={{ marginLeft: 6 }} />}
  </TouchableOpacity>
));

export default function MultiSelectModal({ picker, setPicker, setForm, form }: { picker: PickerState; setPicker: (p: PickerState) => void; setForm: React.Dispatch<any>; form?: any; }) {
  const insets = useSafeAreaInsets();
  const setField = useNestedSetter(setForm);
  const [query, setQuery] = useState('');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [showAddNew, setShowAddNew] = useState(false);
  const [customInputBaseOption, setCustomInputBaseOption] = useState<string | null>(null);
  const bottomSheetRef = useRef<BottomSheet>(null);

  useEffect(() => {
    if (picker.open) {
      Keyboard.dismiss();
      bottomSheetRef.current?.expand();
    } else {
      bottomSheetRef.current?.close();
    }
  }, [picker.open]);

  useEffect(() => {
    if (picker.open && picker.field && form) {
      const currentValue = picker.field?.includes('.') ? picker.field.split('.').reduce((obj: any, key: string) => obj?.[key], form) : form[picker.field || ''];
      setSelectedItems(currentValue && typeof currentValue === 'string' ? currentValue.split(', ').filter(Boolean) : []);
    } else if (!picker.open) {
      setSelectedItems([]); setQuery(''); setShowAddNew(false); setCustomInputBaseOption(null);
    }
  }, [picker.open, picker.field, form]);

  const filteredOptions = useMemo(() => {
    const baseOptions = picker.options || [];
    const lowerQuery = query.toLowerCase().trim();
    if (!lowerQuery) return baseOptions;
    return baseOptions.filter(option => option?.label && option.label.toLowerCase().includes(lowerQuery));
  }, [picker.options, query]);

  const combinedOptions = useMemo(() => {
    const optionLabels = new Set(filteredOptions.map(o => o.label));
    const customOptions = selectedItems.filter(item => !optionLabels.has(item)).map(item => ({ label: item, value: item }));
    return [...filteredOptions, ...customOptions];
  }, [filteredOptions, selectedItems]);

  const handleSelect = useCallback((option: { label: string; value: any }) => {
    if (isCustomInputOption(option.label)) {
      setCustomInputBaseOption(option.label); setShowAddNew(true); return;
    }
    const isSelected = selectedItems.includes(option.label);
    const newSelected = isSelected ? selectedItems.filter(item => item !== option.label) : [...selectedItems, option.label];
    setSelectedItems(newSelected);
    if (picker.field) setField(picker.field, newSelected.join(', '));
  }, [selectedItems, picker.field, setField]);

  const handleAddNew = (value: string) => {
    const finalValue = value.trim();
    if (!finalValue) return;
    if (!selectedItems.some(item => item.toLowerCase() === finalValue.toLowerCase())) {
      const newSelected = [...selectedItems, finalValue];
      setSelectedItems(newSelected);
      if (picker.field) setField(picker.field, newSelected.join(', '));
    }
    setShowAddNew(false); setCustomInputBaseOption(null);
  };

  const renderBackdrop = useCallback((props: any) => (
    <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" opacity={0.5} />
  ), []);

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.modalHeader}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {showAddNew ? customInputBaseOption ? `Especificar: ${customInputBaseOption}` : `Agregar nuevo` : `${picker.displayName || picker.field}`}
        </Text>
        <TouchableOpacity onPress={() => setPicker({ ...picker, open: false })} style={styles.closeButton}>
          <MaterialIcons name="close" size={22} color={colors.text.secondary} />
        </TouchableOpacity>
      </View>

      {!showAddNew && (
        <View style={styles.searchContainer}>
          <MaterialIcons name="search" size={20} color={colors.text.medium} style={{ marginRight: 8 }} />
          <BottomSheetTextInput
            placeholder="Buscar..."
            placeholderTextColor={colors.text.medium}
            value={query}
            onChangeText={setQuery}
            style={styles.searchInput}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <MaterialIcons name="cancel" size={20} color={colors.text.tertiary} />
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );

  return (
    <BottomSheet
      ref={bottomSheetRef}
      index={-1}
      enableDynamicSizing={true}
      maxDynamicContentSize={SCREEN_HEIGHT * 0.8}
      enablePanDownToClose={true}
      onClose={() => picker.open && setPicker({ ...picker, open: false })}
      backdropComponent={renderBackdrop}
      backgroundStyle={styles.sheetBackground}
      handleIndicatorStyle={styles.dragHandle}
      keyboardBehavior="interactive"
    >
      <BottomSheetScrollView 
        contentContainerStyle={[styles.contentWrapper, { paddingBottom: insets.bottom + 40 }]}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={[0]}
      >
        {renderHeader()}
        {showAddNew ? (
          <AddNewItemModal fieldName={customInputBaseOption || picker.field || ''} onAdd={handleAddNew} onCancel={() => { setShowAddNew(false); setCustomInputBaseOption(null); }} />
        ) : (
          combinedOptions.length === 0 ? (
            <BottomSheetView style={styles.emptyContainer}>
              <MaterialIcons name="search-off" size={48} color={colors.text.tertiary} />
              <Text style={styles.emptyText}>No hay opciones disponibles</Text>
            </BottomSheetView>
          ) : (
            <View style={styles.selectedItemsContainer}>
              {combinedOptions.map((option, index) => (
                <MultiOptionItem key={`${option.value}-${index}`} option={option} isSelected={selectedItems.includes(option.label)} onPress={handleSelect} styles={localStyles} />
              ))}
            </View>
          )
        )}
      </BottomSheetScrollView>
    </BottomSheet>
  );
}

const localStyles = {
  selectedItemChip: { backgroundColor: colors.primary.green, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, borderWidth: 1.5, borderColor: colors.primary.green },
  selectedItemText: { ...globalTextStyles.bodyMedium, color: colors.primary.dark, fontWeight: '800', fontSize: 14 },
  unselectedItemChip: { backgroundColor: '#F3F4F6', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, borderWidth: 1.5, borderColor: '#E5E7EB' },
  unselectedItemText: { ...globalTextStyles.bodyMedium, color: colors.text.dark, fontWeight: '600', fontSize: 14 },
};

const styles = StyleSheet.create({
  sheetBackground: { backgroundColor: colors.primary.white, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  dragHandle: { width: 40, height: 4, backgroundColor: '#E5E7EB', alignSelf: 'center', marginBottom: 8 },
  headerContainer: { backgroundColor: colors.primary.white, paddingTop: 4, paddingBottom: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  headerTitle: { ...globalTextStyles.heading3, color: colors.primary.dark, fontSize: 18, fontWeight: '800', flex: 1, textTransform: 'capitalize' },
  closeButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  contentWrapper: { paddingHorizontal: 16 },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F3F4F6', borderRadius: 12, paddingHorizontal: 12, height: 46, borderWidth: 1, borderColor: '#E5E7EB' },
  searchInput: { flex: 1, color: colors.text.dark, fontSize: 16, paddingVertical: 0 },
  emptyContainer: { paddingVertical: 40, alignItems: 'center', justifyContent: 'center' },
  emptyText: { ...globalTextStyles.bodyMedium, color: colors.text.tertiary, textAlign: 'center', marginTop: 12, fontWeight: '500' },
  selectedItemsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 20 },
});
