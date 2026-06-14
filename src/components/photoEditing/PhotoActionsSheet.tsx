import React, { useEffect } from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { borderRadius, colors, shadows, spacing } from '@styles/theme';

interface PhotoActionsSheetProps {
  visible: boolean;
  onCrop: () => void;
  onPin: () => void;
  onDelete: () => void;
  onClose: () => void;
  /** Oculta la opción "Poner pin" cuando no aplique. Default: true. */
  showPin?: boolean;
  /** Marca esta foto como principal. La fila solo se muestra si se provee. */
  onSetPrincipal?: () => void;
  /** Si la foto ya es la principal: oculta la fila "Asignar como principal". */
  isPrincipal?: boolean;
}

/**
 * Menú de acciones por foto (recortar / poner pin / eliminar).
 * NO es un RN Modal: es un overlay absoluto para poder montarse en la raíz de una
 * pantalla o de otro Modal sin anidar Modales. Debe renderizarse en el contenedor de
 * pantalla completa (no dentro de un ScrollView/celda) para cubrir todo el área.
 */
export default function PhotoActionsSheet({
  visible,
  onCrop,
  onPin,
  onDelete,
  onClose,
  showPin = true,
  onSetPrincipal,
  isPrincipal = false,
}: PhotoActionsSheetProps) {
  const insets = useSafeAreaInsets();

  // Android: como no es Modal, el botón físico Back no cierra el sheet solo.
  // Interceptarlo para cerrar el sheet primero y consumir el evento.
  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [visible, onClose]);

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        <View style={styles.handle} />
        {onSetPrincipal && !isPrincipal && (
          <TouchableOpacity style={styles.row} onPress={onSetPrincipal} activeOpacity={0.7}>
            <MaterialCommunityIcons name="star" size={22} color="#FFC107" />
            <Text style={styles.rowLabel}>Asignar como principal</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.row} onPress={onCrop} activeOpacity={0.7}>
          <MaterialCommunityIcons name="crop" size={22} color={colors.text.dark} />
          <Text style={styles.rowLabel}>Recortar</Text>
        </TouchableOpacity>
        {showPin && (
          <TouchableOpacity style={styles.row} onPress={onPin} activeOpacity={0.7}>
            <MaterialCommunityIcons name="map-marker" size={22} color={colors.text.dark} />
            <Text style={styles.rowLabel}>Poner pin</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.row} onPress={onDelete} activeOpacity={0.7}>
          <MaterialCommunityIcons name="trash-can-outline" size={22} color={colors.status.error} />
          <Text style={[styles.rowLabel, { color: colors.status.error }]}>Eliminar</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.row, styles.cancelRow]} onPress={onClose} activeOpacity={0.7}>
          <Text style={styles.cancelLabel}>Cancelar</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...(StyleSheet.absoluteFill as any),
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
    zIndex: 50,
  },
  sheet: {
    backgroundColor: colors.text.white,
    borderTopLeftRadius: borderRadius.lg,
    borderTopRightRadius: borderRadius.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    ...shadows.lg,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(0,0,0,0.18)',
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  rowLabel: {
    fontSize: 15,
    color: colors.text.dark,
    fontWeight: '600',
  },
  cancelRow: {
    justifyContent: 'center',
    marginTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.08)',
  },
  cancelLabel: {
    fontSize: 15,
    color: colors.text.medium,
    fontWeight: '700',
  },
});
