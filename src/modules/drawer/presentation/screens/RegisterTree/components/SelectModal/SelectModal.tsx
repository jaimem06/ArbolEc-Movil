import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Keyboard, LayoutChangeEvent, Modal, PanResponder, Platform, SectionList, TouchableOpacity, View, Text, TextInput, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { showAlert } from '@components/Alerts';
import { colors, spacing } from '@styles/theme';
import { PickerState } from '../../types';
import { useNestedSetter } from '../../useNestedSetter';
import { MaterialIcons } from '@expo/vector-icons';
import AddNewItemModal from '../AddNewItemModal';
import { StorageService } from '@utils/storage';
import {
  getLocalFamilies, getLocalSpecies,
  insertLocalFamily, insertLocalSpecie, insertLocalCommonName, insertLocalSite,
} from '../../data/localSelectService';
import { createSite } from '../../data/selectService';
import { useScreenDimensions } from '../../../../hooks/useScreenDimensions';
import { createSelectModalStyles, getIconSizes } from './SelectModal.styles';
import MultiSelectModal from './MultiSelectModal';
import {
  ADD_NEW_VALUE,
  MAX_VISIBLE_OPTIONS,
  buildOptionSections,
  canShowAddNew,
  getAddNewLabel,
  getVisibleOptions,
  optionKey,
  shouldUseTwoColumnOptions,
} from './SelectModal.helpers';
import type { SelectOption } from './SelectModal.helpers';

const TAXONOMY_FIELDS = ['familia', 'especie', 'nombreComun'];
const TAXONOMY_COLUMN_COUNT = 3;

const chunkOptions = (options: SelectOption[], columnCount: number) => {
  const rows: SelectOption[][] = [];
  for (let index = 0; index < options.length; index += columnCount) {
    rows.push(options.slice(index, index + columnCount));
  }
  return rows;
};

export default function SelectModal({
  picker,
  setPicker,
  setForm,
  form,
  lookupFamilyBySpecie,
  lookupSpecieByCommonName,
}: {
  picker: PickerState;
  setPicker: (p: PickerState) => void;
  setForm: React.Dispatch<any>;
  form?: any;
  lookupFamilyBySpecie?: (specieId?: number) => any;
  lookupSpecieByCommonName?: (commonNameId?: number) => any;
}) {
  const { isTablet, isLandscape, height } = useScreenDimensions();
  const iconSizes = getIconSizes(isTablet);
  const insets = useSafeAreaInsets();

  const setField = useNestedSetter(setForm);
  const [query, setQuery] = useState('');
  const [showAddNew, setShowAddNew] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [modalVisible, setModalVisible] = useState(false);
  // Altura real del chrome (handle+header y buscador) medida con onLayout.
  // 0 = aún sin medir → se usa un fallback conservador hasta el primer layout.
  const [topChromeH, setTopChromeH] = useState(0);
  const [bottomChromeH, setBottomChromeH] = useState(0);
  const fadeAnim = useRef(new Animated.Value(0)).current;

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

  const filteredOptions = useMemo(() => {
    const baseOptions = query && picker.allOptions ? picker.allOptions : picker.options;
    return getVisibleOptions(baseOptions, query);
  }, [picker.options, picker.allOptions, query]);

  const isTaxonomyField = TAXONOMY_FIELDS.includes(picker.field || '');
  const optionSections = useMemo(
    () => buildOptionSections(filteredOptions, isTaxonomyField ? 0 : undefined),
    [filteredOptions, isTaxonomyField],
  );
  const taxonomyGridSections = useMemo(
    () => optionSections.map(section => ({
      ...section,
      data: chunkOptions(section.data, TAXONOMY_COLUMN_COUNT),
    })),
    [optionSections],
  );
  const showAddNewButton = canShowAddNew(picker);
  const addNewButtonLabel = getAddNewLabel(picker);
  const useTwoColumnOptions = !isTaxonomyField && shouldUseTwoColumnOptions(picker, filteredOptions.length);
  // Derivado de los tokens reales del optionItem (minHeight + paddingVertical escalado + lineHeight).
  // Sigue siendo una estimación de la altura *natural*; la garantía de scroll viene del criterio
  // compuesto (cuenta de opciones), no de este valor.
  const optionRowHeight = Math.max(
    isTablet ? 48 : 40,
    (isTablet ? 20 : 18) + 2 * (isTablet ? spacing.md : spacing.sm),
  );
  const sectionHeaderHeight = isTablet ? 24 : 20;
  const visibleOptionCount = Math.min(filteredOptions.length, MAX_VISIBLE_OPTIONS);
  const visibleRowCount = isTaxonomyField
    ? optionSections.reduce((sum, section) => sum + Math.ceil(section.data.length / TAXONOMY_COLUMN_COUNT), 0)
    : useTwoColumnOptions
    ? Math.ceil(visibleOptionCount / 2)
    : visibleOptionCount;
  const estimatedHeaderHeight = (filteredOptions.length > MAX_VISIBLE_OPTIONS || isTaxonomyField) && !useTwoColumnOptions
    ? optionSections.filter(s => s.showHeader).length * sectionHeaderHeight
    : 0;
  const rawOptionListHeight = filteredOptions.length === 0
    ? (isTablet ? 104 : 80)
    : Math.max(
      optionRowHeight,
      visibleRowCount * optionRowHeight +
        Math.max(visibleRowCount - 1, 0) * spacing.sm +
        estimatedHeaderHeight,
    ) + spacing.md;
  const baseModalMaxHeight = height * (isTablet ? 0.82 : isLandscape ? 0.78 : 0.65);
  const modalMaxHeight = Math.max(
    isTablet ? 320 : 220,
    Math.min(baseModalMaxHeight, height - keyboardOffset - spacing.md),
  );
  // Chrome no-lista medido con onLayout. Padding vertical del contentWrapper se toma de los tokens
  // reales (escalan). Fallback conservador (sobreestima) hasta el primer layout para que el buscador
  // nunca aparezca recortado en el primer frame.
  const contentPadV = (isTablet ? spacing.lg : spacing.md) + spacing.xs;
  const fallbackTopChrome = isTablet ? 132 : 100;
  const fallbackBottomChrome = isTablet ? 120 : 96;
  const effectiveTop = topChromeH > 0 ? topChromeH : fallbackTopChrome;
  const effectiveBottom = picker.hideSearch
    ? 0
    : bottomChromeH > 0
    ? bottomChromeH
    : fallbackBottomChrome;
  const availableListHeight = modalMaxHeight - effectiveTop - effectiveBottom - contentPadV;
  // Clamp a >= 0: si ni una fila cabe (teclado + landscape + safe area), se prioriza mantener el
  // buscador visible y la lista hace scroll, en vez de forzar una fila que desborde el maxHeight.
  const optionListHeight = Math.min(rawOptionListHeight, Math.max(0, availableListHeight));
  const shouldScrollOptions =
    isTaxonomyField ||
    filteredOptions.length > MAX_VISIBLE_OPTIONS ||
    rawOptionListHeight > optionListHeight;
  const styles = createSelectModalStyles(isTablet, modalMaxHeight, optionListHeight);
  const keyboardPanelOffset = keyboardOffset > 0
    ? keyboardOffset + (isTablet ? spacing['5xl'] : spacing['4xl'])
    : 0;

  const handleSelect = (option: { label: string; value: any }) => {
    if (!picker.field) return;

    if (option.value === ADD_NEW_VALUE) {
      setShowAddNew(true);
      return;
    }

    setField(picker.field, option.label);

    if (picker.field === 'familia') {
      setField('familiaId', option.value);
      setField('especie', '');
      setField('especieId', undefined);
      setField('nombreComun', '');
      setField('nombreComunId', undefined);
    } else if (picker.field === 'especie' && lookupFamilyBySpecie) {
      setField('especieId', option.value);
      const fam = lookupFamilyBySpecie(option.value);
      if (fam) {
        setField('familia', fam.name);
        setField('familiaId', fam.id);
      }
      setField('nombreComun', '');
      setField('nombreComunId', undefined);
    } else if (picker.field === 'nombreComun' && lookupSpecieByCommonName && lookupFamilyBySpecie) {
      setField('nombreComunId', option.value);
      const specie = lookupSpecieByCommonName(option.value);
      if (specie) {
        setField('especie', specie.scientificName);
        setField('especieId', specie.id);
        const fam = lookupFamilyBySpecie(specie.id);
        if (fam) {
          setField('familia', fam.name);
          setField('familiaId', fam.id);
        }
      }
    } else {
      switch (picker.field) {
        case 'familia':
          setField('familiaId', option.value);
          if (picker.relatedFields) {
            picker.relatedFields.forEach((field: string) => {
              setField(field, '');
              if (field === 'especie') setField('especieId', undefined);
              if (field === 'nombreComun') setField('nombreComunId', undefined);
            });
          }
          break;
        case 'especie':
          setField('especieId', option.value);
          if (picker.relatedFields) {
            picker.relatedFields.forEach((field: string) => {
              setField(field, '');
              if (field === 'nombreComun') setField('nombreComunId', undefined);
            });
          }
          break;
        case 'nombreComun':
          setField('nombreComunId', option.value);
          break;
        case 'parroquia':
          setField('parroquiaId', option.value);
          if (picker.relatedFields) {
            picker.relatedFields.forEach((field: string) => setField(field, ''));
          }
          break;
        case 'sitio':
          setField('sitio', option.label);
          setField('sitioLabel', option.label);
          break;
        case 'ejeVerde':
          setField('ejeVerde', option.label);
          setField('ejeVerdeId', option.value);
          break;
        case 'emplazamiento':
          setField('emplazamiento', option.label);
          setField('emplazamientoId', option.value);
          break;
        default:
          setField(picker.field, option.value);
          break;
      }
    }

    handleClose();
  };

  const handleAddNew = async (value: string) => {
    if (!picker.field) return;

    if (picker.allowAddNew || picker.isAdminField) {
      setIsCreating(true);
      try {
        const token = await StorageService.getToken();
        if (!token) {
          showAlert({ title: 'Error', message: 'No se encontró el token de autenticación', variant: 'error' });
          setIsCreating(false);
          return;
        }

        const estadoValidacion: 'pendiente' | 'verificado' = picker.isAdminField ? 'verificado' : 'pendiente';

        switch (picker.field) {
          case 'familia':
            setField('familia', value);
            setField('familiaId', undefined);
            if (picker.relatedFields) {
              picker.relatedFields.forEach((field: string) => {
                setField(field, '');
                if (field === 'especie') setField('especieId', undefined);
                if (field === 'nombreComun') setField('nombreComunId', undefined);
              });
            }
            await insertLocalFamily(value, estadoValidacion).catch(() => {});
            break;

          case 'especie':
            setField('especie', value);
            setField('especieId', undefined);
            if (picker.relatedFields) {
              picker.relatedFields.forEach((field: string) => {
                setField(field, '');
                if (field === 'nombreComun') setField('nombreComunId', undefined);
              });
            }
            if (form?.familia) {
              getLocalFamilies().then(families => {
                const fam = families.find(f => f.name.trim().toLowerCase() === String(form.familia).trim().toLowerCase());
                if (fam) insertLocalSpecie(value, fam.id, estadoValidacion).catch(() => {});
              }).catch(() => {});
            }
            break;

          case 'nombreComun':
            setField('nombreComun', value);
            setField('nombreComunId', undefined);
            if (form?.especie) {
              getLocalSpecies().then(species => {
                const sp = species.find(s => s.scientificName.trim().toLowerCase() === String(form.especie).trim().toLowerCase());
                if (sp) insertLocalCommonName(value, sp.id, estadoValidacion).catch(() => {});
              }).catch(() => {});
            }
            break;

          case 'parroquia':
            setField('parroquia', value);
            setField('parroquiaId', undefined);
            if (picker.relatedFields) {
              picker.relatedFields.forEach((field: string) => {
                setField(field, '');
              });
            }
            break;

          case 'sitio': {
            const selectedTenantId = await StorageService.getSelectedTenantId();
            // Sin tenant activo no se crea el sitio: evita relaciones huerfanas en backend/local.
            if (selectedTenantId == null) {
              showAlert({
                title: 'Tenant requerido',
                message: 'Selecciona un tenant activo antes de crear un sitio.',
                variant: 'error',
              });
              setIsCreating(false);
              return;
            }

            let remoteSiteId: number | undefined;
            try {
              const siteResult = await createSite(value, 'GPS', 'S1', token, selectedTenantId);
              if (siteResult.success && siteResult.id) {
                remoteSiteId = siteResult.id;
                setField('sitioId', siteResult.id);
              } else {
                setField('sitioId', undefined);
              }
            } catch {
              setField('sitioId', undefined);
            }
            setField('sitio', value);
            setField('sitioLabel', value);
            insertLocalSite(value, selectedTenantId, { remoteSiteId }).catch(() => {});
            break;
          }

          case 'seccion':
            setField('seccion', value);
            break;

          default:
            setField(picker.field, value);
            break;
        }

        setIsCreating(false);
        handleClose();
      } catch (error) {
        console.error('Error creating new item:', error);
        showAlert({ title: 'Error', message: 'Ocurrió un error al crear el elemento', variant: 'error' });
        setIsCreating(false);
      }
      return;
    }

    setField(picker.field, value);
    if (picker.field === 'nombreComun') {
      setField('nombreComunId', undefined);
    }
    handleClose();
  };

  const handleClose = () => {
    Keyboard.dismiss();
    setKeyboardOffset(0);
    setQuery('');
    setShowAddNew(false);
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

  // HandleBar: reclama el responder desde el inicio (sin botones hijos que interferir)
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

  // Header: solo activa en movimiento hacia abajo para no bloquear botones
  const headerSwipePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, { dy, dx }) => dy > 10 && dy > Math.abs(dx),
      onPanResponderMove: (_, { dy }) => { if (dy > 0) dragY.setValue(dy); },
      onPanResponderRelease: (_, { dy, vy }) => {
        const goingUp = vy < 0;
        if (!goingUp && (vy > 0.5 || dy > 80)) dragClose.current();
        else dragSnapBack.current();
      },
    })
  ).current;

  const renderOption = ({ item }: { item: SelectOption }) => {
    const isPending = item.estadoValidacion === 'pendiente';

    return (
      <TouchableOpacity
        onPress={() => handleSelect(item)}
        style={[styles.optionItem, useTwoColumnOptions && styles.optionItemGrid]}
        activeOpacity={0.7}
      >
        <Text style={styles.optionText} numberOfLines={2}>{item.label}</Text>
        {isPending && (
          <View style={styles.pendingBadge}>
            <Text style={styles.pendingBadgeText}>pendiente</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderTaxonomyRow = ({ item: row }: { item: SelectOption[] }) => (
    <View style={styles.taxonomyGridRow}>
      {row.map((option, index) => {
        const isPending = option.estadoValidacion === 'pendiente';

        return (
          <TouchableOpacity
            key={optionKey(option, index)}
            onPress={() => handleSelect(option)}
            style={[styles.optionItem, styles.taxonomyOptionItem]}
            activeOpacity={0.7}
          >
            <Text style={[styles.optionText, styles.taxonomyOptionText]} numberOfLines={3}>
              {option.label}
            </Text>
            {isPending && (
              <View style={styles.pendingBadge}>
                <Text style={styles.pendingBadgeText}>pendiente</Text>
              </View>
            )}
          </TouchableOpacity>
        );
      })}
      {row.length < TAXONOMY_COLUMN_COUNT &&
        Array.from({ length: TAXONOMY_COLUMN_COUNT - row.length }).map((_, index) => (
          <View key={`empty-${index}`} style={styles.taxonomyOptionPlaceholder} />
        ))}
    </View>
  );

  if (picker.multiSelect) {
    return (
      <MultiSelectModal
        picker={picker}
        setPicker={setPicker}
        setForm={setForm}
        form={form}
      />
    );
  }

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
            {/* Chrome superior (handle + header) medido para reservar espacio real al buscador */}
            <View onLayout={handleTopChromeLayout}>
            {/* Handle bar — área ampliada para arrastrar hacia abajo y cerrar */}
            <View
              style={{ paddingVertical: 10, width: '100%', alignItems: 'center' }}
              {...handleBarPan.panHandlers}
            >
              <View style={styles.handleBar} />
            </View>

            {/* Header — deslizar hacia abajo cierra sin bloquear botones */}
            <View style={styles.headerContainer} {...headerSwipePan.panHandlers}>
              <View style={styles.headerTitleGroup}>
                <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
                  {showAddNew ? 'Agregar nuevo' : `${picker.displayName || picker.field}`}
                </Text>
                {!showAddNew && showAddNewButton && (
                  <TouchableOpacity
                    onPress={() => setShowAddNew(true)}
                    style={styles.headerIconButton}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={addNewButtonLabel}
                  >
                    <MaterialIcons
                      name="add-circle-outline"
                      size={iconSizes.addNewIcon + 6}
                      color={colors.primary.green}
                    />
                  </TouchableOpacity>
                )}
              </View>
              <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
                <MaterialIcons name="close" size={iconSizes.closeIcon} color={colors.text.white} />
              </TouchableOpacity>
            </View>
            </View>

            <View style={[styles.contentWrapper, showAddNew && { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
              {showAddNew ? (
                isCreating ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={colors.primary.green} />
                    <Text style={styles.loadingText}>Guardando...</Text>
                  </View>
                ) : (
                  <AddNewItemModal
                    fieldName={picker.field || ''}
                    onAdd={handleAddNew}
                    onCancel={() => setShowAddNew(false)}
                  />
                )
              ) : (
                isTaxonomyField ? (
                  <SectionList
                    sections={taxonomyGridSections}
                    keyExtractor={(row, index) => `${row.map(option => String(option.value)).join('-')}-${index}`}
                    renderItem={renderTaxonomyRow}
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
                    style={styles.optionsList}
                    contentContainerStyle={styles.optionsListContent}
                    scrollEnabled={shouldScrollOptions}
                    showsVerticalScrollIndicator={shouldScrollOptions}
                    keyboardShouldPersistTaps="handled"
                    stickySectionHeadersEnabled={false}
                    initialNumToRender={Math.ceil(MAX_VISIBLE_OPTIONS / TAXONOMY_COLUMN_COUNT)}
                    maxToRenderPerBatch={Math.ceil(MAX_VISIBLE_OPTIONS / TAXONOMY_COLUMN_COUNT) + 3}
                    windowSize={5}
                    removeClippedSubviews={Platform.OS === 'android'}
                  />
                ) : useTwoColumnOptions ? (
                  <FlatList
                    data={filteredOptions}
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
                    style={styles.optionsList}
                    contentContainerStyle={styles.optionsListContent}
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

            {!showAddNew && !picker.hideSearch && (
              <View
                style={[styles.bottomControls, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
                onLayout={handleBottomChromeLayout}
              >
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
                  />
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
