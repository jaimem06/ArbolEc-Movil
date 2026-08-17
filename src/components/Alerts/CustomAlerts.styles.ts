import { StyleSheet, Dimensions } from 'react-native';
import { theme } from '../../styles/theme';

export const styles = StyleSheet.create({
  container: {
    width: Dimensions.get('window').width * 0.80,
    maxWidth: 340,
    alignItems: 'center',
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    backgroundColor: theme.colors.primary.white,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: theme.spacing.sm,
    paddingTop: theme.spacing.xs,
  },
  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  title: {
    flex: 1,
    fontWeight: '700',
    letterSpacing: 0.2,
    fontSize: theme.typography.fontSize.lg,
  },
  message: {
    width: '100%',
    textAlign: 'left',
    color: theme.colors.text.medium,
    marginBottom: theme.spacing.sm + 2,
    lineHeight: theme.typography.fontSize.base * 1.3,
    fontSize: theme.typography.fontSize.base,
    paddingHorizontal: theme.spacing.xs,
  },
  buttonContainer: {
    width: '100%',
    alignItems: 'flex-end',
    paddingTop: theme.spacing.xs,
  },
  button: {
    paddingVertical: theme.spacing.sm + 2,
    paddingHorizontal: theme.spacing.xl + 4,
    borderRadius: theme.borderRadius.base,
    alignItems: 'center',
    justifyContent: 'flex-end',
    minWidth: 120,
    ...theme.shadows.md,
  },
  buttonText: {
    color: theme.colors.text.white,
    fontSize: theme.typography.fontSize.sm,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  // Estilos para ConfirmationAlert
  // Slot de contenido custom del ConfirmationAlert (p. ej. TextInput de motivo de eliminación).
  contentSlot: {
    width: '100%',
    marginBottom: theme.spacing.md,
  },
  inputLabel: {
    color: theme.colors.text.dark,
    fontSize: theme.typography.fontSize.sm,
    fontWeight: '700',
    marginBottom: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xs,
  },
  textAreaInput: {
    width: '100%',
    minHeight: 86,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
    borderRadius: theme.borderRadius.base,
    backgroundColor: '#F8F9FA',
    color: theme.colors.text.dark,
    fontSize: theme.typography.fontSize.base,
    lineHeight: theme.typography.fontSize.base * 1.35,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    textAlignVertical: 'top',
  },
  tabletTextAreaInput: {
    minHeight: 104,
    fontSize: 18,
    lineHeight: 24,
  },
  inputHelpText: {
    color: theme.colors.status.errorDark,
    fontSize: theme.typography.fontSize.xs,
    fontWeight: '600',
    marginTop: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xs,
  },
  confirmButtonDisabled: {
    opacity: 0.45,
  },
  confirmButtonContainer: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-between',
    paddingTop: theme.spacing.xs,
    gap: theme.spacing.sm,
  },
  confirmButton: {
    flex: 1,
    paddingVertical: theme.spacing.sm + 2,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.base,
    alignItems: 'center',
    justifyContent: 'flex-end',
    minWidth: 100,
  },
  cancelButton: {
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: theme.colors.border.light,
  },
  cancelButtonText: {
    color: theme.colors.text.medium,
    fontSize: theme.typography.fontSize.sm,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  confirmButtonPrimary: {
    ...theme.shadows.md,
  },
  // Tablet Styles
  tabletContainer: {
    maxWidth: 500,
    width: '60%',
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
  },
  tabletIconContainer: {
    width: 65,
    height: 65,
    borderRadius: 32.5,
    marginRight: theme.spacing.lg,
  },
  tabletTitle: {
    fontSize: 24,
  },
  tabletMessage: {
    fontSize: 20,
    marginBottom: theme.spacing.md,
  },
  tabletButton: {
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xl,
    justifyContent: 'center',
  },
  tabletButtonText: {
    fontSize: 16,
  },
});
