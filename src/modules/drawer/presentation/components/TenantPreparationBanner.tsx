import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, typography, borderRadius } from '@styles/theme';
import { useTenantPreparationStore } from '@store/index';

/** Tiempo que se muestra "listo" antes de ocultarse solo. */
const DONE_VISIBLE_MS = 4000;

interface TenantPreparationBannerProps {
  /** Abre Configuración, donde está el detalle del progreso y el botón para reintentar. */
  onOpenSettings: () => void;
}

/**
 * Franja inferior con el estado de la preparación del tenant, visible en todas las pantallas del
 * Drawer mientras corre en segundo plano. Ocupa su propio espacio en el layout (no flota) para no
 * tapar botones ni pies de formulario. En Configuración no se monta: allí está el progreso completo.
 */
export default function TenantPreparationBanner({ onOpenSettings }: TenantPreparationBannerProps) {
  const insets = useSafeAreaInsets();
  const status = useTenantPreparationStore((s) => s.status);
  const tenantName = useTenantPreparationStore((s) => s.tenantName);
  const progress = useTenantPreparationStore((s) => s.progress);
  const dismissResult = useTenantPreparationStore((s) => s.dismissResult);

  useEffect(() => {
    if (status !== 'done') return;
    const timer = setTimeout(dismissResult, DONE_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [status, dismissResult]);

  if (status === 'idle') return null;

  const percentage = progress?.percentage;
  const name = tenantName ?? 'tenant';
  const content =
    status === 'running'
      ? {
          title: `Preparando ${name} para campo`,
          detail: progress?.label,
          color: colors.primary.green,
        }
      : status === 'done'
        ? { title: `${name} listo para campo`, detail: progress?.detail, color: colors.primary.green }
        : {
            title: 'Preparación incompleta',
            detail: 'Toca para ver el detalle y reintentar',
            color: colors.status.warning,
          };

  return (
    <View style={[styles.container, { paddingBottom: spacing.sm + insets.bottom }]}>
      <TouchableOpacity
        style={styles.content}
        onPress={status === 'done' ? dismissResult : onOpenSettings}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`${content.title}. ${content.detail ?? ''}`}
      >
        {status === 'running' ? (
          <ActivityIndicator size="small" color={content.color} />
        ) : (
          <MaterialIcons
            name={status === 'done' ? 'check-circle' : 'error-outline'}
            size={20}
            color={content.color}
          />
        )}
        <View style={styles.textWrap}>
          <Text style={styles.title} numberOfLines={1}>{content.title}</Text>
          {content.detail ? (
            <Text style={styles.detail} numberOfLines={1}>{content.detail}</Text>
          ) : null}
        </View>
        {status === 'running' && percentage != null ? (
          <Text style={[styles.percentage, { color: content.color }]}>{percentage}%</Text>
        ) : null}
        {status !== 'running' ? (
          <TouchableOpacity
            onPress={dismissResult}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Ocultar aviso"
          >
            <MaterialIcons name="close" size={18} color={colors.text.secondary} />
          </TouchableOpacity>
        ) : null}
      </TouchableOpacity>

      {status === 'running' && percentage != null ? (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${percentage}%` }]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.primary.dark,
    borderTopWidth: 1,
    borderTopColor: `${colors.primary.green}33`,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  detail: {
    color: colors.text.secondary,
    fontSize: typography.fontSize.xs,
    marginTop: 1,
  },
  percentage: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  track: {
    height: 3,
    marginTop: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: `${colors.primary.green}22`,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: colors.primary.green,
  },
});
