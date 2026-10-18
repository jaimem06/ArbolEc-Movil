import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, globalComponentStyles, spacing } from '@styles/theme';
import { useTenantPreparationStore } from '@store/index';
import HeaderBar from './HeaderBar';

interface TenantPreparationGateProps {
  onMenu: () => void;
  onBack: () => void;
  onOpenSettings: () => void;
}

/**
 * Espera del registro mientras se prepara por primera vez el tenant: sin esa preparación no hay
 * catálogos (especies, sitios, categorías) con los que registrar. Al terminar, el host monta el
 * formulario y sus catálogos se cargan ya completos.
 */
export default function TenantPreparationGate({ onMenu, onBack, onOpenSettings }: TenantPreparationGateProps) {
  const tenantName = useTenantPreparationStore((s) => s.tenantName);
  const progress = useTenantPreparationStore((s) => s.progress);
  const percentage = progress?.percentage;

  return (
    <View style={[globalComponentStyles.container, { backgroundColor: '#F0F4F8' }]}>
      <HeaderBar onMenu={onMenu} onBack={onBack} title="Registro de Árbol" />
      <View style={styles.body}>
        <MaterialCommunityIcons name="cloud-download-outline" size={52} color={colors.primary.dark} />
        <Text style={styles.title}>Preparando {tenantName ?? 'el tenant'} para campo</Text>
        <Text style={styles.message}>
          Es la primera preparación de este tenant: el registro estará disponible en cuanto terminen de
          descargarse los catálogos y sitios. Mientras tanto puedes usar el resto de la app.
        </Text>
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color={colors.primary.green} />
          <Text style={styles.statusText}>
            {progress?.label ?? 'Iniciando preparación'}
            {percentage != null ? ` · ${percentage}%` : ''}
          </Text>
        </View>
        <TouchableOpacity style={styles.button} onPress={onOpenSettings} activeOpacity={0.85}>
          <Text style={styles.buttonText}>Ver progreso</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = {
  body: {
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: spacing.xl,
  },
  title: {
    marginTop: spacing.md,
    fontSize: 18,
    fontWeight: '700' as const,
    color: colors.text.dark,
    textAlign: 'center' as const,
  },
  message: {
    marginTop: spacing.sm,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text.medium,
    textAlign: 'center' as const,
    maxWidth: 420,
  },
  statusRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: colors.primary.dark,
  },
  button: {
    marginTop: spacing.xl,
    backgroundColor: colors.primary.green,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: 12,
  },
  buttonText: {
    color: colors.primary.dark,
    fontWeight: '700' as const,
    fontSize: 15,
  },
};
