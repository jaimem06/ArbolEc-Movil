import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, TouchableOpacity, View, Text, TextInput } from 'react-native';
import { globalComponentStyles, globalTextStyles, spacing, colors, borderRadius, shadows } from '@styles/theme';
import { PickerState } from '../types';
import { useNestedSetter } from '../useNestedSetter';
import { MaterialIcons } from '@expo/vector-icons';
import AddNewItemModal from './AddNewItemModal';

export default function SelectModal({
  picker,
  setPicker,
  setForm,
}: {
  picker: PickerState;
  setPicker: (p: PickerState) => void;
  setForm: React.Dispatch<any>;
}) {
  const setField = useNestedSetter(setForm);
  const [query, setQuery] = useState('');
  const [showAddNew, setShowAddNew] = useState(false);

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

  const handleAddNew = (value: string) => {
    if (!picker.field) return;

    setField(picker.field, value);

    if (picker.field === 'nombreComun') {
      setField('nombreComunId', undefined);
    }

    handleClose();
  };

  const handleClose = () => {
    setPicker({ open: false });
    setQuery('');
    setShowAddNew(false);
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
            <Text style={globalTextStyles.bodyLarge}>
              {showAddNew ? `Agregar nuevo ${picker.field}` : `Seleccionar ${picker.field}`}
            </Text>
            <TouchableOpacity onPress={handleClose}>
              <MaterialIcons name="close" size={24} color={colors.text.white} />
            </TouchableOpacity>
          </View>

          {showAddNew ? (
            <AddNewItemModal
              fieldName={picker.field || ''}
              onAdd={handleAddNew}
              onCancel={() => setShowAddNew(false)}
            />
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

              {/* Add new button for acronimo and nombreComun */}
              {(picker.field === 'acronimo' || picker.field === 'nombreComun') && (
                <TouchableOpacity
                  onPress={() => setShowAddNew(true)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingVertical: spacing.xs,
                    paddingHorizontal: spacing.xs,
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
                    {picker.field === 'acronimo' 
                      ? 'Agregar nuevo acrónimo' 
                      : 'Agregar nuevo nombre común'}
                  </Text>
                </TouchableOpacity>
              )}

              {/* Lista */}
              {filteredOptions.filter(option => 
                !(picker.field === 'acronimo' || picker.field === 'nombreComun') || 
                option.value !== '__ADD_NEW__'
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
                <ScrollView
                  style={{ maxHeight: 400 }}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {filteredOptions.map((option, index) => {
                    const uniqueKey = `${option.label}-${option.value}-${index}`;
                    const isAddNew = option.value === '__ADD_NEW__';

                    // Para acrónimo y nombreComun, no mostrar la opción __ADD_NEW__ en la lista ya que tenemos el botón arriba
                    if ((picker.field === 'acronimo' || picker.field === 'nombreComun') && isAddNew) {
                      return null;
                    }

                    return (
                      <TouchableOpacity
                        key={uniqueKey}
                        onPress={() => handleSelect(option)}
                        style={{
                          paddingVertical: spacing.md,
                          paddingHorizontal: spacing.sm,
                          borderBottomWidth:
                            index === filteredOptions.length - 1 ? 0 : 0.5,
                          borderBottomColor: colors.primary.green,
                          backgroundColor: isAddNew ? colors.primary.light + '20' : 'transparent',
                        }}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            globalTextStyles.bodyLarge,
                            {
                              color: isAddNew ? colors.primary.light : colors.text.primary,
                              fontWeight: isAddNew ? 'bold' : 'normal'
                            },
                          ]}
                        >
                          {option.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
