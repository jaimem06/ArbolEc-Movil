import React, { useMemo, useState, memo, useCallback, useEffect, useRef } from 'react';
import { Keyboard, TouchableOpacity, View, Text, StyleSheet, Dimensions } from 'react-native';
import { globalTextStyles, colors, spacing, borderRadius } from '@styles/theme';
import { PickerState } from '../../types';
import { useNestedSetter } from '../../useNestedSetter';
import { MaterialIcons } from '@expo/vector-icons';
import AddNewItemModal from '../AddNewItemModal';
import MultiSelectModal from './MultiSelectModal';
import BottomSheet, { BottomSheetFlatList, BottomSheetBackdrop, BottomSheetTextInput, BottomSheetView } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const OptionItem = memo(({ option, isSelected, onPress, style, textStyle }: any) => (
  <TouchableOpacity
    onPress={() => onPress(option)}
    style={[style, isSelected && { backgroundColor: 'rgba(160, 230, 126, 0.15)' }]}
    activeOpacity={0.7}
  >
    <View style={styles.optionContent}>
      <Text style={[textStyle, isSelected && { color: colors.primary.dark, fontWeight: '800' }]}>{option.label}</Text>
      {isSelected && <MaterialIcons name="check-circle" size={20} color={colors.primary.green} />}
    </View>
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
  const [query, setQuery] = useState('');
  const [showAddNew, setShowAddNew] = useState(false);
  const bottomSheetRef = useRef<BottomSheet>(null);

  useEffect(() => {
    if (picker.open) {
      Keyboard.dismiss();
      bottomSheetRef.current?.expand();
    } else {
      bottomSheetRef.current?.close();
      setQuery('');
      setShowAddNew(false);
    }
  }, [picker.open]);

  const filteredOptions = useMemo(() => {
    const baseOptions = query && picker.allOptions ? picker.allOptions : (picker.options || []);
    const lowerQuery = query.toLowerCase().trim();
    if (!lowerQuery) return baseOptions.filter(o => o?.label && o.value !== '__ADD_NEW__');
    return baseOptions.filter(o => o?.label && o.value !== '__ADD_NEW__' && o.label.toLowerCase().includes(lowerQuery));
  }, [picker.options, picker.allOptions, query]);

  const handleClose = useCallback(() => setPicker({ ...picker, open: false }), [picker, setPicker]);

  const handleSelect = (option: { label: string; value: any }) => {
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
    setPicker({ ...picker, open: false });
  };

  const renderBackdrop = useCallback((props: any) => (
    <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} pressBehavior="close" opacity={0.5} />
  ), []);

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.modalHeader}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {showAddNew ? `Agregar nuevo` : `${picker.displayName || picker.field}`}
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

  if (picker.multiSelect) return <MultiSelectModal picker={picker} setPicker={setPicker} setForm={setForm} form={form} />;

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
      {showAddNew ? (
        <BottomSheetView style={{ padding: 16 }}>
          {renderHeader()}
          <AddNewItemModal fieldName={picker.field || ''} onAdd={(v) => { setField(picker.field!, v); setPicker({ ...picker, open: false }); }} onCancel={() => setShowAddNew(false)} />
        </BottomSheetView>
      ) : (
        <BottomSheetFlatList
          data={filteredOptions}
          keyExtractor={(item, i) => `${item.value}-${i}`}
          ListHeaderComponent={renderHeader}
          stickyHeaderIndices={[0]}
          renderItem={({ item }) => (
            <OptionItem
              option={item}
              isSelected={item.label === form?.[picker.field || '']}
              onPress={handleSelect}
              style={styles.optionItem}
              textStyle={styles.optionText}
            />
          )}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40, paddingHorizontal: 16 }}
          keyboardShouldPersistTaps="handled"
        />
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheetBackground: { backgroundColor: colors.primary.white, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  dragHandle: { width: 40, height: 4, backgroundColor: '#E5E7EB', alignSelf: 'center', marginBottom: 8 },
  headerContainer: { backgroundColor: colors.primary.white, paddingTop: 4, paddingBottom: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  headerTitle: { ...globalTextStyles.heading3, color: colors.primary.dark, fontSize: 18, fontWeight: '800', flex: 1, textTransform: 'capitalize' },
  closeButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F3F4F6', borderRadius: 12, paddingHorizontal: 12, height: 46, borderWidth: 1, borderColor: '#E5E7EB' },
  searchInput: { flex: 1, color: colors.text.dark, fontSize: 16, paddingVertical: 0 },
  optionItem: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  optionContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  optionText: { ...globalTextStyles.bodyMedium, color: colors.text.dark, fontSize: 16 },
});
