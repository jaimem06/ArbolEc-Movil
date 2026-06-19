import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Animated, FlatList, Keyboard, LayoutChangeEvent, Modal, PanResponder, Platform, SectionList, TouchableOpacity, View, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '@styles/theme';
import { PickerState } from '../../types';
import { useNestedSetter } from '../../useNestedSetter';
import { MaterialIcons } from '@expo/vector-icons';
import AddNewItemModal from '../AddNewItemModal';
import { useScreenDimensions } from '../../../../hooks/useScreenDimensions';
import { createSelectModalStyles, getIconSizes } from './SelectModal.styles';
import {
  buildOptionSections,
  getVisibleOptions,
  MAX_VISIBLE_OPTIONS,
  optionKey,
  shouldUseTwoColumnOptions,
} from './SelectModal.helpers';
import type { SelectOption } from './SelectModal.helpers';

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
  const { isTablet, isLandscape, height } = useScreenDimensions();
  const iconSizes = getIconSizes(isTablet);
  const insets = useSafeAreaInsets();

  const setField = useNestedSetter(setForm);
  const [query, setQuery] = useState('');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [showAddNew, setShowAddNew] = useState(false);
  const [customInputBaseOption, setCustomInputBaseOption] = useState<string | null>(null);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [modalVisible, setModalVisible] = useState(false);
  // Altura real del chrome superior (handle+header y buscador fijo) medida con onLayout.
  const [topChromeH, setTopChromeH] = useState(0);
  const [bottomChromeH, setBottomChromeH] = useState(0);
  // Altura real del contenido de la lista (incluye opciones que envuelven a 2 líneas en grid),
  // medida con onContentSizeChange. El estimado por fila solo sirve de fallback hasta medir.
  const [measuredContentH, setMeasuredContentH] = useState(0);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const handleContentSizeChange = (_width: number, contentHeight: number) =>
    setMeasuredContentH(prev => (Math.abs(prev - contentHeight) < 1 ? prev : contentHeight));

  const handleTopChromeLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height);
    setTopChromeH(prev => (prev === next ? prev : next));
  };
  const handleBottomChromeLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height);
    setBottomChromeH(prev => (prev === next ? prev : next));
  };

  useEffect(() => {
    if (picker.open) {
      dragY.setValue(0);
      setModalVisible(true);
      Animated.timing(fadeAnim, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    } else {
      Animated.timing(fadeAnim, { toValue: 0, duration: 120, useNativeDriver: true }).start(
        () => setModalVisible(false),
      );
    }
  }, [picker.open]);

  useEffect(() => {
    const handleKeyboardShow = (event: any) => {
      const keyboardTop = event?.endCoordinates?.screenY;
      const keyboardHeight = event?.endCoordinates?.height ?? 0;
      const measuredOffset = typeof keyboardTop === 'number'
        ? Math.max(0, height - keyboardTop)
        : keyboardHeight;

      setKeyboardOffset(Math.max(0, measuredOffset - insets.bottom));
    };

    const handleKeyboardHide = () => setKeyboardOffset(0);
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSubscription = Keyboard.addListener(showEvent, handleKeyboardShow);
    const hideSubscription = Keyboard.addListener(hideEvent, handleKeyboardHide);

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [height, insets.bottom]);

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
    }
  }, [picker.open, picker.field, form]);

  // Descarta la medición previa al cambiar de campo, búsqueda o panel: cada conjunto de opciones
  // tiene su propia altura real y no debe arrastrar la del anterior.
  useEffect(() => {
    setMeasuredContentH(0);
  }, [picker.field, query, showAddNew]);

  const filteredOptions = useMemo(() => {
    return getVisibleOptions(picker.options, query);
  }, [picker.options, query]);

  const combinedOptions = useMemo(() => {
    const optionLabels = new Set(filteredOptions.map(o => o.label));
    const customOptions: SelectOption[] = selectedItems
      .filter(item => !optionLabels.has(item))
      .map(item => ({ label: item, value: item }));
    return [...filteredOptions, ...customOptions];
  }, [filteredOptions, selectedItems]);

  const optionSections = useMemo(() => buildOptionSections(combinedOptions), [combinedOptions]);
  const useTwoColumnOptions = shouldUseTwoColumnOptions(picker, combinedOptions.length);
  // Derivado de los tokens reales del optionItem (sólo afecta la altura natural; la garantía de
  // scroll viene del criterio compuesto por cuenta de opciones).
  const optionRowHeight = Math.max(
    isTablet ? 48 : 40,
    (isTablet ? 20 : 18) + 2 * (isTablet ? spacing.md : spacing.sm),
  );
  const sectionHeaderHeight = isTablet ? 24 : 20;
  const visibleOptionCount = combinedOptions.length;
  const visibleRowCount = useTwoColumnOptions
    ? Math.ceil(visibleOptionCount / 2)
    : visibleOptionCount;
  const estimatedHeaderHeight = combinedOptions.length > MAX_VISIBLE_OPTIONS && !useTwoColumnOptions
    ? Math.min(optionSections.length, 3) * sectionHeaderHeight
    : 0;
  const rawOptionListHeight = combinedOptions.length === 0
    ? (isTablet ? 104 : 80)
    : Math.max(
      optionRowHeight,
      visibleRowCount * optionRowHeight +
        Math.max(visibleRowCount - 1, 0) * spacing.sm +
        estimatedHeaderHeight,
    ) + spacing.md;
  const keyboardOpen = keyboardOffset > 0;
  const noKeyboardRatio = isTablet ? 0.5 : isLandscape ? 0.78 : 0.6;
  const showSearchField = !picker.hideSearch && !showAddNew;
  const spaceAboveKeyboard = height - keyboardOffset;
  const modalMaxHeight = keyboardOpen
    ? Math.max(0, spaceAboveKeyboard)
    : Math.max(
      isTablet ? 320 : 220,
      Math.min(height * noKeyboardRatio, spaceAboveKeyboard),
    );
  // Chrome no-lista medido con onLayout. El bottomControls ahora mide sólo "CONFIRMAR".
  // Fallback conservador (sobreestima) hasta el primer layout.
  const contentPadV = (isTablet ? spacing.lg : spacing.md) + spacing.xs;
  const fallbackTopChrome = isTablet
    ? showSearchField
      ? 196
      : 132
    : showSearchField
      ? 156
      : 100;
  const fallbackBottomChrome = isTablet ? 104 : 80;
  const effectiveTop = topChromeH > 0 ? topChromeH : fallbackTopChrome;
  const effectiveBottom = bottomChromeH > 0 ? bottomChromeH : fallbackBottomChrome;
  const availableListHeight = modalMaxHeight - effectiveTop - effectiveBottom - contentPadV;
  // Altura natural real: medición de contenido cuando existe, estimado por fila como fallback.
  // Robusto ante opciones que envuelven a 2 líneas (el estimado asume 1 línea y subestima).
  const naturalOptionListHeight = measuredContentH > 0 ? measuredContentH : rawOptionListHeight;
  // Clamp a >= 0: si ni una fila cabe, se prioriza mantener buscador+confirmar visibles.
  const optionListHeight = Math.min(naturalOptionListHeight, Math.max(0, availableListHeight));
  const shouldScrollOptions =
    combinedOptions.length > MAX_VISIBLE_OPTIONS || naturalOptionListHeight > optionListHeight + 1;
  const styles = createSelectModalStyles(isTablet, modalMaxHeight, optionListHeight);
  const keyboardPanelOffset = keyboardOpen ? keyboardOffset : 0;
  // Gap inferior estándar de los slices: safe-area + colchón cómodo para el pulgar. Mismo criterio
  // en SelectModal para que single-select y multi-select rematen igual sobre el borde inferior.
  const listBottomGap = insets.bottom + (isTablet ? spacing.xl : spacing.lg);

  const handleStartAddNew = (baseOption: string | null = null) => {
    Keyboard.dismiss();
    setQuery('');
    setCustomInputBaseOption(baseOption);
    setShowAddNew(true);
  };

  const handleSelect = (option: { label: string; value: any }) => {
    if (isCustomInputOption(option.label)) {
      handleStartAddNew(option.label);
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
  };

  const handleAddNew = (value: string) => {
    const finalValue = value.trim();
    if (!finalValue) return;

    setSelectedItems(prev => {
      const exists = prev.some(item => item.toLowerCase() === finalValue.toLowerCase());
      if (exists) return prev;
      return [...prev, finalValue];
    });
    setShowAddNew(false);
    setCustomInputBaseOption(null);
  };

  const handleClose = () => {
    Keyboard.dismiss();
    setKeyboardOffset(0);
    setQuery('');
    setShowAddNew(false);
    setSelectedItems([]);
    setCustomInputBaseOption(null);
    setPicker({ open: false });
  };

  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;

  const dragY = useRef(new Animated.Value(0)).current;

  const dragSnapBack = useRef(() => {
    Animated.spring(dragY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
  });

  const dragClose = useRef(() => {
    Animated.timing(dragY, { toValue: 600, duration: 200, useNativeDriver: true }).start(() => {
      handleCloseRef.current();
    });
  });

  const handleBarPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (_, { dy }) => { if (dy > 0) dragY.setValue(dy); },
      onPanResponderRelease: (_, { dy, vy }) => {
        const goingUp = vy < 0;
        if (!goingUp && (vy > 0.5 || dy > 80)) dragClose.current();
        else dragSnapBack.current();
      },
    })
  ).current;

  const headerSwipePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, { dy, dx }) => dy > 10 && dy > Math.abs(dx),
      onMoveShouldSetPanResponderCapture: (_, { dy, dx }) =>
        dy > 10 && dy > Math.abs(dx),
      onPanResponderMove: (_, { dy }) => { if (dy > 0) dragY.setValue(dy); },
      onPanResponderRelease: (_, { dy, vy }) => {
        const goingUp = vy < 0;
        if (!goingUp && (vy > 0.5 || dy > 80)) dragClose.current();
        else dragSnapBack.current();
      },
    })
  ).current;

  const handleConfirm = () => {
    if (!picker.field) return;
    const value = selectedItems.join(', ');
    setField(picker.field, value);
    handleClose();
  };

  const renderOption = ({ item }: { item: SelectOption }) => {
    const isSelected = selectedItems.includes(item.label);

    return (
      <TouchableOpacity
        onPress={() => handleSelect(item)}
        style={[
          styles.optionItem,
          useTwoColumnOptions && styles.optionItemGrid,
          isSelected && styles.optionItemSelected,
        ]}
        activeOpacity={0.7}
      >
        <MaterialIcons
          name={isSelected ? 'check-circle' : 'radio-button-unchecked'}
          size={iconSizes.optionCheckboxIcon}
          color={isSelected ? colors.primary.dark : colors.primary.medium}
          style={styles.optionCheckboxContainer}
        />
        <Text
          style={[styles.optionText, isSelected && styles.optionTextSelected]}
          numberOfLines={2}
        >
          {item.label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={modalVisible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
        <View style={styles.overlayContainer}>
        <View style={styles.keyboardAvoidContainer}>
          <Animated.View style={{ transform: [{ translateY: dragY }] }}>
          <View
            style={[styles.modalContainer, { marginBottom: keyboardPanelOffset }]}
            onTouchStart={(event) => event.stopPropagation()}
          >
            {/* Chrome superior (handle + header) medido para reservar espacio real abajo */}
            <View onLayout={handleTopChromeLayout}>
            <View
              style={{ paddingVertical: 10, width: '100%', alignItems: 'center' }}
              {...handleBarPan.panHandlers}
            >
              <View style={styles.handleBar} />
            </View>

            {/* Header */}
            <View style={styles.headerContainer} {...headerSwipePan.panHandlers}>
              <View style={styles.headerTitleGroup}>
                <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
                  {showAddNew
                    ? customInputBaseOption
                      ? `Especificar: ${customInputBaseOption}`
                      : 'Agregar nuevo'
                    : `${picker.displayName || picker.field}`}
                </Text>
              </View>
              <View style={styles.headerActions}>
                <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
                  <MaterialIcons
                    name="close"
                    size={iconSizes.closeIcon}
                    color={colors.text.white}
                  />
                </TouchableOpacity>
              </View>
            </View>
            {showSearchField && (
              <View style={styles.topSearchWrapper}>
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
                    style={styles.searchInput}
                    returnKeyType="search"
                  />
                  {query.length > 0 && (
                    <TouchableOpacity
                      onPress={() => setQuery('')}
                      style={styles.searchCloseButton}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel="Limpiar búsqueda"
                    >
                      <MaterialIcons
                        name="close"
                        size={iconSizes.searchIcon}
                        color={colors.text.secondary}
                      />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}
            </View>

            <View style={[styles.contentWrapper, showAddNew && { paddingBottom: listBottomGap }]}>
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
                useTwoColumnOptions ? (
                  <FlatList
                    data={combinedOptions}
                    keyExtractor={optionKey}
                    renderItem={renderOption}
                    numColumns={2}
                    columnWrapperStyle={styles.gridRow}
                    ItemSeparatorComponent={() => <View style={styles.optionSeparator} />}
                    ListEmptyComponent={
                      <View style={styles.emptyContainer}>
                        <Text style={styles.emptyText}>No hay opciones disponibles</Text>
                      </View>
                    }
                    style={styles.optionsGrid}
                    contentContainerStyle={styles.optionsListContent}
                    onContentSizeChange={handleContentSizeChange}
                    scrollEnabled={shouldScrollOptions}
                    showsVerticalScrollIndicator={shouldScrollOptions}
                    keyboardShouldPersistTaps="handled"
                    removeClippedSubviews={Platform.OS === 'android'}
                  />
                ) : (
                  <SectionList
                    sections={optionSections}
                    keyExtractor={optionKey}
                    renderItem={renderOption}
                    renderSectionHeader={({ section }) =>
                      section.showHeader ? (
                        <View style={styles.sectionHeader}>
                          <Text style={styles.sectionHeaderText}>{section.title}</Text>
                        </View>
                      ) : null
                    }
                    ItemSeparatorComponent={() => <View style={styles.optionSeparator} />}
                    ListEmptyComponent={
                      <View style={styles.emptyContainer}>
                        <Text style={styles.emptyText}>No hay opciones disponibles</Text>
                      </View>
                    }
                    style={styles.optionsListMultiSelect}
                    contentContainerStyle={styles.optionsListContent}
                    onContentSizeChange={handleContentSizeChange}
                    scrollEnabled={shouldScrollOptions}
                    showsVerticalScrollIndicator={shouldScrollOptions}
                    keyboardShouldPersistTaps="handled"
                    stickySectionHeadersEnabled={false}
                    initialNumToRender={MAX_VISIBLE_OPTIONS}
                    maxToRenderPerBatch={MAX_VISIBLE_OPTIONS + 2}
                    windowSize={5}
                    removeClippedSubviews={Platform.OS === 'android'}
                  />
                )
              )}
            </View>

            {!showAddNew && (
              <View
                style={[styles.bottomControls, { paddingBottom: listBottomGap }]}
                onLayout={handleBottomChromeLayout}
              >
                <View style={styles.confirmWrapper}>
                  <TouchableOpacity
                    onPress={handleConfirm}
                    style={styles.confirmButton}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.confirmButtonText}>CONFIRMAR SELECCIÓN</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
          </Animated.View>
        </View>
      </View>
      </Animated.View>
    </Modal>
  );
}
