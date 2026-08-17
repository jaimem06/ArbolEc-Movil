import React, { useMemo, useState, memo, useCallback, useEffect, useRef } from 'react';
import { Keyboard, TouchableOpacity, View, Text, StyleSheet, Dimensions, ActivityIndicator, Modal, KeyboardAvoidingView, Platform, Pressable, ScrollView, FlatList, TextInput, PanResponder, Animated } from 'react-native';
import { globalTextStyles, colors } from '@styles/theme';
import { PickerState } from '../../types';
import { useNestedSetter } from '../../useNestedSetter';
import { MaterialIcons } from '@expo/vector-icons';
import AddNewItemModal from '../AddNewItemModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StorageService } from '@utils/storage';
import {
  insertLocalFamily, insertLocalSite, insertLocalSpecie, getLocalFamilies,
  insertLocalCommonName, findLocalSpecieByName,
  deleteLocalFamily, deleteLocalSpecie, deleteLocalCommonName, deleteLocalSite,
  renameLocalFamily, renameLocalSpecie, renameLocalCommonName, renameLocalSite,
  type DeletePendingResult, type RenamePendingResult,
} from '../../data/localSelectService';
import { useRegisterCatalogs } from '../../context/RegisterCatalogsContext';
import { showAlert, showConfirm } from '@components/Alerts';
import { getOptionIcon, normalizeText } from '../SelectModal/SelectModal.helpers';
import { getRecentOptions, rememberRecentOption, supportsRecentOptions } from '../../data/recentOptionsService';
import { useScreenDimensions } from '../../../../hooks/useScreenDimensions';


const { height: SCREEN_HEIGHT } = Dimensions.get('window');

// Campos cuyo catalogo se puede corregir localmente antes del push.
const LOCAL_EDITABLE_FIELDS = new Set(['familia', 'especie', 'nombreComun', 'sitio']);

const FIELD_ID_KEY: Record<string, string | undefined> = {
  familia: 'familiaId',
  especie: 'especieId',
  nombreComun: 'nombreComunId',
  sitio: 'sitioId',
};

const DELETE_LOCAL_BY_FIELD: Record<string, (args: { id: number }) => Promise<DeletePendingResult>> = {
  familia: deleteLocalFamily,
  especie: deleteLocalSpecie,
  nombreComun: deleteLocalCommonName,
  sitio: deleteLocalSite,
};

const RENAME_LOCAL_BY_FIELD: Record<string, (args: { id: number; newName: string }) => Promise<RenamePendingResult>> = {
  familia: renameLocalFamily,
  especie: renameLocalSpecie,
  nombreComun: renameLocalCommonName,
  sitio: renameLocalSite,
};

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

const PulsingDot = () => {
  const scale = useRef(new Animated.Value(0.8)).current;
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.3, duration: 1000, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 0.8, duration: 1000, useNativeDriver: true })
        ]),
        Animated.sequence([
          Animated.timing(opacity, { toValue: 1, duration: 1000, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0.3, duration: 1000, useNativeDriver: true })
        ])
      ])
    ).start();
  }, [scale, opacity]);

  return <Animated.View style={[styles.pulsingDot, { opacity, transform: [{ scale }] }]} />;
};

export interface OptionItemData {
  label: string;
  value: any;
  isNew?: boolean;
  estadoValidacion?: string;
}

const OptionItem = memo(({ option, isSelected, onPress, style, textStyle, icon, onEditLocal, onDeleteLocal }: { option: OptionItemData; isSelected: boolean; onPress: (opt: any) => void; style?: any; textStyle?: any; icon?: React.ReactNode; onEditLocal?: (opt: any) => void; onDeleteLocal?: (opt: any) => void }) => (
  <TouchableOpacity
    onPress={() => onPress(option)}
    style={[style, isSelected && { backgroundColor: 'rgba(160, 230, 126, 0.15)', borderRadius: 12, paddingHorizontal: 16, borderBottomWidth: 0, marginVertical: 4 }]}
    activeOpacity={0.7}
  >
    <View style={styles.optionContent}>
      {icon && (
        <View style={[localStyles.iconContainer, isSelected ? localStyles.iconContainerSelected : null]}>
          {icon}
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 10 }}>
        <Text style={[textStyle, isSelected && { color: colors.primary.green, fontWeight: '800' }]} numberOfLines={icon ? 3 : 2}>
          {option.label}
        </Text>
        {(option.isNew || option.estadoValidacion === 'pendiente') && (
          <View style={styles.badgeNew}>
            <PulsingDot />
            <Text style={styles.badgeNewText}>NUEVO</Text>
          </View>
        )}
      </View>
      {/* Acciones de catalogo LOCAL (aun no enviado): ventana para corregir un nombre mal escrito
          o descartarlo antes de que el push lo cree en el servidor. Iconos visibles, no menu
          oculto: en campo hay que verlos sin descubrirlos. */}
      {onEditLocal && (
        <TouchableOpacity
          onPress={() => onEditLocal(option)}
          style={localStyles.rowAction}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
        >
          <MaterialIcons name="edit" size={20} color={colors.primary.white} />
        </TouchableOpacity>
      )}
      {onDeleteLocal && (
        <TouchableOpacity
          onPress={() => onDeleteLocal(option)}
          style={localStyles.rowAction}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
        >
          <MaterialIcons name="delete-outline" size={20} color="#FCA5A5" />
        </TouchableOpacity>
      )}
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
  </TouchableOpacity>
));

export default function OptionSelectModal({
  picker, setPicker, setForm, form, lookupFamilyBySpecie, lookupSpecieByCommonName,
}: {
  picker: PickerState; setPicker: (p: PickerState) => void; setForm: React.Dispatch<any>; form?: any;
  lookupFamilyBySpecie?: (specieId?: number) => any; lookupSpecieByCommonName?: (commonNameId?: number) => any;
}) {
  const insets = useSafeAreaInsets();
  const setField = useNestedSetter(setForm);
  const { isTablet } = useScreenDimensions();

  // Grilla: opciones cortas y con icono (riesgos, niveles, prioridad) se leen mejor en columnas.
  // El step declara `optionLayout: 'grid'`; el resto de pickers sigue en lista de una columna.
  const optionColumns = picker.optionLayout === 'grid' ? (isTablet ? 3 : 2) : 1;

  // Un pseudonimo necesita especie (FK). Se usa la seleccionada y, si solo hay el nombre escrito,
  // se ancla a la fila real del catalogo por nombre (misma resolucion que usa el push).
  const resolveSpecieIdForCommonName = useCallback(async (): Promise<number | undefined> => {
    if (form?.especieId != null) return form.especieId;
    const specieName = String(form?.especie ?? '').trim();
    if (!specieName) return undefined;
    try {
      const specie = await findLocalSpecieByName(specieName);
      return specie?.id;
    } catch (e) {
      console.warn('resolveSpecieIdForCommonName error:', e);
      return undefined;
    }
  }, [form?.especieId, form?.especie]);

  const [query, setQuery] = useState('');
  const [showAddNew, setShowAddNew] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [customInputBaseOption, setCustomInputBaseOption] = useState<string | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [recentLabels, setRecentLabels] = useState<string[]>([]);
  const [renamingOption, setRenamingOption] = useState<{ label: string; value: any } | null>(null);
  const { refreshCatalogs } = useRegisterCatalogs();

  // Se releen al abrir: si el usuario eligio algo en otra entrada del formulario, la lista ya
  // refleja ese uso sin recargar el step.
  useEffect(() => {
    if (!picker.open) return;
    let cancelled = false;
    getRecentOptions(picker.field).then(list => {
      if (!cancelled) setRecentLabels(list);
    });
    return () => { cancelled = true; };
  }, [picker.open, picker.field]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => setKeyboardHeight(e.endCoordinates.height));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => { showSub.remove(); hideSub.remove(); };
  }, []);

  const getFieldValue = useCallback((path?: string) => {
    if (!path || !form) return null;
    return path.includes('.')
      ? path.split('.').reduce((obj: any, key: string) => obj?.[key], form)
      : form[path];
  }, [form]);

  useEffect(() => {
    if (picker.open) {
      Keyboard.dismiss();
      if (picker.multiSelect) {
        const val = getFieldValue(picker.field);
        setSelectedItems(val && typeof val === 'string' ? val.split(', ').filter(Boolean) : []);
      }
    } else {
      setQuery('');
      setShowAddNew(false);
      setCustomInputBaseOption(null);
      if (picker.multiSelect) setSelectedItems([]);
    }
  }, [picker.open, picker.field, picker.multiSelect, getFieldValue]);

  const { regularOptions, addNewOption } = useMemo(() => {
    const baseOptions = query && picker.allOptions ? picker.allOptions : (picker.options || []);
    const addNew = baseOptions.find(o => o?.value === '__ADD_NEW__');
    const lowerQuery = query.toLowerCase().trim();

    let filtered = baseOptions.filter(o => o?.label && o.value !== '__ADD_NEW__');
    if (lowerQuery) {
      filtered = filtered.filter(o => o.label.toLowerCase().includes(lowerQuery));
    }

    // Catalogos largos: alfabetico y con los ultimos usados arriba, que es como el tecnico
    // recorre la lista en campo. Los pickers de escala (riesgo, prioridad, fitosanitario)
    // conservan el orden del catalogo, donde la secuencia significa algo.
    if (supportsRecentOptions(picker.field)) {
      const sorted = [...filtered].sort((a, b) =>
        normalizeText(a.label).localeCompare(normalizeText(b.label)),
      );
      if (recentLabels.length > 0) {
        const rank = new Map(recentLabels.map((label, i) => [label.toLowerCase(), i]));
        const isRecent = (label: string) => rank.has(label.toLowerCase());
        const recents = sorted
          .filter(o => isRecent(o.label))
          .sort((a, b) => rank.get(a.label.toLowerCase())! - rank.get(b.label.toLowerCase())!);
        filtered = [...recents, ...sorted.filter(o => !isRecent(o.label))];
      } else {
        filtered = sorted;
      }
    }

    return { regularOptions: filtered, addNewOption: addNew };
  }, [picker.options, picker.allOptions, picker.field, query, recentLabels]);

  const combinedOptions = useMemo(() => {
    if (!picker.multiSelect) return regularOptions;
    const optionLabels = new Set(regularOptions.map(o => o.label));
    const customOptions = selectedItems
      .filter(item => !optionLabels.has(item))
      .map(item => ({ label: item, value: item }));
    return [...regularOptions, ...customOptions];
  }, [regularOptions, selectedItems, picker.multiSelect]);

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    setPicker({ ...picker, open: false });
  }, [picker, setPicker]);

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 5,
    onPanResponderRelease: (_, gestureState) => {
      if (gestureState.dy > 40 || gestureState.vy > 0.5) {
        handleClose();
      }
    },
  }), [handleClose]);

  // Un catalogo es LOCAL mientras su id sea negativo (reservado offline). Solo esos se pueden
  // renombrar/eliminar: lo que ya vino del servidor tiene id positivo y no se toca desde aqui.
  const isLocalOption = useCallback((option: { value: any }) => (
    LOCAL_EDITABLE_FIELDS.has(picker.field ?? '') && typeof option.value === 'number' && option.value < 0
  ), [picker.field]);

  const clearFieldSelection = useCallback(() => {
    if (!picker.field) return;
    setField(picker.field, '');
    const idField = FIELD_ID_KEY[picker.field];
    if (idField) setField(idField, undefined);
  }, [picker.field, setField]);

  /**
   * `picker.options` es una instantanea tomada al abrir el selector; refreshCatalogs() actualiza el
   * provider pero no esta lista ya montada. Se aplica el cambio tambien aqui para que el usuario vea
   * el resultado sin cerrar y reabrir.
   */
  const applyLocalOptionMutation = useCallback((value: any, newLabel: string | null) => {
    const mutate = (list?: { label: string; value: any }[]) => {
      if (!list) return list;
      return newLabel == null
        ? list.filter(o => o.value !== value)
        : list.map(o => (o.value === value ? { ...o, label: newLabel } : o));
    };
    setPicker({ ...picker, options: mutate(picker.options), allOptions: mutate(picker.allOptions) });
  }, [picker, setPicker]);

  const handleEditLocalOption = useCallback((option: { label: string; value: any }) => {
    setRenamingOption(option);
    setShowAddNew(true);
  }, []);

  const handleDeleteLocalOption = useCallback(async (option: { label: string; value: any }) => {
    const field = picker.field;
    if (!field) return;
    const confirmed = await showConfirm({
      title: `Eliminar "${option.label}"`,
      message: 'Se eliminará solo de este dispositivo, junto con lo que dependa de él. Aún no fue enviado al servidor.',
      confirmText: 'Eliminar',
      variant: 'error',
    });
    if (!confirmed) return;

    const result = await DELETE_LOCAL_BY_FIELD[field]({ id: option.value });
    if (!result.deleted) {
      showAlert({
        title: 'No se pudo eliminar',
        message: result.reason === 'in_use'
          ? 'Un registro local ya usa este valor. Cámbialo en ese registro y vuelve a intentarlo.'
          : 'Este valor ya fue enviado al servidor o no existe localmente.',
        variant: 'error',
      });
      return;
    }

    if (option.label === getFieldValue(field)) clearFieldSelection();
    applyLocalOptionMutation(option.value, null);
    await refreshCatalogs();
  }, [picker.field, clearFieldSelection, refreshCatalogs, applyLocalOptionMutation]);

  const handleRenameLocalOption = useCallback(async (newName: string) => {
    const field = picker.field;
    if (!field || !renamingOption) return;

    const result = await RENAME_LOCAL_BY_FIELD[field]({ id: renamingOption.value, newName });
    if (!result.ok) {
      showAlert({
        title: 'No se pudo renombrar',
        message: result.reason === 'duplicate'
          ? 'Ya existe otro con ese nombre.'
          : 'Este valor ya fue enviado al servidor o no existe localmente.',
        variant: 'error',
      });
      return;
    }

    // Si estaba seleccionado, el formulario debe quedar con el nombre nuevo: el push envia el
    // texto, no el id local.
    if (renamingOption.label === getFieldValue(field)) setField(field, newName.trim());
    applyLocalOptionMutation(renamingOption.value, newName.trim());
    setRenamingOption(null);
    setShowAddNew(false);
    await refreshCatalogs();
  }, [picker.field, renamingOption, setField, refreshCatalogs, applyLocalOptionMutation]);

  const handleSelectSingle = (option: { label: string; value: any }) => {
    if (!picker.field) return;
    if (option.value === '__ADD_NEW__') return setShowAddNew(true);

    // Se registra antes de cualquier salida temprana para que tambien cuente la seleccion por
    // handler custom (desambiguacion). No bloquea: la seleccion sigue siendo de un solo click.
    rememberRecentOption(picker.field, option.label).catch(() => {});

    // Handler custom de seleccion (desambiguacion modo Comun): delega y cierra sin la cascada por
    // defecto, para que el step fije especie/familia/nombreComun con su propia logica (portado 7b4f313).
    if (picker.onSelectOption) {
      picker.onSelectOption(option);
      handleClose();
      return;
    }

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
    } else if (picker.field === 'ejeVerde') {
      setField('ejeVerde', option.label); setField('ejeVerdeId', option.value);
    } else if (picker.field === 'emplazamiento') {
      setField('emplazamiento', option.label); setField('emplazamientoId', option.value);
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
      Keyboard.dismiss();
      setShowAddNew(false);
      setCustomInputBaseOption(null);
    } else {
      setIsCreating(true);
      try {
          if (picker.field === 'sitio') {
             const tenantId = await StorageService.getSelectedTenantId();
             // Un sitio sin tenant no se puede vincular (tb_sitio_tenant) y quedaria invisible en
             // el selector, que ahora filtra por tenant activo. Mejor no crearlo a medias.
             if (tenantId == null) {
               showAlert({
                 title: 'Tenant requerido',
                 message: 'Selecciona un tenant activo antes de crear un sitio.',
                 variant: 'error',
               });
               return;
             }
             // LOCAL-ONLY a propósito (modelo del source): el sitio se crea 'pendiente' con id
             // reservado negativo y el SERVIDOR lo crea recién en register-complete, cuando existe
             // un árbol real. El createSite eager que había aquí dejaba sitios huérfanos en el
             // server con cada registro abandonado, y su fila remota nunca convergía con la local.
             const localSiteId = await insertLocalSite(finalValue, tenantId, {
               estadoValidacion: picker.isAdminField ? 'verificado' : 'pendiente',
             });
             if (localSiteId != null) setField('sitioId', localSiteId);
          } else if (picker.field === 'familia') {
             const estadoValidacion = picker.isAdminField ? 'verificado' : 'pendiente';
             insertLocalFamily(finalValue, estadoValidacion).catch(() => {});
             if (picker.relatedFields) {
               picker.relatedFields.forEach((field: string) => {
                 setField(field, '');
                 if (field === 'especie') setField('especieId', undefined);
                 if (field === 'nombreComun') setField('nombreComunId', undefined);
               });
             }
          } else if (picker.field === 'especie') {
             const estadoValidacion = picker.isAdminField ? 'verificado' : 'pendiente';
             if (form?.familiaId) {
               insertLocalSpecie(finalValue, form.familiaId, estadoValidacion).catch(() => {});
             } else if (form?.familia) {
               try {
                 const families = await getLocalFamilies();
                 const fam = families.find(f => f.name.trim().toLowerCase() === String(form.familia).trim().toLowerCase());
                 if (fam) await insertLocalSpecie(finalValue, fam.id, estadoValidacion);
               } catch (e) {
                 console.warn(e);
               }
             }
             if (picker.relatedFields) {
               picker.relatedFields.forEach((field: string) => {
                 setField(field, '');
                 if (field === 'nombreComun') setField('nombreComunId', undefined);
               });
             }
          } else if (picker.field === 'nombreComun') {
             // Sin esto el nombre comun nuevo solo vivia en el formulario: no quedaba pseudonimo
             // local, asi que no reaparecia en el selector ni se podia anclar a la especie.
             const estadoValidacion = picker.isAdminField ? 'verificado' : 'pendiente';
             const specieId = await resolveSpecieIdForCommonName();
             if (specieId != null) {
               const pseudonymId = await insertLocalCommonName(finalValue, specieId, estadoValidacion);
               if (pseudonymId != null) setField('nombreComunId', pseudonymId);
             } else {
               showAlert({
                 title: 'Especie requerida',
                 message: 'Selecciona la especie antes de crear un nombre común.',
                 variant: 'error',
               });
               return;
             }
          }
          setField(picker.field, finalValue);
          if (picker.field === 'familia') setField('familiaId', undefined);
          if (picker.field === 'especie') setField('especieId', undefined);
        handleClose();
      } finally {
        setIsCreating(false);
      }
    }
  };

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.modalHeader}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {showAddNew
            ? (renamingOption
                ? `Renombrar: ${renamingOption.label}`
                : (customInputBaseOption ? `Especificar: ${customInputBaseOption}` : `Agregar nuevo`))
            : (picker.displayName || picker.field || 'Seleccionar')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {!showAddNew && addNewOption && (
            <TouchableOpacity 
              style={styles.iconButton} 
              onPress={() => handleSelectSingle(addNewOption)}
              activeOpacity={0.7}
            >
              <MaterialIcons name="add" size={24} color={colors.primary.green} />
            </TouchableOpacity>
          )}
        </View>
      </View>
      {!showAddNew && (
        <View style={styles.searchContainer}>
          <MaterialIcons name="search" size={20} color={colors.text.medium} style={{ marginRight: 8 }} />
          <TextInput
            placeholder={picker.searchPlaceholder || 'Buscar...'}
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
    <Modal
      visible={picker.open}
      // 'fade' abre más seco que 'slide': la data ya está en memoria (RegisterCatalogsProvider), así
      // que la demora percibida era la animación de presentación del Modal nativo, no la lista.
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={{ flex: 1, paddingBottom: keyboardHeight }}>
        <View style={{ flex: 1, backgroundColor: 'transparent', justifyContent: 'flex-end' }}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
          
          <View style={[styles.sheetBackground, { maxHeight: SCREEN_HEIGHT * 0.5, flexShrink: 1 }]}>
            <View {...panResponder.panHandlers} style={styles.dragHandleContainer}>
              <View style={styles.dragHandle} />
            </View>

            {renderHeader()}

            {showAddNew ? (
              <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                {isCreating ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={colors.primary.green} />
                    <Text style={styles.loadingText}>Guardando...</Text>
                  </View>
                ) : (
                  <AddNewItemModal
                    fieldName={customInputBaseOption || picker.field || ''}
                    initialValue={renamingOption?.label ?? ''}
                    submitLabel={renamingOption ? 'RENOMBRAR' : 'AGREGAR'}
                    onAdd={renamingOption ? handleRenameLocalOption : handleAddNewItem}
                    onCancel={() => {
                      Keyboard.dismiss();
                      setShowAddNew(false);
                      setCustomInputBaseOption(null);
                      setRenamingOption(null);
                    }}
                  />
                )}
              </View>
            ) : picker.multiSelect ? (
              <ScrollView 
                contentContainerStyle={[styles.contentWrapper, { paddingBottom: insets.bottom + 20 }]}
                keyboardShouldPersistTaps="handled"
              >
                {combinedOptions.length === 0 ? (
                  <View style={styles.emptyContainer}>
                    <MaterialIcons name="search-off" size={48} color={colors.text.tertiary} />
                    <Text style={styles.emptyText}>No hay opciones disponibles</Text>
                  </View>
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
              </ScrollView>
            ) : (
              <FlatList
                // numColumns no se puede cambiar en caliente: la key fuerza el remount al alternar
                // entre picker de lista y picker de grilla.
                key={`opts-${optionColumns}`}
                data={regularOptions}
                keyExtractor={(item, i) => `${item.value}-${i}`}
                numColumns={optionColumns}
                columnWrapperStyle={optionColumns > 1 ? styles.gridRow : undefined}
                renderItem={({ item }) => {
                  const icon = getOptionIcon(picker.field, item.label, 38);
                  return (
                    <OptionItem
                      option={item}
                      // markOptionsSelected excluye pendientes: en el modal informativo, lo validado
                      // se ve "seleccionado" y lo creado offline se distingue (con su badge NUEVO).
                      isSelected={picker.markOptionsSelected
                        ? item.estadoValidacion !== 'pendiente'
                        : item.label === getFieldValue(picker.field)}
                      onPress={handleSelectSingle}
                      style={optionColumns > 1 ? styles.optionItemGrid : styles.optionItem}
                      textStyle={styles.optionText}
                      icon={icon}
                      onEditLocal={isLocalOption(item) ? handleEditLocalOption : undefined}
                      onDeleteLocal={isLocalOption(item) ? handleDeleteLocalOption : undefined}
                    />
                  );
                }}
                contentContainerStyle={{ paddingBottom: insets.bottom + 20, paddingHorizontal: 16 }}
                keyboardShouldPersistTaps="handled"
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const localStyles = StyleSheet.create({
  rowAction: { paddingHorizontal: 6, paddingVertical: 4, marginLeft: 2 },
  selectedItemChip: { backgroundColor: colors.primary.green, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, borderWidth: 1.5, borderColor: colors.primary.green },
  selectedItemText: { ...globalTextStyles.bodyMedium, color: colors.primary.dark, fontWeight: '800', fontSize: 14 },
  unselectedItemChip: { backgroundColor: 'rgba(255, 255, 255, 0.05)', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, borderWidth: 1.5, borderColor: 'rgba(255, 255, 255, 0.1)' },
  unselectedItemText: { ...globalTextStyles.bodyMedium, color: colors.primary.white, fontWeight: '600', fontSize: 14 },
  iconContainer: {
    marginRight: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 14,
    padding: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 3,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 1)',
    justifyContent: 'center',
    alignItems: 'center',
    opacity: 0.85,
  },
  iconContainerSelected: {
    backgroundColor: colors.primary.white,
    borderColor: colors.primary.green,
    borderWidth: 1.5,
    shadowColor: colors.primary.green,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
    opacity: 1,
    transform: [{ scale: 1.05 }],
  },
});

const styles = StyleSheet.create({
  sheetBackground: { 
    backgroundColor: colors.primary.dark, 
    borderTopLeftRadius: 24, 
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -5 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 25,
  },
  dragHandleContainer: { width: '100%', paddingVertical: 12, alignItems: 'center', backgroundColor: 'transparent' },
  dragHandle: { width: 40, height: 5, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 3 },
  headerContainer: { backgroundColor: colors.primary.dark, paddingBottom: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingHorizontal: 16 },
  headerTitle: { ...globalTextStyles.heading3, color: colors.text.primary, fontSize: 18, fontWeight: '800', flex: 1, textTransform: 'capitalize' },
  iconButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)', justifyContent: 'center', alignItems: 'center' },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, paddingHorizontal: 12, marginHorizontal: 16, height: 46, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  searchInput: { flex: 1, color: colors.primary.white, fontSize: 16, paddingVertical: 0 },
  optionItem: { paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  gridRow: { gap: 10 },
  optionItemGrid: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  optionContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  optionText: { ...globalTextStyles.bodyMedium, color: colors.primary.white, fontSize: 17, fontWeight: '500' },
  contentWrapper: { paddingHorizontal: 16 },
  selectedItemsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 20 },
  emptyContainer: { paddingVertical: 40, alignItems: 'center', justifyContent: 'center' },
  emptyText: { ...globalTextStyles.bodyMedium, color: colors.text.tertiary, textAlign: 'center', marginTop: 12, fontWeight: '500' },
  loadingContainer: { alignItems: 'center', justifyContent: 'center', padding: 20 },
  loadingText: { marginTop: 12, color: colors.text.secondary, fontWeight: '600' },
  badgeNew: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    marginLeft: 8,
    gap: 5,
  },
  pulsingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary.green,
  },
  badgeNewText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.primary.green,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
