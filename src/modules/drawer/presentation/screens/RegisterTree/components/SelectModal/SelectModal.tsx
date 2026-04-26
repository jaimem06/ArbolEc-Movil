import React, { useMemo, useState, memo, useCallback } from 'react';
import { Keyboard, Modal, FlatList, TouchableOpacity, View, Text, TextInput, ActivityIndicator } from 'react-native';
import { showAlert } from '@components/Alerts';
import { globalComponentStyles, globalTextStyles, colors, spacing } from '@styles/theme';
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

// Componente de item memoizado para evitar re-renders masivos
const OptionItem = memo(({ option, onPress, style, textStyle }: any) => (
  <TouchableOpacity
    onPress={() => onPress(option)}
    style={style}
    activeOpacity={0.7}
  >
    <Text style={textStyle}>{option.label}</Text>
  </TouchableOpacity>
));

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
  const { isTablet } = useScreenDimensions();
  const styles = createSelectModalStyles(isTablet);
  const iconSizes = getIconSizes(isTablet);

  const setField = useNestedSetter(setForm);
  const [query, setQuery] = useState('');
  const [showAddNew, setShowAddNew] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  // Verificar si hay opción de agregar nuevo en las opciones
  const hasAddNewOption = useMemo(() => {
    return picker.options?.some(opt => opt.value === '__ADD_NEW__');
  }, [picker.options]);

  // OPTIMIZACIÓN: Filtrado en un solo paso
  const filteredOptions = useMemo(() => {
    const baseOptions = query && picker.allOptions ? picker.allOptions : picker.options;
    if (!baseOptions || !Array.isArray(baseOptions)) return [];

    const lowerQuery = query.toLowerCase().trim();
    if (!lowerQuery) {
        return baseOptions.filter(o => o?.label && o.value !== '__ADD_NEW__');
    }
    
    return baseOptions.filter(option => {
      return (
        option?.label && 
        option.value !== '__ADD_NEW__' && 
        option.label.toLowerCase().includes(lowerQuery)
      );
    });
  }, [picker.options, picker.allOptions, query]);

  const isTwoColumnField = useMemo(() => {
    return ['familia', 'especie', 'nombreComun', 'sitio'].includes(picker.field || '');
  }, [picker.field]);

  const handleSelect = (option: { label: string; value: any }) => {
    if (!picker.field) return;

    if (option.value === '__ADD_NEW__') {
      setShowAddNew(true);
      return;
    }

    // Modo single-select
    setField(picker.field, option.label);

    // Si la selección viene del buscador global (allOptions) y hay funciones de lookup, actualizar dependientes
    if (picker.field === 'familia') {
      setField('familiaId', option.value);
      // Al seleccionar familia desde el buscador, limpiar especie y nombre común
      setField('especie', '');
      setField('especieId', undefined);
      setField('nombreComun', '');
      setField('nombreComunId', undefined);
    } else if (picker.field === 'especie' && lookupFamilyBySpecie) {
      setField('especieId', option.value);
      // Buscar y setear familia
      const fam = lookupFamilyBySpecie(option.value);
      if (fam) {
        setField('familia', fam.name);
        setField('familiaId', fam.id);
      }
      // Limpiar nombre común
      setField('nombreComun', '');
      setField('nombreComunId', undefined);
    } else if (picker.field === 'nombreComun' && lookupSpecieByCommonName && lookupFamilyBySpecie) {
      setField('nombreComunId', option.value);
      // Buscar y setear especie y familia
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
          setField('sitio', option.label); // Guarda el nombre para el backend
          setField('sitioLabel', option.label); // Guarda el nombre para mostrar si se requiere
          break;
        default:
          setField(picker.field, option.value);
          break;
      }
    }

    handleClose();
  };

  const renderItem = useCallback(({ item, index }: any) => {
    return (
      <OptionItem
        option={item}
        onPress={handleSelect}
        style={[
          styles.optionItem,
          isTwoColumnField && styles.twoColumnOptionItem,
          !isTwoColumnField && index !== filteredOptions.length - 1 && styles.optionItemBorder,
        ]}
        textStyle={styles.optionText}
      />
    );
  }, [isTwoColumnField, handleSelect, filteredOptions.length, styles]);

  const keyExtractor = useCallback((item: any, index: number) => 
    `${item.value}-${index}`, []);

  const handleAddNew = async (value: string) => {
    if (!picker.field) return;

    // Si permite agregar sin validar admin (allowAddNew) o es admin (isAdminField)
    if (picker.allowAddNew || picker.isAdminField) {
      setIsCreating(true);
      try {
        const token = await StorageService.getToken();
        if (!token) {
          showAlert({ title: 'Error', message: 'No se encontró el token de autenticación', variant: 'error' });
          setIsCreating(false);
          return;
        }

        let result;
        switch (picker.field) {
          // Campos de admin (familia, especie, nombre común)
          case 'familia':
            setField('familia', value);
            setField('familiaId', undefined); // Set to undefined so submitFullRegistration can handle it
            // Limpiar campos dependientes
            if (picker.relatedFields) {
              picker.relatedFields.forEach((field: string) => {
                setField(field, '');
                if (field === 'especie') setField('especieId', undefined);
                if (field === 'nombreComun') setField('nombreComunId', undefined);
              });
            }
            // Persist to local catalog so it appears in offline dropdowns next time
            await insertLocalFamily(value).catch(() => {});
            break;

          case 'especie':
            // Note: parentId may be undefined if family is new - that's OK,
            // submitFullRegistration will create the family first
            setField('especie', value);
            setField('especieId', undefined); // Set to undefined so submitFullRegistration can handle it
            // Limpiar campos dependientes
            if (picker.relatedFields) {
              picker.relatedFields.forEach((field: string) => {
                setField(field, '');
                if (field === 'nombreComun') setField('nombreComunId', undefined);
              });
            }
            // Persist to local catalog — look up family by name to get local FK
            if (form?.familia) {
              getLocalFamilies().then(families => {
                const fam = families.find(f => f.name.trim().toLowerCase() === String(form.familia).trim().toLowerCase());
                if (fam) insertLocalSpecie(value, fam.id).catch(() => {});
              }).catch(() => {});
            }
            break;

          case 'nombreComun':
            setField('nombreComun', value);
            setField('nombreComunId', undefined);
            // Persist to local catalog — look up species by scientific name to get local FK
            if (form?.especie) {
              getLocalSpecies().then(species => {
                const sp = species.find(s => s.scientificName.trim().toLowerCase() === String(form.especie).trim().toLowerCase());
                if (sp) insertLocalCommonName(value, sp.id).catch(() => {});
              }).catch(() => {});
            }
            break;

          // Campos para todos los usuarios (parroquia, sitio, sección)
          case 'parroquia':
            setField('parroquia', value);
            setField('parroquiaId', undefined); // Set to undefined so submitFullRegistration can handle it
            // Limpiar campos dependientes
            if (picker.relatedFields) {
              picker.relatedFields.forEach((field: string) => {
                setField(field, '');
              });
            }
            break;

          case 'sitio': {
            // Intentar registrar en el servidor para obtener el ID inmediatamente
            // Si falla (offline), el sitio se creará durante la sincronización del árbol
            try {
              const selectedTenantId = await StorageService.getSelectedTenantId();
              const siteResult = await createSite(
                value,
                'GPS',
                'S1',
                token,
                selectedTenantId ?? undefined,
              );
              if (siteResult.success && siteResult.id) {
                setField('sitioId', siteResult.id);
              } else {
                setField('sitioId', undefined);
              }
            } catch {
              setField('sitioId', undefined);
            }
            setField('sitio', value);
            setField('sitioLabel', value);
            // Persistir localmente para que aparezca en el dropdown offline
            insertLocalSite(value).catch(() => {});
            break;
          }

          case 'seccion':
            // Para sección, solo se guarda localmente ya que es un campo de texto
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

    // Comportamiento normal (no admin y no allowAddNew)
    setField(picker.field, value);

    if (picker.field === 'nombreComun') {
      setField('nombreComunId', undefined);
    }

    handleClose();
  };

  const handleClose = () => {
    Keyboard.dismiss();
    setPicker({ open: false });
    setQuery('');
    setShowAddNew(false);
  };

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
                ? `Agregar nuevo`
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
              isCreating ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color={colors.primary.green} />
                  <Text style={[globalTextStyles.bodyMedium, styles.loadingText]}>
                    Guardando...
                  </Text>
                </View>
              ) : (
                <AddNewItemModal
                  fieldName={picker.field || ''}
                  onAdd={handleAddNew}
                  onCancel={() => {
                    setShowAddNew(false);
                  }}
                />
              )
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

                {/* Add new button */}
                {hasAddNewOption && (
                  <TouchableOpacity
                    onPress={() => setShowAddNew(true)}
                    style={styles.addNewButton}
                    activeOpacity={0.7}
                  >
                    <MaterialIcons
                      name="add"
                      size={iconSizes.addNewIcon}
                      color={colors.primary.green}
                      style={styles.addNewIconContainer}
                    />
                    <Text style={[styles.addNewText]}>
                      AGREGAR NUEVA OPCIÓN
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Lista y Opciones */}
                {filteredOptions.filter(option =>
                  !hasAddNewOption || option.value !== '__ADD_NEW__'
                ).length === 0 ? (
                  <View style={styles.emptyContainer}>
                    <Text style={[styles.emptyText]}>
                      No hay opciones disponibles
                    </Text>
                  </View>
                ) : (
                  <>
                    <FlatList
                      data={filteredOptions}
                      renderItem={renderItem}
                      keyExtractor={keyExtractor}
                      style={styles.optionsList}
                      showsVerticalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      initialNumToRender={15}
                      maxToRenderPerBatch={10}
                      windowSize={5}
                      removeClippedSubviews={true}
                      contentContainerStyle={{ paddingBottom: spacing.md }}
                      numColumns={isTwoColumnField ? 2 : 1}
                      key={isTwoColumnField ? 'two-column' : 'one-column'} // Forzar recreación si cambia el layout
                    />
                  </>
                )}
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}
