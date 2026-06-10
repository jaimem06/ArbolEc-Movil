import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Loader from '@components/Loader/Loader';
import { spacing, colors } from '@styles/theme';
import type { CatalogStatus, CatalogErrorDetail } from '../context/RegisterCatalogsContext';

interface RegisterCatalogsGateProps {
  status: CatalogStatus;
  errorDetail?: CatalogErrorDetail;
  onRetry: () => void;
  onPrepareTenant: () => void;
  isTablet: boolean;
}

/**
 * Gate del formulario de registro/edición cuando los catálogos locales no están listos.
 * Evita spinners por step y consultas online: bloquea el formulario y guía a preparar el
 * tenant (offline-first estricto) o a reintentar ante un error de base de datos local.
 */
export default function RegisterCatalogsGate({
  status,
  errorDetail,
  onRetry,
  onPrepareTenant,
  isTablet,
}: RegisterCatalogsGateProps) {
  if (status === 'loading') {
    return (
      <View style={styles.container}>
        <Loader />
        <Text style={[styles.title, { marginTop: spacing.lg }]}>Preparando catálogos…</Text>
      </View>
    );
  }

  const isDbError = status === 'error' && errorDetail === 'db';
  const isCatalogsIncomplete = status === 'error' && errorDetail === 'catalogs';

  // empty = sin tenant o sin sitios usables → preparar tenant para campo.
  // catalogs = globales incompletos → también se resuelve preparando/reinstalando.
  const config = isDbError
    ? {
        icon: 'database-alert' as const,
        title: 'Error de base de datos local',
        message:
          'No se pudo leer la base local. Reintenta; si persiste, reinicia la app o vuelve a iniciar sesión.',
        primaryLabel: 'Reintentar',
        onPrimary: onRetry,
        showSecondaryRetry: false,
      }
    : isCatalogsIncomplete
      ? {
          icon: 'cloud-alert' as const,
          title: 'Catálogos incompletos',
          message:
            'Faltan catálogos necesarios para registrar (categorías, ejes verdes o características). Vuelve a preparar el tenant para campo.',
          primaryLabel: 'Preparar tenant para campo',
          onPrimary: onPrepareTenant,
          showSecondaryRetry: true,
        }
      : {
          icon: 'cloud-download-outline' as const,
          title: 'Tenant no preparado',
          message:
            'Para registrar árboles sin conexión, primero prepara este tenant para campo (descarga de catálogos y sitios).',
          primaryLabel: 'Preparar tenant para campo',
          onPrimary: onPrepareTenant,
          showSecondaryRetry: true,
        };

  return (
    <View style={styles.container}>
      <MaterialCommunityIcons name={config.icon} size={isTablet ? 64 : 52} color={colors.primary.dark} />
      <Text style={[styles.title, { marginTop: spacing.md }]}>{config.title}</Text>
      <Text style={styles.message}>{config.message}</Text>

      <TouchableOpacity style={styles.primaryButton} onPress={config.onPrimary} activeOpacity={0.85}>
        <Text style={styles.primaryButtonText}>{config.primaryLabel}</Text>
      </TouchableOpacity>

      {config.showSecondaryRetry && (
        <TouchableOpacity style={styles.secondaryButton} onPress={onRetry} activeOpacity={0.7}>
          <Text style={styles.secondaryButtonText}>Reintentar</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = {
  container: {
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  title: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: colors.text.dark,
    textAlign: 'center' as const,
  },
  message: {
    marginTop: spacing.sm,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text.primary,
    textAlign: 'center' as const,
    maxWidth: 420,
  },
  primaryButton: {
    marginTop: spacing.xl,
    backgroundColor: colors.primary.green,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: 12,
  },
  primaryButtonText: {
    color: colors.text.white,
    fontWeight: '700' as const,
    fontSize: 15,
  },
  secondaryButton: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  secondaryButtonText: {
    color: colors.primary.dark,
    fontWeight: '600' as const,
    fontSize: 14,
  },
};
