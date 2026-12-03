import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, globalComponentStyles } from '@styles/theme';
import { useShallow } from 'zustand/react/shallow';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { useCollabStore } from '../../../../../../store/slices/collabSlice';
import { getOwnedRoles } from '@modules/collab/collabUtils';

interface FooterActionsProps {
  step: number;
  totalSteps: number;
  onPrevious: () => void;
  onNext: () => void;
  onSaveDraft: () => void;
  onSubmit: () => void;
  disabled?: boolean;
  // false en edición de árbol respaldado por servidor: no aplica "Guardar borrador"
  // (se edita el remoto y se confirma con "Registrar").
  allowSaveDraft?: boolean;
}

export default function FooterActions({
  step,
  totalSteps,
  onPrevious,
  onNext,
  onSaveDraft,
  onSubmit,
  disabled = false,
  allowSaveDraft = true,
}: FooterActionsProps) {
  const isLastStep = step >= totalSteps - 1;
  const { isTablet } = useScreenDimensions();
  const insets = useSafeAreaInsets();
  const { sessionActive, networkRole, pipelineMode, specializedRole, activeQueueId, ownsGeo } = useCollabStore(useShallow((s) => ({
    sessionActive: s.sessionActive,
    networkRole: s.networkRole,
    pipelineMode: s.pipelineMode,
    specializedRole: s.specializedRole,
    activeQueueId: s.activeQueueId,
    ownsGeo: getOwnedRoles(s.roleLocks, s.myName).includes('georreferencial') || s.specializedRole === 'georreferencial',
  })));
  const isWorker = sessionActive && networkRole === 'worker';
  const saveDisabled = disabled || isWorker;

  const buttonStyleOverride = isTablet ? {
    paddingVertical: 12,
    paddingHorizontal: 20,
    minWidth: 120, // slightly wider
  } : {};

  const buttonTextSize = isTablet ? 16 : 13;

  let submitText = isWorker ? 'Solo el líder registra' : 'Registrar';
  // Colaborador en cola sin árbol abierto: no hay nada que completar.
  let pipelineIdle = false;
  if (pipelineMode && specializedRole) {
    if (activeQueueId) {
      submitText = ownsGeo && specializedRole === 'georreferencial' && !isWorker ? 'Listo, volver' : 'Completar mi sección';
    } else if (ownsGeo) {
      submitText = 'Enviar a la cola';
    } else {
      submitText = 'Sin árbol abierto';
      pipelineIdle = true;
    }
  }

  // Oculto en modo pipeline (guardado en lote colaborativo) o en edición server-backed (se confirma
  // con "Registrar", no hay borrador local del remoto).
  const showSaveDraft = !pipelineMode && allowSaveDraft;
  // En modo pipeline, todos pueden "enviar" su sección (incluso workers)
  const isSubmitDisabled = pipelineMode ? disabled || pipelineIdle : saveDisabled;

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
        {showSaveDraft && (
          <TouchableOpacity
            onPress={onSaveDraft}
            disabled={saveDisabled}
            style={[
              globalComponentStyles.primaryButton,
              {
                flex: step > 0 ? 0 : 1,
                minWidth: step > 0 ? 100 : undefined,
                backgroundColor: colors.primary.light,
                opacity: saveDisabled ? 0.6 : 1,
              },
              buttonStyleOverride
            ]}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { fontSize: buttonTextSize }]}>
              {isWorker ? 'Bloqueado' : (step > 0 ? 'Guardar' : 'Guardar Borrador')}
            </Text>
          </TouchableOpacity>
        )}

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
            disabled={isSubmitDisabled}
            style={[
              globalComponentStyles.primaryButton,
              { flex: 1, minWidth: 100, backgroundColor: colors.primary.green, opacity: isSubmitDisabled ? 0.6 : 1 },
              buttonStyleOverride
            ]}
          >
            <Text style={[globalComponentStyles.primaryButtonText, { color: colors.primary.dark, fontSize: buttonTextSize }]}>
              {submitText}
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
