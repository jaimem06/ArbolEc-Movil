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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background.primary,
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
  offlineIndicator: {
    position: 'absolute',
    top: spacing.lg,
    left: spacing.lg,
    right: spacing.lg,
    backgroundColor: colors.status.warning,
    padding: spacing.md,
    borderRadius: spacing.sm,
    zIndex: 1000,
  },
  offlineText: {
    ...globalTextStyles.caption,
    color: colors.text.white,
    textAlign: 'center',
    fontWeight: '600',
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
    color: colors.text.primary,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  userLocationMarker: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#007AFF',
    borderWidth: 3,
    borderColor: colors.text.white,
  },
  countIndicator: {
    position: 'absolute',
    bottom: spacing.lg,
    right: spacing.lg,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    padding: spacing.md,
    borderRadius: spacing.sm,
  },
  countText: {
    ...globalTextStyles.caption,
    color: colors.text.white,
    fontWeight: '600',
  },
});
