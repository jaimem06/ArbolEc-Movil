import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { formatDistance } from '@utils/distanceUtils';
import { mapMeasureStyles as styles } from './MapMeasure.styles';

/** Una fila de la lista resumen: un punto fijado con su distancia al centro. */
export interface DistanceBadgeItem {
  id: string;
  /** Etiqueta del punto: código del árbol o "Punto libre". */
  label?: string;
  /** Distancia en metros al centro (null mientras no hay captura). */
  meters?: number | null;
  /** Si se provee, muestra "×" en la fila para quitar ese punto. */
  onRemove?: () => void;
}

interface DistanceBadgeProps {
  /** Distancia en metros (modo valor-único, p. ej. minimapas). */
  meters?: number | null;
  /** Lista de puntos medidos (modo multipunto). Tiene prioridad sobre `meters`. */
  items?: DistanceBadgeItem[];
  /** Texto guía cuando aún no hay referencias (modo medición activo, sin puntos). */
  hint?: string;
  /** Etiqueta secundaria del modo valor-único: código del árbol o "Punto libre". */
  referenceLabel?: string;
  /** Si se provee, muestra el botón "×" global para limpiar toda la medición. */
  onClear?: () => void;
  /** Versión chica para minimapas (sin "×", no interactiva). */
  compact?: boolean;
  /** Offset superior (safe area). */
  topInset?: number;
}

/**
 * Etiqueta fija de distancia (overlay `position:'absolute'` centrado arriba).
 * Soporta dos modos:
 * - Lista (`items`): una fila por punto fijado con su distancia al centro.
 * - Valor único (`meters`): la distancia A↔B, para minimapas y compatibilidad.
 */
export default function DistanceBadge({
  meters,
  items,
  hint,
  referenceLabel,
  onClear,
  compact = false,
  topInset = 0,
}: DistanceBadgeProps) {
  const showClear = !!onClear && !compact;
  const isList = Array.isArray(items);
  const hasItems = isList && (items as DistanceBadgeItem[]).length > 0;
  const hasDistance = typeof meters === 'number' && Number.isFinite(meters);

  return (
    <View
      pointerEvents={showClear ? 'box-none' : 'none'}
      style={[styles.badgeWrap, { top: topInset + (compact ? 6 : 12) }]}
    >
      <View
        style={[styles.badge, compact && styles.badgeCompact, hasItems && styles.badgeColumn]}
        pointerEvents={showClear ? 'auto' : 'none'}
      >
        {isList ? (
          hasItems ? (
            <View style={styles.badgeList}>
              {(items as DistanceBadgeItem[]).map((item) => (
                <View key={item.id} style={styles.badgeRow}>
                  <View
                    style={[styles.badgeDot, { backgroundColor: colors.measure.reference }]}
                  />
                  {item.label ? (
                    <Text style={styles.badgeRowLabel} numberOfLines={1}>
                      {item.label}
                    </Text>
                  ) : null}
                  <Text style={styles.badgeRowValue}>
                    {typeof item.meters === 'number' && Number.isFinite(item.meters)
                      ? formatDistance(item.meters)
                      : '—'}
                  </Text>
                  {item.onRemove ? (
                    <TouchableOpacity
                      onPress={item.onRemove}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={styles.badgeRowClear}
                    >
                      <MaterialIcons name="close" size={13} color={colors.text.white} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.badgeHint} numberOfLines={1}>
              {hint ?? 'Toca un árbol o el mapa'}
            </Text>
          )
        ) : (
          <>
            <View style={styles.badgeDots}>
              <View style={[styles.badgeDot, { backgroundColor: colors.measure.reference }]} />
              <View style={[styles.badgeDot, { backgroundColor: colors.measure.capture }]} />
            </View>

            {hasDistance ? (
              <View style={styles.badgeTextBlock}>
                <Text style={[styles.badgeValue, compact && styles.badgeValueCompact]}>
                  {formatDistance(meters as number)}
                </Text>
                {!compact && referenceLabel ? (
                  <Text style={styles.badgeSub} numberOfLines={1}>
                    {referenceLabel}
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text style={styles.badgeHint} numberOfLines={1}>
                {hint ?? 'Toca un árbol o el mapa'}
              </Text>
            )}
          </>
        )}

        {showClear ? (
          <TouchableOpacity
            onPress={onClear}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={[styles.badgeClear, hasItems && styles.badgeClearColumn]}
          >
            <MaterialIcons name="close" size={15} color={colors.text.white} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}
