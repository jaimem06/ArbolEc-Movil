import { StyleSheet } from 'react-native';
import { colors, spacing, typography, borderRadius } from '@styles/theme';

export const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  loadingContainerTablet: {
    maxWidth: 600,
    alignSelf: 'center',
    width: '100%',
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: typography.fontSize.sm,
    color: colors.primary.dark,
    textAlign: 'center',
  },
  loadingTextTablet: {
    fontSize: typography.fontSize.lg,
    marginTop: spacing.lg,
  },
});

export const offlineStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  containerTablet: {
    padding: spacing.xl,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    maxWidth: 400,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  cardTablet: {
    maxWidth: 500,
    padding: spacing.xl + 8,
    borderRadius: 20,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 193, 7, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  iconContainerTablet: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: spacing.xl,
  },
  title: {
    fontSize: typography.fontSize.xl,
    fontWeight: '700' as const,
    color: colors.primary.dark,
    marginBottom: spacing.sm,
  },
  titleTablet: {
    fontSize: typography.fontSize['2xl'],
    marginBottom: spacing.md,
  },
  message: {
    fontSize: typography.fontSize.sm,
    color: colors.text.secondary,
    textAlign: 'center',
    marginBottom: spacing.md,
    lineHeight: 22,
  },
  messageTablet: {
    fontSize: typography.fontSize.lg,
    lineHeight: 26,
    marginBottom: spacing.lg,
  },
  hint: {
    fontSize: typography.fontSize.sm,
    color: colors.text.medium,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  hintTablet: {
    fontSize: typography.fontSize.sm,
    marginBottom: spacing.xl,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary.green,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.md,
    gap: spacing.sm,
  },
  buttonTablet: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl + 8,
    borderRadius: borderRadius.lg,
    gap: spacing.md,
  },
  buttonText: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600' as const,
    color: colors.primary.dark,
  },
  buttonTextTablet: {
    fontSize: typography.fontSize.lg,
  },
});

export const emptyStateStyles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  containerTablet: {
    padding: spacing.xl,
    paddingVertical: spacing.xl * 2,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    maxWidth: 400,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  cardTablet: {
    maxWidth: '95%',
    padding: spacing.xl + 16,
    borderRadius: 20,
  },
  iconContainer: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  iconContainerTablet: {
    width: 120,
    height: 120,
    borderRadius: 60,
    marginBottom: spacing.lg,
  },
  iconInnerCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(76, 175, 80, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconInnerCircleTablet: {
    width: 90,
    height: 90,
    borderRadius: 45,
  },
  title: {
    fontSize: typography.fontSize.xl,
    fontWeight: '700' as const,
    color: colors.primary.dark,
    marginBottom: spacing.xs,
  },
  titleTablet: {
    fontSize: typography.fontSize['sm'],
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.primary.green,
    fontWeight: '500' as const,
    marginBottom: spacing.md,
  },
  subtitleTablet: {
    fontSize: typography.fontSize.xs,
    marginBottom: spacing.lg,
  },
  message: {
    fontSize: typography.fontSize.sm,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.lg,
  },
  messageTablet: {
    fontSize: typography.fontSize.xs,
    lineHeight: 30,
    marginBottom: spacing.xl,
  },
  stepsContainer: {
    width: '100%',
    backgroundColor: 'rgba(76, 175, 80, 0.08)',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  stepsContainerTablet: {
    padding: spacing.lg,
    marginBottom: spacing.xl,
    borderRadius: borderRadius.lg,
  },
  stepsTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600' as const,
    color: colors.primary.dark,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  stepsTitleTablet: {
    fontSize: typography.fontSize.sm,
    marginBottom: spacing.lg,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  stepItemTablet: {
    marginBottom: spacing.md,
  },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary.green,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  stepNumberTablet: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: spacing.md,
  },
  stepNumberText: {
    fontSize: typography.fontSize.xs,
    fontWeight: '700' as const,
    color: colors.primary.dark,
  },
  stepNumberTextTablet: {
    fontSize: typography.fontSize.xs * 0.7,
  },
  stepText: {
    fontSize: typography.fontSize.sm,
    color: colors.text.secondary,
    flex: 1,
  },
  stepTextTablet: {
    fontSize: typography.fontSize.sm,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary.green,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.md,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  buttonTablet: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl + 8,
    borderRadius: borderRadius.lg,
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  buttonText: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600' as const,
    color: colors.primary.dark,
  },
  buttonTextTablet: {
    fontSize: typography.fontSize.lg,
  },
  tipContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    opacity: 0.8,
  },
  tipContainerTablet: {
    gap: spacing.sm,
  },
  tipText: {
    fontSize: typography.fontSize.xs,
    color: colors.text.medium,
    fontStyle: 'italic',
  },
  tipTextTablet: {
    fontSize: typography.fontSize.xs,
  },
});
