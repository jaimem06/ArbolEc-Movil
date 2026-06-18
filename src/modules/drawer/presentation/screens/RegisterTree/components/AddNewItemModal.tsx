import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { spacing, colors, borderRadius, shadows } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

interface AddNewItemModalProps {
  fieldName: string;
  onAdd: (value: string) => void;
  onCancel: () => void;
  /** Valor inicial (modo editar/renombrar). Default vacío (modo crear). */
  initialValue?: string;
  /** Texto del botón de confirmación. Default 'AGREGAR'. */
  confirmLabel?: string;
}

export default function AddNewItemModal({ fieldName, onAdd, onCancel, initialValue = '', confirmLabel = 'AGREGAR' }: AddNewItemModalProps) {
  const [newItemValue, setNewItemValue] = useState(initialValue);
  const { isTablet } = useScreenDimensions();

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
          backgroundColor: 'rgba(255, 255, 255, 0.08)',
          borderRadius: borderRadius.full,
          paddingHorizontal: spacing.md,
          marginBottom: spacing.lg,
          borderWidth: 1,
          borderColor: 'rgba(255, 255, 255, 0.1)',
        }}
      >
        <TextInput
          placeholder={`Escribir ${fieldName}...`}
          placeholderTextColor="rgba(255, 255, 255, 0.4)"
          value={newItemValue}
          onChangeText={setNewItemValue}
          style={{
            flex: 1,
            paddingVertical: isTablet ? spacing.md : spacing.sm,
            fontSize: isTablet ? 18 : 16,
            color: colors.text.white,
          }}
          autoFocus
        />
      </View>

      <View style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginHorizontal: spacing.xs,
        gap: spacing.md,
      }}>
        <TouchableOpacity
          onPress={onCancel}
          style={{
            flex: 1,
            paddingVertical: isTablet ? spacing.sm : 6,
            paddingHorizontal: spacing.md,
            backgroundColor: 'rgba(255, 87, 87, 0.15)',
            borderRadius: borderRadius.base,
            alignItems: 'center',
            borderColor: 'rgba(255, 87, 87, 0.5)',
            borderWidth: 1,
          }}
          activeOpacity={0.7}
        >
          <Text style={{
            fontSize: isTablet ? 20 : 14,
            fontWeight: '600',
            color: '#FF6B6B',
          }}>
            CANCELAR
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleAdd}
          disabled={!newItemValue.trim()}
          style={{
            flex: 1,
            paddingVertical: isTablet ? spacing.sm : 6,
            paddingHorizontal: spacing.md,
            backgroundColor: newItemValue.trim() ? colors.primary.green : 'rgba(160, 230, 126, 0.1)',
            borderRadius: borderRadius.base,
            alignItems: 'center',
            opacity: newItemValue.trim() ? 1 : 0.6,
            ...shadows.sm,
          }}
          activeOpacity={0.7}
        >
          <Text
            style={{
              fontSize: isTablet ? 20 : 14,
              fontWeight: 'bold',
              color: newItemValue.trim() ? colors.primary.dark : colors.primary.green,
            }}
          >
            {confirmLabel}
          </Text>
        </TouchableOpacity>
      </View>
    </>
  );
}
