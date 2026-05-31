import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { globalTextStyles, spacing, colors, borderRadius, shadows } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

interface AddNewItemModalProps {
  fieldName: string;
  onAdd: (value: string) => void;
  onCancel: () => void;
}

export default function AddNewItemModal({ fieldName, onAdd, onCancel }: AddNewItemModalProps) {
  const [newItemValue, setNewItemValue] = useState('');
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
          backgroundColor: '#F3F4F6',
          borderRadius: borderRadius.md,
          paddingHorizontal: spacing.md,
          marginBottom: spacing.lg,
          borderWidth: 1,
          borderColor: '#E5E7EB',
        }}
      >
        <BottomSheetTextInput
          placeholder={`Escribir ${fieldName}...`}
          placeholderTextColor={colors.text.medium}
          value={newItemValue}
          onChangeText={setNewItemValue}
          style={{
            flex: 1,
            paddingVertical: isTablet ? spacing.md : spacing.md,
            fontSize: isTablet ? 18 : 16,
            color: colors.text.dark,
            fontWeight: '500',
          }}
          autoFocus
        />
      </View>

      <View style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginHorizontal: spacing.xs,
        gap: spacing.md,
        paddingBottom: spacing.lg,
      }}>
        {/* Botón Cancelar */}
        <TouchableOpacity
          onPress={onCancel}
          style={{
            flex: 1,
            paddingVertical: isTablet ? spacing.md : 12,
            paddingHorizontal: spacing.md,
            backgroundColor: '#FEE2E2',
            borderRadius: borderRadius.md,
            alignItems: 'center',
            borderColor: '#FCA5A5',
            borderWidth: 1,
          }}
          activeOpacity={0.7}
        >
          <Text style={{
            fontSize: isTablet ? 18 : 14,
            fontWeight: '700',
            color: '#DC2626',
          }}>
            CANCELAR
          </Text>
        </TouchableOpacity>

        {/* Botón Agregar */}
        <TouchableOpacity
          onPress={handleAdd}
          disabled={!newItemValue.trim()}
          style={{
            flex: 1,
            paddingVertical: isTablet ? spacing.md : 12,
            paddingHorizontal: spacing.md,
            backgroundColor: newItemValue.trim() ? colors.primary.dark : '#F3F4F6',
            borderRadius: borderRadius.md,
            alignItems: 'center',
            opacity: newItemValue.trim() ? 1 : 0.6,
            ...shadows.sm,
          }}
          activeOpacity={0.7}
        >
          <Text
            style={{
              fontSize: isTablet ? 18 : 14,
              fontWeight: '800',
              color: newItemValue.trim() ? colors.primary.green : colors.text.medium,
            }}
          >
            AGREGAR
          </Text>
        </TouchableOpacity>
      </View>
    </>
  );
}
