import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { colors, spacing, globalComponentStyles } from '@styles/theme';

interface FooterActionsProps {
  step: number;
  totalSteps: number;
  onPrevious: () => void;
  onNext: () => void;
  onSaveDraft: () => void;
  onSubmit: () => void;
}

export default function FooterActions({
  step,
  totalSteps,
  onPrevious,
  onNext,
  onSaveDraft,
  onSubmit
}: FooterActionsProps) {
  const isLastStep = step >= totalSteps - 1;

  return (
    <View style={{
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.primary.light + 'CC',
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: spacing.lg,
      borderTopWidth: 1,
      borderTopColor: colors.primary.green + '40'
    }}>
      <View style={{
        flexDirection: 'row',
        gap: spacing.sm,
        flexWrap: 'wrap',
        justifyContent: 'space-between'
      }}>
        <TouchableOpacity
          onPress={onSaveDraft}
          style={[
            globalComponentStyles.primaryButton,
            {
              flex: step > 0 ? 0 : 1,
              minWidth: step > 0 ? 100 : undefined,
              backgroundColor: colors.background.primary
            }
          ]}
        >
          <Text style={[globalComponentStyles.primaryButtonText, { fontSize: 13 }]}>
            {step > 0 ? 'Guardar' : 'Guardar borrador'}
          </Text>
        </TouchableOpacity>

        {step > 0 && (
          <TouchableOpacity
            onPress={onPrevious}
            style={[
              globalComponentStyles.primaryButton,
              { flex: 1, minWidth: 100 }
            ]}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { fontSize: 13 }]}>
              Anterior
            </Text>
          </TouchableOpacity>
        )}

        {isLastStep ? (
          <TouchableOpacity
            onPress={onSubmit}
            style={[
              globalComponentStyles.primaryButton,
              { flex: 1, minWidth: 100, backgroundColor: colors.primary.green }
            ]}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark, fontSize: 13 }]}>
              Registrar
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={onNext}
            style={[
              globalComponentStyles.primaryButton,
              { flex: 1, minWidth: 100, backgroundColor: colors.primary.green }
            ]}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark, fontSize: 13 }]}>
              Siguiente
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
