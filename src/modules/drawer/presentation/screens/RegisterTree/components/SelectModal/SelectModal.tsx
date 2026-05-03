import React, { useMemo, useState } from 'react';
import { Keyboard, Modal, ScrollView, TouchableOpacity, View, Text, TextInput, ActivityIndicator } from 'react-native';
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

  // Si hay texto en el buscador y existe allOptions, usar allOptions para buscar globalmente
  const filteredOptions = useMemo(() => {
    const baseOptions = query && picker.allOptions ? picker.allOptions : picker.options;
    if (!baseOptions || !Array.isArray(baseOptions)) return [];

    return baseOptions
      .filter(
        (option) =>
          option &&
          typeof option === 'object' &&
          option.label &&
          option.value !== undefined &&
          option.label.trim() !== ''
      )
      .filter((option) =>
        option.label.toLowerCase().includes(query.toLowerCase())
      );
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

        // Estado según rol: admin crea 'verificado', investigador crea 'pendiente'
        const estadoValidacion: 'pendiente' | 'verificado' = picker.isAdminField ? 'verificado' : 'pendiente';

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
            await insertLocalFamily(value, estadoValidacion).catch(() => {});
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
                if (fam) insertLocalSpecie(value, fam.id, estadoValidacion).catch(() => {});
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
                if (sp) insertLocalCommonName(value, sp.id, estadoValidacion).catch(() => {});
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
                    <ScrollView
                      style={styles.optionsList}
                      showsVerticalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      contentContainerStyle={{ paddingBottom: spacing.md }}
                    >
                      <View style={isTwoColumnField ? styles.twoColumnOptionsContainer : undefined}>
                        {filteredOptions.map((option, index) => {
                          const isAddNew = option.value === '__ADD_NEW__';

                          if (hasAddNewOption && isAddNew) {
                            return null;
                          }

                          const uniqueKey = `${option.label}-${option.value}-${index}`;

                          const isPending = option.estadoValidacion === 'pendiente';

                          return (
                            <TouchableOpacity
                              key={uniqueKey}
                              onPress={() => handleSelect(option)}
                              style={[
                                styles.optionItem,
                                isTwoColumnField && styles.twoColumnOptionItem,
                                !isTwoColumnField && index !== filteredOptions.length - 1 && styles.optionItemBorder,
                              ]}
                              activeOpacity={0.7}
                            >
                              <Text style={[styles.optionText]}>
                                {option.label}
                              </Text>
                              {isPending && (
                                <View style={{
                                  backgroundColor: 'rgba(230, 126, 0, 0.18)',
                                  borderRadius: 4,
                                  borderWidth: 1,
                                  borderColor: 'rgba(230, 126, 0, 0.55)',
                                  paddingHorizontal: 5,
                                  paddingVertical: 1,
                                  marginTop: 2,
                                  alignSelf: 'flex-start',
                                }}>
                                  <Text style={{ fontSize: 10, color: '#e67e00', fontWeight: '600' }}>
                                    pendiente
                                  </Text>
                                </View>
                              )}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </ScrollView>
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
