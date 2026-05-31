import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, globalComponentStyles } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

interface FooterActionsProps {
  step: number;
  totalSteps: number;
  onPrevious: () => void;
  onNext: () => void;
  onSaveDraft: () => void;
  onSubmit: () => void;
  disabled?: boolean;
}

export default function FooterActions({
  step,
  totalSteps,
  onPrevious,
  onNext,
  onSaveDraft,
  onSubmit,
  disabled = false,
}: FooterActionsProps) {
  const isLastStep = step >= totalSteps - 1;
  const { isTablet } = useScreenDimensions();
  const insets = useSafeAreaInsets();

  const buttonStyleOverride = isTablet ? {
    paddingVertical: 12,
    paddingHorizontal: 20,
    minWidth: 120, // slightly wider
  } : {};

  const buttonTextSize = isTablet ? 16 : 13;

  return (
    <View style={{
      width: '100%',
      backgroundColor: colors.primary.dark, // Solid for better outdoor visibility
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: Math.max(spacing.lg, insets.bottom),
      borderTopWidth: 1,
      borderTopColor: 'rgba(0,0,0,0.05)',
      shadowColor: colors.primary.dark,
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      elevation: 8,
    }}>
      <View style={{
        flexDirection: 'row',
        gap: spacing.sm,
        flexWrap: 'wrap',
        justifyContent: 'space-between'
      }}>
        <TouchableOpacity
          onPress={onSaveDraft}
          disabled={disabled}
          style={[
            globalComponentStyles.primaryButton,
            {
              flex: step > 0 ? 0 : 1,
              minWidth: step > 0 ? 100 : undefined,
              backgroundColor: colors.primary.light,
              opacity: disabled ? 0.6 : 1,
            },
            buttonStyleOverride
          ]}
        >
          <Text style={[globalComponentStyles.primaryButtonText, { fontSize: buttonTextSize }]}>
            {step > 0 ? 'Guardar' : 'Guardar Borrador'}
          </Text>
        </TouchableOpacity>

        {step > 0 && (
          <TouchableOpacity
            onPress={onPrevious}
            disabled={disabled}
            style={[
              globalComponentStyles.primaryButton,
              { flex: 1, minWidth: 100, backgroundColor: colors.primary.green, opacity: disabled ? 0.6 : 1 },
              buttonStyleOverride
            ]}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark, fontSize: buttonTextSize }]}>
              Anterior
            </Text>
          </TouchableOpacity>
        )}

        {isLastStep ? (
          <TouchableOpacity
            onPress={onSubmit}
            disabled={disabled}
            style={[
              globalComponentStyles.primaryButton,
              { flex: 1, minWidth: 100, backgroundColor: colors.primary.green, opacity: disabled ? 0.6 : 1 },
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
            disabled={disabled}
            style={[
              globalComponentStyles.primaryButton,
              { flex: 1, minWidth: 100, backgroundColor: colors.primary.green, opacity: disabled ? 0.6 : 1 },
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
