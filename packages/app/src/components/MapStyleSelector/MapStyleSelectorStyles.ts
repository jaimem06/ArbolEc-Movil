import { StyleSheet } from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '@styles/theme';

export const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: spacing.lg,
    left: spacing.lg,
    zIndex: 20,
  },
  button: {
    backgroundColor: colors.primary.dark,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.base,
    borderRadius: borderRadius.base,
    minWidth: 70,
    alignItems: 'center',
  },
  buttonText: {
    color: colors.primary.green,
    fontWeight: typography.fontWeight.bold,
    fontSize: typography.fontSize.sm,
    fontFamily: typography.fontFamily.primary,
  },
  fabContainer: {
    position: 'absolute',
    bottom: spacing.xl, 
    right: spacing.xl,
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary.dark,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.md,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.background.transparent,
  },
  modalContent: {
    position: 'absolute',
    bottom: 56,
    right: 0,
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.xs,
    minWidth: 80,
    ...shadows.lg,
    alignItems: 'center',
    opacity: 0.98,
    transform: [{ translateY: 10 }],
  },
  option: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.sm,
    marginVertical: 1,
    minWidth: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedOption: {
    backgroundColor: colors.primary.green,
  },
  optionText: {
    color: colors.primary.green,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.medium,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontFamily: typography.fontFamily.primary,
  },
  selectedOptionText: {
    color: colors.primary.dark,
    fontWeight: typography.fontWeight.bold,
  },
});
