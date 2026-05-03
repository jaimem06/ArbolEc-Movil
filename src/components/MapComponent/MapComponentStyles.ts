import { StyleSheet } from 'react-native';
import { colors, spacing, globalTextStyles } from '@styles/theme';

export const MapComponentStyles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  mapContainer: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  map: {
    flex: 1,
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  errorContainer: {
    position: 'absolute',
    top: '50%',
    left: spacing.lg,
    right: spacing.lg,
    backgroundColor: colors.status.error,
    padding: spacing.lg,
    borderRadius: spacing.sm,
    zIndex: 1000,
    transform: [{ translateY: -50 }],
  },
  errorText: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.white,
    textAlign: 'center',
  },
  loadingText: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.white,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  chipOverlay: {
    position: 'absolute',
    top: spacing.md,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 12,
    zIndex: 100,
  },
  chipText: {
    ...globalTextStyles.bodySmall,
    color: colors.text.white,
  },
});
