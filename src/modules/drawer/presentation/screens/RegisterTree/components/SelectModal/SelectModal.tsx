import React, { useMemo, useState, memo, useCallback, useEffect, useRef } from 'react';
import { Keyboard, TouchableOpacity, View, Text, StyleSheet, Dimensions, ActivityIndicator, Platform } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { globalTextStyles, colors, spacing, borderRadius } from '@styles/theme';
import { PickerState } from '../../types';
import { useNestedSetter } from '../../useNestedSetter';
import { MaterialIcons } from '@expo/vector-icons';
import AddNewItemModal from '../AddNewItemModal';
import BottomSheet, { 
  BottomSheetFlatList, 
  BottomSheetBackdrop, 
  BottomSheetTextInput, 
  BottomSheetView,
  BottomSheetScrollView 
} from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StorageService } from '@utils/storage';
import {
  insertLocalFamily, insertLocalSite,
} from '../../data/localSelectService';
import { createSite } from '../../data/selectService';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const CUSTOM_INPUT_PATTERNS = [
  'otras enfermedades', 'otra ubicación', 'otra ubicacion', 
  'otras plagas', 'otros sitios', 'otros problemas físicos', 
  'otros problemas fisicos', 'otras recomendaciones', 
  'otro', 'otra', 'otros', 'otras'
];

const isCustomInputOption = (label: string): boolean => {
  const normalizedLabel = label.toLowerCase().trim();
  if (normalizedLabel.includes(':')) return false;
  return CUSTOM_INPUT_PATTERNS.some(pattern => normalizedLabel === pattern);
};

const OptionItem = memo(({ option, isSelected, onPress, style, textStyle }: any) => (
  <TouchableOpacity
    onPress={() => onPress(option)}
    style={[style, isSelected && { backgroundColor: 'rgba(160, 230, 126, 0.15)' }]}
    activeOpacity={0.7}
  >
    <View style={styles.optionContent}>
      <Text style={[textStyle, isSelected && { color: colors.primary.dark, fontWeight: '800' }]}>
        {option.label}
      </Text>
      {isSelected && <MaterialIcons name="check-circle" size={20} color={colors.primary.green} />}
    </View>
  </TouchableOpacity>
));

const MultiOptionItem = memo(({ option, isSelected, onPress }: any) => (
  <TouchableOpacity
    onPress={() => onPress(option)}
    style={[
      isSelected ? localStyles.selectedItemChip : localStyles.unselectedItemChip, 
      { flexDirection: 'row', alignItems: 'center' }
    ]}
    activeOpacity={0.7}
  >
    <Text style={isSelected ? localStyles.selectedItemText : localStyles.unselectedItemText}>
      {option.label}
    </Text>
    {isSelected && (
      <MaterialIcons 
        name="check-circle" 
        size={16} 
        color={colors.primary.dark} 
        style={{ marginLeft: 6 }} 
      />
    )}
  </TouchableOpacity>
));

export default function SelectModal({
  picker, setPicker, setForm, form, lookupFamilyBySpecie, lookupSpecieByCommonName,
}: {
  picker: PickerState; setPicker: (p: PickerState) => void; setForm: React.Dispatch<any>; form?: any;
  lookupFamilyBySpecie?: (specieId?: number) => any; lookupSpecieByCommonName?: (commonNameId?: number) => any;
}) {
  const insets = useSafeAreaInsets();
  const setField = useNestedSetter(setForm);
  const bottomSheetRef = useRef<BottomSheet>(null);
  const keyboardHeight = useSharedValue(0);

  const [query, setQuery] = useState('');
  const [showAddNew, setShowAddNew] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [customInputBaseOption, setCustomInputBaseOption] = useState<string | null>(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      keyboardHeight.value = withTiming(e.endCoordinates.height, { duration: 250 });
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardHeight.value = withTiming(0, { duration: 250 });
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const animatedContentStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboardHeight.value > 0 ? keyboardHeight.value - insets.bottom + 20 : 0,
  }));

  const getFieldValue = useCallback((path?: string) => {
    if (!path || !form) return null;
    return path.includes('.')
      ? path.split('.').reduce((obj: any, key: string) => obj?.[key], form)
      : form[path];
  }, [form]);

  useEffect(() => {
    if (picker.open) {
      Keyboard.dismiss();
      bottomSheetRef.current?.expand();
      if (picker.multiSelect) {
        const val = getFieldValue(picker.field);
        setSelectedItems(val && typeof val === 'string' ? val.split(', ').filter(Boolean) : []);
      }
    } else {
      bottomSheetRef.current?.close();
      setQuery('');
      setShowAddNew(false);
      setCustomInputBaseOption(null);
      if (picker.multiSelect) setSelectedItems([]);
    }
  }, [picker.open, picker.field, picker.multiSelect, getFieldValue]);

  const filteredOptions = useMemo(() => {
    const baseOptions = query && picker.allOptions ? picker.allOptions : (picker.options || []);
    const lowerQuery = query.toLowerCase().trim();
    if (!lowerQuery) return baseOptions.filter(o => o?.label && o.value !== '__ADD_NEW__');
    return baseOptions.filter(o => o?.label && o.value !== '__ADD_NEW__' && o.label.toLowerCase().includes(lowerQuery));
  }, [picker.options, picker.allOptions, query]);

  const combinedOptions = useMemo(() => {
    if (!picker.multiSelect) return filteredOptions;
    const optionLabels = new Set(filteredOptions.map(o => o.label));
    const customOptions = selectedItems
      .filter(item => !optionLabels.has(item))
      .map(item => ({ label: item, value: item }));
    return [...filteredOptions, ...customOptions];
  }, [filteredOptions, selectedItems, picker.multiSelect]);

  const handleClose = useCallback(() => setPicker({ ...picker, open: false }), [picker, setPicker]);

  const handleSelectSingle = (option: { label: string; value: any }) => {
    if (!picker.field) return;
    if (option.value === '__ADD_NEW__') return setShowAddNew(true);

    setField(picker.field, option.label);
    
    if (picker.field === 'familia') {
      setField('familiaId', option.value); setField('especie', ''); setField('especieId', undefined); setField('nombreComun', ''); setField('nombreComunId', undefined);
    } else if (picker.field === 'especie' && lookupFamilyBySpecie) {
      setField('especieId', option.value);
      const fam = lookupFamilyBySpecie(option.value);
      if (fam) { setField('familia', fam.name); setField('familiaId', fam.id); }
      setField('nombreComun', ''); setField('nombreComunId', undefined);
    } else if (picker.field === 'nombreComun' && lookupSpecieByCommonName && lookupFamilyBySpecie) {
      setField('nombreComunId', option.value);
      const specie = lookupSpecieByCommonName(option.value);
      if (specie) {
        setField('especie', specie.scientificName); setField('especieId', specie.id);
        const fam = lookupFamilyBySpecie(specie.id);
        if (fam) { setField('familia', fam.name); setField('familiaId', fam.id); }
      }
    } else if (picker.field === 'sitio') {
      setField('sitio', option.label); setField('sitioLabel', option.label);
    } else {
      setField(picker.field, option.value);
    }
    handleClose();
  };

  const handleSelectMulti = useCallback((option: { label: string; value: any }) => {
    if (isCustomInputOption(option.label)) {
      setCustomInputBaseOption(option.label);
      setShowAddNew(true);
      return;
    }
    const isSelected = selectedItems.includes(option.label);
    const newSelected = isSelected 
      ? selectedItems.filter(item => item !== option.label)
      : [...selectedItems, option.label];
    setSelectedItems(newSelected);
    if (picker.field) {
      setField(picker.field, newSelected.join(', '));
    }
  }, [selectedItems, picker.field, setField]);

  const handleAddNewItem = async (value: string) => {
    const finalValue = value.trim();
    if (!finalValue || !picker.field) return;

    if (picker.multiSelect) {
      if (!selectedItems.some(item => item.toLowerCase() === finalValue.toLowerCase())) {
        const newSelected = [...selectedItems, finalValue];
        setSelectedItems(newSelected);
        setField(picker.field, newSelected.join(', '));
      }
      setShowAddNew(false);
      setCustomInputBaseOption(null);
    } else {
      setIsCreating(true);
      try {
        if (picker.field === 'sitio') {
           const token = await StorageService.getToken();
           const tenantId = await StorageService.getSelectedTenantId();
           if (token) {
             const res = await createSite(finalValue, 'GPS', 'S1', token, tenantId ?? undefined);
             if (res.success) setField('sitioId', res.id);
           }
           insertLocalSite(finalValue).catch(() => {});
        } else if (picker.field === 'familia') {
           insertLocalFamily(finalValue).catch(() => {});
        }
        setField(picker.field, finalValue);
        handleClose();
      } finally {
        setIsCreating(false);
      }
    }
  };

  const renderBackdrop = useCallback((props: any) => (
    <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" opacity={0.5} />
  ), []);

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.modalHeader}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {showAddNew 
            ? (customInputBaseOption ? `Especificar: ${customInputBaseOption}` : `Agregar nuevo`) 
            : (picker.displayName || picker.field || 'Seleccionar')}
        </Text>
        <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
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
      onClose={handleClose}
      backdropComponent={renderBackdrop}
      backgroundStyle={styles.sheetBackground}
      handleIndicatorStyle={styles.dragHandle}
      keyboardBehavior="fillParent"
    >
      <Animated.View style={[styles.animatedWrapper, animatedContentStyle]}>
        {showAddNew ? (
          <BottomSheetView style={{ padding: 16 }}>
            {renderHeader()}
            {isCreating ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.primary.green} />
                <Text style={styles.loadingText}>Guardando...</Text>
              </View>
            ) : (
              <AddNewItemModal 
                fieldName={customInputBaseOption || picker.field || ''} 
                onAdd={handleAddNewItem} 
                onCancel={() => { setShowAddNew(false); setCustomInputBaseOption(null); }} 
              />
            )}
          </BottomSheetView>
        ) : picker.multiSelect ? (
          <BottomSheetScrollView 
            contentContainerStyle={[styles.contentWrapper, { paddingBottom: insets.bottom + 40 }]}
            keyboardShouldPersistTaps="handled"
            stickyHeaderIndices={[0]}
          >
            {renderHeader()}
            {combinedOptions.length === 0 ? (
              <BottomSheetView style={styles.emptyContainer}>
                <MaterialIcons name="search-off" size={48} color={colors.text.tertiary} />
                <Text style={styles.emptyText}>No hay opciones disponibles</Text>
              </BottomSheetView>
            ) : (
              <View style={styles.selectedItemsContainer}>
                {combinedOptions.map((option, index) => (
                  <MultiOptionItem 
                    key={`${option.value}-${index}`} 
                    option={option} 
                    isSelected={selectedItems.includes(option.label)} 
                    onPress={handleSelectMulti} 
                  />
                ))}
              </View>
            )}
          </BottomSheetScrollView>
        ) : (
          <BottomSheetFlatList
            data={filteredOptions}
            keyExtractor={(item, i) => `${item.value}-${i}`}
            ListHeaderComponent={renderHeader}
            stickyHeaderIndices={[0]}
            renderItem={({ item }) => (
              <OptionItem
                option={item}
                isSelected={item.label === getFieldValue(picker.field)}
                onPress={handleSelectSingle}
                style={styles.optionItem}
                textStyle={styles.optionText}
              />
            )}
            contentContainerStyle={{ paddingBottom: insets.bottom + 40, paddingHorizontal: 16 }}
            keyboardShouldPersistTaps="handled"
          />
        )}
      </Animated.View>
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
  animatedWrapper: { flex: 0 },
  headerContainer: { backgroundColor: colors.primary.white, paddingTop: 4, paddingBottom: 12, paddingHorizontal: 16 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  headerTitle: { ...globalTextStyles.heading3, color: colors.primary.dark, fontSize: 18, fontWeight: '800', flex: 1, textTransform: 'capitalize' },
  closeButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F3F4F6', borderRadius: 12, paddingHorizontal: 12, height: 46, borderWidth: 1, borderColor: '#E5E7EB' },
  searchInput: { flex: 1, color: colors.text.dark, fontSize: 16, paddingVertical: 0 },
  optionItem: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  optionContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  optionText: { ...globalTextStyles.bodyMedium, color: colors.text.dark, fontSize: 16 },
  contentWrapper: { paddingHorizontal: 16 },
  selectedItemsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 20 },
  emptyContainer: { paddingVertical: 40, alignItems: 'center', justifyContent: 'center' },
  emptyText: { ...globalTextStyles.bodyMedium, color: colors.text.tertiary, textAlign: 'center', marginTop: 12, fontWeight: '500' },
  loadingContainer: { alignItems: 'center', justifyContent: 'center', padding: 20 },
  loadingText: { marginTop: 12, color: colors.text.secondary, fontWeight: '600' },
});
