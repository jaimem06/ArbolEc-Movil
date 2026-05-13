import { StyleSheet } from 'react-native'
import { colors, spacing, borderRadius } from '@styles/theme'

export const createRegisterTreeScreenStyles = (isTablet: boolean) =>
  StyleSheet.create({
    missingModalContainer: {
      backgroundColor: colors.primary.white,
      width: isTablet ? '70%' : '100%',
      maxHeight: '76%',
      padding: isTablet ? spacing.lg : spacing.md + 2,
      borderRadius: borderRadius.xl,
    },
    missingModalTitle: {
      color: colors.status.warning,
      fontSize: isTablet ? 26 : 20,
      fontWeight: '800',
      marginBottom: spacing.xs,
    },
    missingModalDescription: {
      color: colors.text.medium,
      fontSize: isTablet ? 16 : 14,
      marginBottom: spacing.md,
    },
    missingListContent: {
      gap: spacing.sm,
      paddingBottom: spacing.sm,
    },
    missingStepCard: {
      backgroundColor: 'rgba(255, 152, 0, 0.08)',
      borderWidth: 1,
      borderColor: 'rgba(255, 152, 0, 0.20)',
      borderRadius: borderRadius.md,
      padding: spacing.sm + 2,
    },
    missingStepTitle: {
      color: colors.primary.dark,
      fontSize: isTablet ? 18 : 16,
      fontWeight: '700',
      marginBottom: spacing.xs,
    },
    missingFieldRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    missingFieldText: {
      flex: 1,
      color: colors.text.dark,
      fontSize: isTablet ? 18 : 14,
      lineHeight: isTablet ? 20 : 17,
    },
    goToFieldButton: {
      backgroundColor: colors.primary.green,
      borderRadius: borderRadius.sm,
      paddingHorizontal: isTablet ? spacing.md : spacing.sm + 2,
      paddingVertical: isTablet ? spacing.xs + 3 : spacing.xs + 1,
      minWidth: isTablet ? 94 : 82,
      alignItems: 'center',
    },
    goToFieldButtonText: {
      color: colors.primary.dark,
      fontWeight: '700',
      fontSize: isTablet ? 16 : 11,
    },
    missingModalFooter: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      marginTop: spacing.sm + 2,
    },
    closeModalButton: {
      backgroundColor: colors.background.primary,
      borderRadius: borderRadius.sm,
      paddingHorizontal: isTablet ? spacing.lg : spacing.md,
      paddingVertical: isTablet ? spacing.sm : spacing.xs + 2,
      minWidth: isTablet ? 120 : 96,
      alignItems: 'center',
    },
    closeModalButtonText: {
      color: colors.primary.green,
      fontSize: isTablet ? 14 : 12,
      fontWeight: '700',
      letterSpacing: 0.2,
    },
  })
