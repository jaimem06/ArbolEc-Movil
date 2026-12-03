import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { borderRadius, colors, spacing, typography } from '@styles/theme';
import { buildTreeQrUrl } from '@utils/treeQrUrl';
import TreeQrLabel, { TEMPLATE_ASPECT, TEMPLATE_HEIGHT, TEMPLATE_WIDTH } from './TreeQrLabel';

interface TreeQrLabelModalProps {
  visible: boolean;
  onClose: () => void;
  code: string;
  commonName?: string | null;
  scientificName?: string | null;
}

const EMPTY = new Set(['', 'N/A', 'Sin estimar']);
const clean = (value: string | null | undefined): string => {
  const text = (value ?? '').trim();
  return EMPTY.has(text) ? '' : text;
};

/**
 * Genera la etiqueta QR del árbol sobre la plantilla institucional y permite compartirla como PNG
 * (impresión o envío). Montar solo cuando se pulsa "Generar QR": la vista con el QR y la plantilla
 * no debe vivir en cada tarjeta.
 */
export default function TreeQrLabelModal({ visible, onClose, code, commonName, scientificName }: TreeQrLabelModalProps) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const labelRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const qrValue = useMemo(() => buildTreeQrUrl(code), [code]);
  const common = clean(commonName);
  const scientific = clean(scientificName);
  // Si no hay nombre común, el científico ocupa el lugar principal.
  const title = common || scientific || 'Especie no identificada';
  const subtitle = common ? scientific : '';

  // Ancho de la etiqueta: cabe en pantalla dejando sitio a los botones, con tope en tablets.
  const maxByHeight = (screenHeight - insets.top - insets.bottom - 220) / TEMPLATE_ASPECT;
  const labelWidth = Math.max(220, Math.min(screenWidth - spacing.xl * 2, 420, maxByHeight));

  const handleShare = useCallback(async () => {
    if (!labelRef.current || sharing) return;
    setSharing(true);
    setError(null);
    try {
      // Resolución de impresión (2× la plantilla) independiente del tamaño en pantalla.
      const uri = await captureRef(labelRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
        width: TEMPLATE_WIDTH * 2,
        height: TEMPLATE_HEIGHT * 2,
      });
      if (!(await Sharing.isAvailableAsync())) {
        setError('Este dispositivo no permite compartir archivos.');
        return;
      }
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `Etiqueta QR ${code}`, UTI: 'public.png' });
    } catch (err: any) {
      setError(err?.message ? `No se pudo generar la imagen: ${err.message}` : 'No se pudo generar la imagen.');
    } finally {
      setSharing(false);
    }
  }, [code, sharing]);

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingTop: Math.max(insets.top, spacing.lg), paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Etiqueta QR del árbol</Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
            >
              <MaterialIcons name="close" size={24} color={colors.text.primary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {qrValue ? (
              <View style={styles.labelShadow}>
                <TreeQrLabel
                  ref={labelRef}
                  commonName={title}
                  scientificName={subtitle}
                  code={code}
                  qrValue={qrValue}
                  width={labelWidth}
                />
              </View>
            ) : (
              <Text style={styles.error}>Este árbol no tiene código: no se puede generar su etiqueta.</Text>
            )}
            {qrValue ? <Text style={styles.hint} numberOfLines={2}>{qrValue}</Text> : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryButton} onPress={onClose} accessibilityRole="button">
              <Text style={styles.secondaryButtonText}>Cerrar</Text>
            </TouchableOpacity>
            {qrValue ? (
              <TouchableOpacity
                style={[styles.primaryButton, sharing && styles.disabled]}
                onPress={handleShare}
                disabled={sharing}
                accessibilityRole="button"
                accessibilityLabel="Compartir etiqueta como imagen"
              >
                {sharing ? (
                  <ActivityIndicator size="small" color={colors.primary.dark} />
                ) : (
                  <MaterialIcons name="share" size={18} color={colors.primary.dark} />
                )}
                <Text style={styles.primaryButtonText}>Compartir PNG</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.primary.dark,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    paddingHorizontal: spacing.lg,
    maxHeight: '96%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text.primary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  content: {
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  labelShadow: {
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  hint: {
    color: colors.text.tertiary,
    fontSize: typography.fontSize.sm,
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },
  error: {
    color: colors.status.warning,
    fontSize: typography.fontSize.sm,
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  primaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary.green,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.full,
  },
  primaryButtonText: {
    color: colors.primary.dark,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  secondaryButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  secondaryButtonText: {
    color: colors.text.primary,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  disabled: {
    opacity: 0.6,
  },
});
