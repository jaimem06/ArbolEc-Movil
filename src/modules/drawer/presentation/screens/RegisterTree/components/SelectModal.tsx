import React, { useMemo, useState, useEffect } from 'react';
import { Modal, ScrollView, TouchableOpacity, View, Text, TextInput, ActivityIndicator } from 'react-native';
import { showAlert } from '@components/Alerts';
import { globalComponentStyles, globalTextStyles, spacing, colors, borderRadius, shadows } from '@styles/theme';
import { PickerState } from '../types';
import { useNestedSetter } from '../useNestedSetter';
import { MaterialIcons } from '@expo/vector-icons';
import AddNewItemModal from './AddNewItemModal';
import { createFamily, createSpecie, createCommonName, createParish, createSite } from '../data/selectService';
import { StorageService } from '@utils/storage';

/**
 * Patrones de opciones que permiten agregar un valor personalizado.
 * Cuando el usuario selecciona una opción que coincide con estos patrones,
 * se muestra el modal para ingresar un valor personalizado.
 */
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

/**
 * Verifica si una opción debe activar el input personalizado
 */
const isCustomInputOption = (label: string): boolean => {
  const normalizedLabel = label.toLowerCase().trim();
  return CUSTOM_INPUT_PATTERNS.some(pattern => 
    normalizedLabel.includes(pattern) || normalizedLabel.startsWith(pattern)
  );
};

export default function SelectModal({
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
  const setField = useNestedSetter(setForm);
  const [query, setQuery] = useState('');
  const [showAddNew, setShowAddNew] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  
  // Para multi-select: mantiene las selecciones actuales
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  
  // Para opciones "Otros/Otras": guardar la opción base seleccionada
  const [customInputBaseOption, setCustomInputBaseOption] = useState<string | null>(null);
  
  // Inicializar selectedItems cuando se abre el modal en modo multiSelect
  useEffect(() => {
    if (picker.open && picker.multiSelect && picker.field && form) {
      // Obtener el valor actual del campo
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
  }, [picker.open, picker.multiSelect, picker.field, form]);

  // Verificar si hay opción de agregar nuevo en las opciones
  const hasAddNewOption = useMemo(() => {
    return picker.options?.some(opt => opt.value === '__ADD_NEW__');
  }, [picker.options]);

  const filteredOptions = useMemo(() => {
    if (!picker.options || !Array.isArray(picker.options)) return [];

    return picker.options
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
  }, [picker.options, query]);

  const handleSelect = (option: { label: string; value: any }) => {
    if (!picker.field) return;

    if (option.value === '__ADD_NEW__') {
      setShowAddNew(true);
      return;
    }

    // Detectar opciones tipo "Otros/Otras" que requieren input personalizado
    if (isCustomInputOption(option.label)) {
      setCustomInputBaseOption(option.label);
      setShowAddNew(true);
      return;
    }

    // Modo multi-select: toggle selección
    if (picker.multiSelect) {
      setSelectedItems(prev => {
        const isSelected = prev.includes(option.label);
        if (isSelected) {
          return prev.filter(item => item !== option.label);
        } else {
          return [...prev, option.label];
        }
      });
      return; // No cerrar el modal en multi-select
    }

    // Modo single-select (comportamiento original)
    setField(picker.field, option.label);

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
      default:
        setField(picker.field, option.value);
        break;
    }

    handleClose();
  };

  const handleAddNew = async (value: string) => {
    if (!picker.field) return;

    // Si viene de una opción "Otros/Otras", formatear el valor con el prefijo
    const finalValue = customInputBaseOption 
      ? `${customInputBaseOption}: ${value}` 
      : value;

    // En modo multi-select, agregar a la lista
    if (picker.multiSelect) {
      setSelectedItems(prev => [...prev, finalValue]);
      setShowAddNew(false);
      setCustomInputBaseOption(null);
      return;
    }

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
            result = await createFamily(value, token);
            if (result.success && result.id) {
              setField('familia', value);
              setField('familiaId', result.id);
              // Limpiar campos dependientes
              if (picker.relatedFields) {
                picker.relatedFields.forEach((field: string) => {
                  setField(field, '');
                  if (field === 'especie') setField('especieId', undefined);
                  if (field === 'nombreComun') setField('nombreComunId', undefined);
                });
              }
              showAlert({ title: 'Éxito', message: 'Familia creada correctamente', variant: 'success' });
            } else {
              showAlert({ title: 'Error', message: result.message || 'No se pudo crear la familia', variant: 'error' });
              setIsCreating(false);
              return;
            }
            break;

          case 'especie':
            if (!picker.parentId) {
              showAlert({ title: 'Error', message: 'Debe seleccionar una familia primero', variant: 'error' });
              setIsCreating(false);
              return;
            }
            result = await createSpecie(value, picker.parentId, token);
            if (result.success && result.id) {
              setField('especie', value);
              setField('especieId', result.id);
              // Limpiar campos dependientes
              if (picker.relatedFields) {
                picker.relatedFields.forEach((field: string) => {
                  setField(field, '');
                  if (field === 'nombreComun') setField('nombreComunId', undefined);
                });
              }
              showAlert({ title: 'Éxito', message: 'Especie creada correctamente', variant: 'success' });
            } else {
              showAlert({ title: 'Error', message: result.message || 'No se pudo crear la especie', variant: 'error' });
              setIsCreating(false);
              return;
            }
            break;

          case 'nombreComun':
            if (!picker.parentId) {
              showAlert({ title: 'Error', message: 'Debe seleccionar una especie primero', variant: 'error' });
              setIsCreating(false);
              return;
            }
            result = await createCommonName(value, picker.parentId, token);
            if (result.success && result.id) {
              setField('nombreComun', value);
              setField('nombreComunId', result.id);
              showAlert({ title: 'Éxito', message: 'Nombre común creado correctamente', variant: 'success' });
            } else {
              showAlert({ title: 'Error', message: result.message || 'No se pudo crear el nombre común', variant: 'error' });
              setIsCreating(false);
              return;
            }
            break;

          // Campos para todos los usuarios (parroquia, sitio, sección)
          case 'parroquia':
            result = await createParish(value, token);
            if (result.success && result.id) {
              setField('parroquia', value);
              setField('parroquiaId', result.id);
              // Limpiar campos dependientes
              if (picker.relatedFields) {
                picker.relatedFields.forEach((field: string) => {
                  setField(field, '');
                });
              }
              showAlert({ title: 'Éxito', message: 'Parroquia creada correctamente', variant: 'success' });
            } else {
              showAlert({ title: 'Error', message: result.message || 'No se pudo crear la parroquia', variant: 'error' });
              setIsCreating(false);
              return;
            }
            break;

          case 'sitio':
            if (!picker.parentId) {
              showAlert({ title: 'Error', message: 'Debe seleccionar una parroquia primero', variant: 'error' });
              setIsCreating(false);
              return;
            }
            if (!picker.extraData?.tipoSitio) {
              showAlert({ title: 'Error', message: 'Debe seleccionar un tipo de sitio primero', variant: 'error' });
              setIsCreating(false);
              return;
            }
            result = await createSite(value, picker.extraData.tipoSitio, picker.parentId, '', '', token);
            if (result.success && result.id) {
              setField('sitio', value);
              // Limpiar campos dependientes
              if (picker.relatedFields) {
                picker.relatedFields.forEach((field: string) => {
                  setField(field, '');
                });
              }
              showAlert({ title: 'Éxito', message: 'Sitio creado correctamente', variant: 'success' });
            } else {
              showAlert({ title: 'Error', message: result.message || 'No se pudo crear el sitio', variant: 'error' });
              setIsCreating(false);
              return;
            }
            break;

          case 'seccion':
            // Para sección, solo se guarda localmente ya que es un campo de texto
            setField('seccion', value);
            showAlert({ title: 'Éxito', message: 'Sección agregada correctamente', variant: 'success' });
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

  // Confirmar selección múltiple
  const handleConfirmMultiSelect = () => {
    if (!picker.field) return;
    const value = selectedItems.join(', ');
    setField(picker.field, value);
    handleClose();
  };

  const handleClose = () => {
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
      <View style={globalComponentStyles.overlay}>
        <View
          style={[
            globalComponentStyles.modal,
            {
              width: '90%',
              maxHeight: '80%',
              padding: spacing.lg,
              backgroundColor: colors.primary.light,
              borderColor: colors.primary.green,
              borderWidth: 0.5,
            },
          ]}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: spacing.md,
            }}
          >
            <Text
              style={[
                globalTextStyles.bodyMedium,
                { flex: 1, marginRight: spacing.sm }
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {showAddNew
                ? customInputBaseOption 
                  ? `Especificar: ${customInputBaseOption}`
                  : `Agregar nuevo ${picker.displayName || picker.field}`
                : `Seleccionar ${picker.displayName || picker.field}`}
            </Text>
            <TouchableOpacity
              onPress={handleClose}
              style={{ padding: spacing.xs }}
            >
              <MaterialIcons name="close" size={22} color={colors.text.white} />
            </TouchableOpacity>
          </View>

          {showAddNew ? (
            isCreating ? (
              <View style={{ padding: spacing.xl, alignItems: 'center' }}>
                <ActivityIndicator size="large" color={colors.primary.green} />
                <Text style={[globalTextStyles.bodyMedium, { color: colors.text.white, marginTop: spacing.md }]}>
                  Guardando en el servidor...
                </Text>
              </View>
            ) : (
              <AddNewItemModal
                fieldName={customInputBaseOption || picker.field || ''}
                onAdd={handleAddNew}
                onCancel={() => {
                  setShowAddNew(false);
                  setCustomInputBaseOption(null);
                }}
              />
            )
          ) : (
            <>
              {/* Barra de búsqueda */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: colors.background.input,
                  borderRadius: borderRadius.base,
                  paddingHorizontal: spacing.sm,
                  marginBottom: spacing.md,
                  ...shadows.sm,
                }}
              >
                <MaterialIcons
                  name="search"
                  size={20}
                  color={colors.text.medium}
                  style={{ marginRight: spacing.xs }}
                />
                <TextInput
                  placeholder="Buscar..."
                  placeholderTextColor={colors.text.medium}
                  value={query}
                  onChangeText={setQuery}
                  style={{
                    flex: 1,
                    paddingVertical: spacing.sm,
                    ...globalTextStyles.bodyMedium,
                    color: colors.text.dark,
                  }}
                />
              </View>

              {/* Add new button - mostrar para cualquier campo que tenga __ADD_NEW__ */}
              {hasAddNewOption && (
                <TouchableOpacity
                  onPress={() => setShowAddNew(true)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingVertical: spacing.sm,
                    backgroundColor: colors.primary.green + '30',
                    borderRadius: borderRadius.base,
                    marginBottom: spacing.md,
                    borderWidth: 1,
                    borderColor: colors.primary.green,
                    borderStyle: 'dashed',
                  }}
                  activeOpacity={0.7}
                >
                  <MaterialIcons
                    name="add"
                    size={20}
                    color={colors.primary.green}
                    style={{ marginRight: spacing.xs }}
                  />
                  <Text
                    style={[
                      globalTextStyles.bodyMedium,
                      { color: colors.primary.green, fontWeight: 'bold' }
                    ]}
                  >
                    Agregar Nueva Opción
                  </Text>
                </TouchableOpacity>
              )}

              {/* Lista */}
              {filteredOptions.filter(option =>
                !hasAddNewOption || option.value !== '__ADD_NEW__'
              ).length === 0 ? (
                <View style={{ padding: spacing.lg, alignItems: 'center' }}>
                  <Text
                    style={[
                      globalTextStyles.bodyMedium,
                      { color: colors.text.secondary },
                    ]}
                  >
                    No hay opciones disponibles
                  </Text>
                </View>
              ) : (
                <>
                  {/* Mostrar items seleccionados en multi-select */}
                  {picker.multiSelect && selectedItems.length > 0 && (
                    <View style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      gap: spacing.xs,
                      marginBottom: spacing.md,
                      padding: spacing.sm,
                      backgroundColor: colors.primary.green + '20',
                      borderRadius: borderRadius.base,
                    }}>
                      {selectedItems.map((item, idx) => (
                        <TouchableOpacity
                          key={`selected-${idx}`}
                          onPress={() => setSelectedItems(prev => prev.filter(i => i !== item))}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: colors.primary.green,
                            paddingHorizontal: spacing.sm,
                            paddingVertical: spacing.xs,
                            borderRadius: borderRadius.full,
                          }}
                        >
                          <Text style={[globalTextStyles.bodySmall, { color: colors.text.white, marginRight: spacing.xs }]}>
                            {item}
                          </Text>
                          <MaterialIcons name="close" size={14} color={colors.text.white} />
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  <ScrollView
                    style={{ maxHeight: picker.multiSelect ? 300 : 400 }}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                  >
                    {filteredOptions.map((option, index) => {
                      const uniqueKey = `${option.label}-${option.value}-${index}`;
                      const isAddNew = option.value === '__ADD_NEW__';
                      const isSelected = picker.multiSelect && selectedItems.includes(option.label);

                      // No mostrar la opción __ADD_NEW__ en la lista ya que tenemos el botón arriba
                      if (hasAddNewOption && isAddNew) {
                        return null;
                      }

                      return (
                        <TouchableOpacity
                          key={uniqueKey}
                          onPress={() => handleSelect(option)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingVertical: spacing.md,
                            paddingHorizontal: spacing.sm,
                            borderBottomWidth:
                              index === filteredOptions.length - 1 ? 0 : 0.5,
                            borderBottomColor: colors.primary.green,
                            backgroundColor: isSelected ? colors.primary.green + '30' : 'transparent',
                          }}
                          activeOpacity={0.7}
                        >
                          {picker.multiSelect && (
                            <MaterialIcons
                              name={isSelected ? 'check-box' : 'check-box-outline-blank'}
                              size={22}
                              color={isSelected ? colors.primary.green : colors.text.medium}
                              style={{ marginRight: spacing.sm }}
                            />
                          )}
                          <Text
                            style={[
                              globalTextStyles.bodyLarge,
                              {
                                color: colors.text.white,
                                fontWeight: isSelected ? 'bold' : 'normal',
                                flex: 1,
                              },
                            ]}
                          >
                            {option.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {/* Botón confirmar para multi-select */}
                  {picker.multiSelect && (
                    <TouchableOpacity
                      onPress={handleConfirmMultiSelect}
                      style={{
                        marginTop: spacing.md,
                        paddingVertical: spacing.md,
                        backgroundColor: colors.primary.green,
                        borderRadius: borderRadius.base,
                        alignItems: 'center',
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={[globalTextStyles.bodyMedium, { color: colors.text.white, fontWeight: 'bold' }]}>
                        Confirmar ({selectedItems.length} seleccionados)
                      </Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}