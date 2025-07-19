import { StyleSheet } from 'react-native';
import { colors, typography, spacing, borderRadius } from '@styles/theme';

export const MapScreenStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  map: {
    flex: 1,
  },
  statsContainer: {
    position: 'absolute',
    top: spacing.lg,
    right: spacing.lg,
    zIndex: 10,
    backgroundColor: colors.secondary.darkOverlay,
    borderRadius: borderRadius.base,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  statsText: {
    color: colors.primary.green,
    fontWeight: typography.fontWeight.bold,
    fontSize: typography.fontSize.base,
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
    marginTop: spacing.sm,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.medium,
    fontFamily: typography.fontFamily.primary,
  },
  errorContainer: {
    position: 'absolute',
    top: 80,
    left: 0,
    right: 0,
    zIndex: 30,
    backgroundColor: colors.status.errorLight,
    padding: spacing.sm,
    borderRadius: borderRadius.base,
    marginHorizontal: spacing.lg,
    alignItems: 'center',
  },
  errorText: {
    color: colors.status.error,
    fontWeight: typography.fontWeight.bold,
    fontSize: typography.fontSize.base,
    fontFamily: typography.fontFamily.primary,
  },
});