import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { useScreenDimensions } from '../../../../hooks/useScreenDimensions';
import { Label, Input } from '../FormPrimitives';
import { styles } from './RegistrationStatusField.styles';
import {
  REGISTRATION_STATUS,
  REGISTRATION_STATUS_LABELS,
  labelToEnum,
  createObservation,
  type RegistrationStatusValue,
  type RevisionObservation,
} from '../../utils/registrationStatus';

// Color de afordancia por estado (chip seleccionado). Verde = verificado (éxito), naranja =
// en revisión, carmesí = no verificado. Coherente con la semántica de la web.
const STATUS_COLORS: Record<RegistrationStatusValue, string> = {
  [REGISTRATION_STATUS.VERIFICADO]: '#16a34a',
  [REGISTRATION_STATUS.EN_REVISION]: '#f59e0b',
  [REGISTRATION_STATUS.NO_VERIFICADO]: '#DC143C',
};

const STATUS_ORDER: RegistrationStatusValue[] = [
  REGISTRATION_STATUS.NO_VERIFICADO,
  REGISTRATION_STATUS.EN_REVISION,
  REGISTRATION_STATUS.VERIFICADO,
];

interface RegistrationStatusFieldProps {
  /** Label ES del estado actual ('No verificado' | 'En revisión' | 'Verificado'). */
  estadoRegistro: string;
  observaciones: RevisionObservation[];
  /** id del usuario admin para metadata createdBy de nuevas observaciones. */
  userId?: string | null;
  /**
   * Solo lectura (investigador / no-admin): muestra el estado del backend y las correcciones, sin
   * permitir editarlos. Los chips conservan el resaltado del estado actual pero no son interactivos.
   * En este modo los callbacks no se invocan.
   */
  readOnly?: boolean;
  /** Requeridos en modo editable (admin); ignorados en modo solo lectura. */
  onChangeEstado?: (label: string) => void;
  onChangeObservaciones?: (observaciones: RevisionObservation[]) => void;
}

/**
 * Selector de estado de registro (3 estados) + editor de observaciones de revisión, espejo móvil
 * del RegistrationStatusPanel del web. En modo editable (admin) permite los 3 estados: al pasar a
 * 'En revisión' asegura al menos una observación; al pasar a otro estado las limpia. En modo
 * `readOnly` (investigador) se muestra el valor del backend sin controles de edición.
 */
export default function RegistrationStatusField({
  estadoRegistro,
  observaciones,
  userId,
  readOnly = false,
  onChangeEstado,
  onChangeObservaciones,
}: RegistrationStatusFieldProps) {
  const { isTablet } = useScreenDimensions();
  const currentEnum = labelToEnum(estadoRegistro);
  const isEnRevision = currentEnum === REGISTRATION_STATUS.EN_REVISION;
  const list = Array.isArray(observaciones) ? observaciones : [];

  // Contrato fuerte del modo editable: si no es solo lectura, los callbacks son obligatorios.
  if (__DEV__ && !readOnly && (!onChangeEstado || !onChangeObservaciones)) {
    console.error(
      '[RegistrationStatusField] modo editable requiere onChangeEstado y onChangeObservaciones',
    );
  }

  const handleSelectStatus = (nextEnum: RegistrationStatusValue) => {
    if (readOnly || !onChangeEstado || !onChangeObservaciones) return;
    if (nextEnum === currentEnum) return;
    onChangeEstado(REGISTRATION_STATUS_LABELS[nextEnum]);
    if (nextEnum === REGISTRATION_STATUS.EN_REVISION) {
      if (list.length === 0) onChangeObservaciones([createObservation(userId)]);
      return;
    }
    // Verificado / No verificado: se borran las anotaciones.
    onChangeObservaciones([]);
  };

  const handleObservationText = (index: number, texto: string) => {
    if (readOnly || !onChangeObservaciones) return;
    onChangeObservaciones(
      list.map((item, i) => (i === index ? { ...item, texto } : item)),
    );
  };

  const handleAddObservation = () => {
    if (readOnly || !onChangeObservaciones) return;
    onChangeObservaciones([...list, createObservation(userId)]);
  };

  const handleDeleteObservation = (index: number) => {
    if (readOnly || !onChangeObservaciones) return;
    const next = list.filter((_, i) => i !== index);
    // Mantener al menos una en 'En revisión' (igual que el web).
    onChangeObservaciones(next.length ? next : [createObservation(userId)]);
  };

  return (
    <View style={styles.container}>
      <Label text="Estado de registro" />
      <View style={styles.chipsRow}>
        {STATUS_ORDER.map(option => {
          const selected = option === currentEnum;
          const color = STATUS_COLORS[option];
          return (
            <TouchableOpacity
              key={option}
              activeOpacity={readOnly ? 1 : 0.8}
              disabled={readOnly}
              onPress={() => handleSelectStatus(option)}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: readOnly }}
              style={[
                styles.chip,
                {
                  borderColor: color,
                  backgroundColor: selected ? color : 'transparent',
                  opacity: readOnly && !selected ? 0.5 : 1,
                },
              ]}>
              <Text
                style={[
                  styles.chipText,
                  {
                    color: selected ? colors.primary.white : color,
                    fontSize: isTablet ? 16 : 13,
                  },
                ]}>
                {REGISTRATION_STATUS_LABELS[option]}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {isEnRevision && (
        <View style={styles.observationsBox}>
          <Label
            text="Correcciones a realizar"
            help={readOnly ? 'Indicadas por el revisor' : 'Anotaciones de revisión para el árbol'}
          />
          {readOnly ? (
            list.length === 0 ? (
              <Text style={[styles.emptyHint, { fontSize: isTablet ? 15 : 12 }]}>
                No hay correcciones registradas.
              </Text>
            ) : (
              list.map((item, index) => (
                <Text
                  key={item.id || index}
                  style={[styles.readOnlyObservation, { fontSize: isTablet ? 15 : 13 }]}>
                  {index + 1}. {item.texto}
                </Text>
              ))
            )
          ) : (
            <>
              {list.length === 0 ? (
                <Text style={[styles.emptyHint, { fontSize: isTablet ? 15 : 12 }]}>
                  Agrega al menos una corrección.
                </Text>
              ) : (
                list.map((item, index) => (
                  <View key={item.id || index} style={styles.observationRow}>
                    <View style={styles.observationInputWrap}>
                      <Input
                        value={item.texto}
                        onChangeText={(t: string) => handleObservationText(index, t)}
                        placeholder={`Corrección ${index + 1}`}
                        multiline
                      />
                    </View>
                    <TouchableOpacity
                      onPress={() => handleDeleteObservation(index)}
                      style={styles.deleteBtn}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel="Eliminar corrección">
                      <MaterialIcons
                        name="delete-outline"
                        size={isTablet ? 26 : 22}
                        color={colors.status?.error ?? '#DC143C'}
                      />
                    </TouchableOpacity>
                  </View>
                ))
              )}
              <TouchableOpacity
                onPress={handleAddObservation}
                style={styles.addBtn}
                activeOpacity={0.8}
                accessibilityRole="button">
                <MaterialIcons name="add" size={isTablet ? 20 : 16} color="#b45309" />
                <Text style={[styles.addBtnText, { fontSize: isTablet ? 15 : 12 }]}>
                  Agregar corrección
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}
    </View>
  );
}
