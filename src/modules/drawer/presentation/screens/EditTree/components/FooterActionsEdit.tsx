import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { colors, spacing, globalComponentStyles } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

interface FooterActionsEditProps {
  step: number;
  totalSteps: number;
  onPrevious: () => void;
  onNext: () => void;
  onSaveDraft: () => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
}

export default function FooterActionsEdit({
  step,
  totalSteps,
  onPrevious,
  onNext,
  onSaveDraft,
  onSubmit,
  isSubmitting = false,
}: FooterActionsEditProps) {
  const isLastStep = step >= totalSteps - 1;
  const { isTablet } = useScreenDimensions();

  const buttonStyleOverride = isTablet ? {
    paddingVertical: 12,
    paddingHorizontal: 20,
    minWidth: 120,
  } : {};

  const buttonTextSize = isTablet ? 16 : 13;

  return (
    <View style={{
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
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
          disabled={isSubmitting}
          style={[
            globalComponentStyles.primaryButton,
            {
              flex: step > 0 ? 0 : 1,
              minWidth: step > 0 ? 100 : undefined,
              backgroundColor: colors.background.primary,
              opacity: isSubmitting ? 0.6 : 1,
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
            disabled={isSubmitting}
            style={[
              globalComponentStyles.primaryButton,
              { 
                flex: 1, 
                minWidth: 100,
                opacity: isSubmitting ? 0.6 : 1,
              },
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
            disabled={isSubmitting}
            style={[
              globalComponentStyles.primaryButton,
              { 
                flex: 1, 
                minWidth: 100, 
                backgroundColor: colors.primary.green,
                opacity: isSubmitting ? 0.6 : 1,
              },
              buttonStyleOverride
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={colors.primary.dark} />
            ) : (
              <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark, fontSize: buttonTextSize }]}>
                Actualizar
              </Text>
            )}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={onNext}
            disabled={isSubmitting}
            style={[
              globalComponentStyles.primaryButton,
              { 
                flex: 1, 
                minWidth: 100,
                opacity: isSubmitting ? 0.6 : 1,
              },
              buttonStyleOverride
            ]}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { fontSize: buttonTextSize }]}>
              Siguiente
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
