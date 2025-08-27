import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { globalTextStyles, spacing, colors, borderRadius, shadows } from '@styles/theme';
import { MaterialIcons } from '@expo/vector-icons';

interface AddNewItemModalProps {
  fieldName: string;
  onAdd: (value: string) => void;
  onCancel: () => void;
}

export default function AddNewItemModal({ fieldName, onAdd, onCancel }: AddNewItemModalProps) {
  const [newItemValue, setNewItemValue] = useState('');

  const handleAdd = () => {
    if (!newItemValue.trim()) return;
    onAdd(newItemValue.trim());
  };

  return (
    <>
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
        <TextInput
          placeholder={`Escribir nuevo ${fieldName}...`}
          placeholderTextColor={colors.text.medium}
          value={newItemValue}
          onChangeText={setNewItemValue}
          style={{
            flex: 1,
            paddingVertical: spacing.sm,
            ...globalTextStyles.bodyMedium,
            color: colors.text.dark,
          }}
          autoFocus
        />
      </View>
      
      <View style={{ 
        flexDirection: 'row', 
        justifyContent: 'space-between', 
        marginHorizontal: -spacing.xs 
      }}>
        <TouchableOpacity
          onPress={onCancel}
          style={{
            flex: 1,
            marginHorizontal: spacing.xs,
            paddingVertical: spacing.sm,
            paddingHorizontal: spacing.md,
            backgroundColor: colors.background.primary,
            borderRadius: borderRadius.base,
            alignItems: 'center',
          }}
        >
          <Text style={[globalTextStyles.bodyMedium, { color: colors.primary.green }]}>
            Cancelar
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          onPress={handleAdd}
          disabled={!newItemValue.trim()}
          style={{
            flex: 1,
            marginHorizontal: spacing.xs,
            paddingVertical: spacing.sm,
            paddingHorizontal: spacing.md,
            backgroundColor: newItemValue.trim() ? colors.primary.light : colors.background.primary,
            borderRadius: borderRadius.base,
            alignItems: 'center',
          }}
        >
          <Text 
            style={[
              globalTextStyles.bodyMedium, 
              { color: newItemValue.trim() ? colors.primary.light : colors.primary.green }
            ]}
          >
            Agregar
          </Text>
        </TouchableOpacity>
      </View>
    </>
  );
}
