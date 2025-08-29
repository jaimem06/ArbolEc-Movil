import { StyleSheet, Platform, Dimensions } from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '@styles/theme';

const { width, height } = Dimensions.get('window');
const wp = (p: number) => (width * p) / 100;
const hp = (p: number) => (height * p) / 100;

export const LoginScreenStyles = StyleSheet.create({
  background: {
    flex: 1,
    width: '100%',
    height: '100%',
  },

  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: wp(7),
    paddingVertical: hp(3),
  },

  logoWrapper: {
    alignItems: 'center',
    marginBottom: hp(4),
  },

  logo: {
    width: wp(42),
    height: wp(42),
    resizeMode: 'contain',
  },


  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: hp(6),
    marginBottom: spacing?.sm ?? 8,
    borderRadius: borderRadius.md ?? 12,
    paddingHorizontal: wp(3.5),
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 1,
    borderColor: 'rgba(15,15,15,0.06)',
  },

  inputIcon: {
    marginRight: wp(2),
    opacity: 0.7,
  },

  inputText: {
    flex: 1,
    color: colors?.text?.dark || '#222',
    fontSize: wp(4),
    fontFamily: typography?.fontFamily?.primary,
  },

  placeholderText: {
    color: colors?.text?.medium || '#777',
  },

  buttonContainer: {
    marginTop: hp(1.5),
    width: '100%',
  },

  button: {
    backgroundColor: colors?.primary?.dark || '#1E3B4F',
    borderRadius: borderRadius.lg ?? 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: hp(6.2),
    ...(shadows?.sm || {}),
  },

  buttonText: {
    color: colors?.primary?.green || '#B8F28A',
    fontSize: wp(4.2),
    fontWeight: typography?.fontWeight?.bold || '700',
    fontFamily: typography?.fontFamily?.primary,
    letterSpacing: 0.3,
  },

  linksRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    width: '100%',
    marginTop: hp(2.2),
  },

  linkButtonLeft: { marginRight: wp(3) },
  linkButtonRight: {},

  linkText: {
    color: colors?.primary?.dark || '#1E3B4F',
    fontSize: wp(3.6),
    fontFamily: typography?.fontFamily?.primary,
    textDecorationLine: 'underline',
  },

  linkTextLight: {
    color: colors?.text?.white || '#fff',
    fontSize: wp(3.6),
    textDecorationLine: 'underline',
    fontWeight: typography?.fontWeight?.medium || '600',
    fontFamily: typography?.fontFamily?.primary,
    textShadowColor: 'rgba(30,59,79,0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});