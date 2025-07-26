import { StyleSheet, Platform } from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '@styles/theme';
import { Dimensions } from 'react-native';

const { width, height } = Dimensions.get('window');

// Helper functions for responsive sizing
const wp = (percentage: number) => (width * percentage) / 100;
const hp = (percentage: number) => (height * percentage) / 100;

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
    paddingHorizontal: wp(8),
    backgroundColor: colors.background.transparent,
  },
  logo: {
    width: wp(40),
    height: wp(40),
    position: 'absolute',
    top: hp(7),
    alignSelf: 'center',
    zIndex: 2,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: hp(5),
    marginBottom: spacing.sm,
    borderRadius: borderRadius.md,
    paddingHorizontal: wp(4),
    backgroundColor: colors.secondary.lightOverlay,
    ...shadows.sm,
  },
  inputIcon: {
    marginRight: wp(1.5),
  },
  inputText: {
    flex: 1,
    color: colors.text.dark,
    fontSize: wp(4),
    fontFamily: typography.fontFamily.primary,
  },
  placeholderText: {
    color: colors.text.medium,
  },
  buttonContainer: {
    marginTop: hp(1.5),
    width: '100%',
  },
  button: {
    backgroundColor: colors.primary.dark,
    paddingVertical: hp(2),
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  buttonText: {
    color: colors.primary.green,
    fontSize: wp(4),
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    width: '100%',
    marginTop: hp(2),
  },
  linkButtonLeft: {
    marginTop: 0,
    marginRight: wp(2),
  },
  linkButtonRight: {
    marginTop: 0,
  },
  linkText: {
    color: colors.primary.dark,
    fontSize: wp(3.5),
    fontFamily: typography.fontFamily.primary,
    textDecorationLine: 'underline',
  },
  linkTextLight: {
    color: colors.text.white,
    fontSize: wp(3.5),
    textDecorationLine: 'underline',
    fontWeight: typography.fontWeight.medium,
    fontFamily: typography.fontFamily.primary,
    textShadowColor: 'rgba(30,59,79,0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});