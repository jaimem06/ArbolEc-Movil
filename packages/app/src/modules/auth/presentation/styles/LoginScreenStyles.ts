import { StyleSheet, Platform } from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '@styles/theme';

export const LoginScreenStyles = StyleSheet.create({
  background: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing['2xl'],
    backgroundColor: colors.background.transparent,
  },
  logo: {
    width: 100,
    height: 100,
    position: 'absolute',
    top: 58,
    alignSelf: 'center',
    zIndex: 2,
  },
  
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    marginBottom: spacing.sm,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.secondary.lightOverlay,
    ...shadows.sm,
  },
  inputIcon: {
    marginRight: 6,
  },
  inputText: {
    flex: 1,
    color: colors.text.dark,
    fontSize: typography.fontSize.base,
    fontFamily: typography.fontFamily.primary,
  },
  placeholderText: {
    color: colors.text.medium,
  },
  buttonContainer: {
    marginTop: spacing.sm,
    width: '100%',
  },
  button: {
    backgroundColor: colors.primary.dark,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  buttonText: {
    color: colors.primary.green,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    width: '100%',
    marginTop: spacing.md,
  },
  linkButtonLeft: {
    marginTop: 0,
    marginRight: spacing.sm,
  },
  linkButtonRight: {
    marginTop: 0,
  },
  linkText: {
    color: colors.primary.dark,
    fontSize: typography.fontSize.sm,
    fontFamily: typography.fontFamily.primary,
    textDecorationLine: 'underline',
  },
  linkTextLight: {
    color: colors.text.white,
    fontSize: typography.fontSize.sm,
    textDecorationLine: 'underline',
    fontWeight: typography.fontWeight.medium,
    fontFamily: typography.fontFamily.primary,
    textShadowColor: 'rgba(30,59,79,0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});