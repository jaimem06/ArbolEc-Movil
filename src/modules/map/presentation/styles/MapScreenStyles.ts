import { StyleSheet } from 'react-native';
import { colors, typography, spacing, borderRadius } from '@styles/theme';
import { scale } from '@styles/utils';

export const MapScreenStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  mapContainer: {
    flex: 1,
  },
  // Aviso de "Reportar sin QR": abajo a la izquierda, libre de la columna de FAB de la derecha.
  reportHint: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg * 2 + scale(48),
    bottom: spacing.lg,
    zIndex: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.secondary.mapGlass,
    borderWidth: 1,
    borderColor: colors.border.medium,
  },
  reportHintText: {
    flex: 1,
    color: colors.text.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  map: {
    flex: 1,
  },
  statsContainer: {
    position: 'absolute',
    top: scale(spacing.lg),
    right: scale(spacing.lg),
    zIndex: 10,
    backgroundColor: colors.secondary.darkOverlay,
    borderRadius: scale(borderRadius.base),
    paddingHorizontal: scale(spacing.sm),
    paddingVertical: scale(6),
  },
  statsText: {
    color: colors.primary.green,
    fontWeight: typography.fontWeight.bold,
    fontSize: scale(typography.fontSize.base),
    fontFamily: typography.fontFamily.primary,
  },
  loaderOverlay: {
    position: 'absolute',
    left: 0, top: 0, right: 0, bottom: 0,
    zIndex: 20,
    backgroundColor: colors.secondary.mediumOverlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: colors.primary.green,
    marginTop: scale(spacing.sm),
    fontSize: scale(typography.fontSize.base),
    fontWeight: typography.fontWeight.medium,
    fontFamily: typography.fontFamily.primary,
  },
  errorContainer: {
    position: 'absolute',
    top: scale(80),
    left: 0,
    right: 0,
    zIndex: 30,
    backgroundColor: colors.status.errorLight,
    padding: scale(spacing.sm),
    borderRadius: scale(borderRadius.base),
    marginHorizontal: scale(spacing.lg),
    alignItems: 'center',
  },
  errorText: {
    color: colors.status.error,
    fontWeight: typography.fontWeight.bold,
    fontSize: scale(typography.fontSize.base),
    fontFamily: typography.fontFamily.primary,
  },
});