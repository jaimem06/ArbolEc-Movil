import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { colors, spacing, globalComponentStyles } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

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
  const { isTablet } = useScreenDimensions();

  // On tablet, scale() makes spacing.md and spacing.lg HUGE. 
  // We override padding to be more reasonable.
  const buttonStyleOverride = isTablet ? {
    paddingVertical: 12,
    paddingHorizontal: 20,
    minWidth: 120, // slightly wider
  } : {};

  const buttonTextSize = isTablet ? 16 : 13;

  return (
    <View style={{
      width: '100%',
      // position: 'absolute', // Removed to prevent floating issues
      // left: 0,
      // right: 0,
      // bottom: 0,
      backgroundColor: colors.primary.white + 'CC',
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
            },
            buttonStyleOverride
          ]}
        >
          <Text style={[globalComponentStyles.primaryButtonText, { fontSize: buttonTextSize }]}>
            {step > 0 ? 'Guardar' : 'Guardar borrador'}
          </Text>
        </TouchableOpacity>

        {step > 0 && (
          <TouchableOpacity
            onPress={onPrevious}
            style={[
              globalComponentStyles.primaryButton,
              { flex: 1, minWidth: 100 },
              buttonStyleOverride
            ]}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { fontSize: buttonTextSize }]}>
              Anterior
            </Text>
          </TouchableOpacity>
        )}

        {isLastStep ? (
          <TouchableOpacity
            onPress={onSubmit}
            style={[
              globalComponentStyles.primaryButton,
              { flex: 1, minWidth: 100, backgroundColor: colors.primary.green },
              buttonStyleOverride
            ]}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark, fontSize: buttonTextSize }]}>
              Registrar
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={onNext}
            style={[
              globalComponentStyles.primaryButton,
              { flex: 1, minWidth: 100, backgroundColor: colors.primary.green },
              buttonStyleOverride
            ]}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark, fontSize: buttonTextSize }]}>
              Siguiente
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
