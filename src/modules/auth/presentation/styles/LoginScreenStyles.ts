import { StyleSheet, Platform, Dimensions } from 'react-native'
import { colors, typography, spacing, borderRadius, shadows } from '@styles/theme'

const { width, height } = Dimensions.get('window')
const wp = (p: number) => (width * p) / 100
const hp = (p: number) => (height * p) / 100

export const LoginScreenStyles = StyleSheet.create({
  background: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: colors.background.primary,
  },

  animatedCircle: {
    position: 'absolute',
    borderRadius: 999,
  },
  
  circle1: {
    width: wp(60),
    height: wp(60),
    backgroundColor: colors.primary.green,
    top: -hp(10),
    left: -wp(20),
  },
  
  circle2: {
    width: wp(80),
    height: wp(80),
    backgroundColor: colors.primary.light,
    bottom: -hp(15),
    right: -wp(30),
  },
  
  circle3: {
    width: wp(50),
    height: wp(50),
    backgroundColor: colors.status.info,
    top: hp(30),
    right: -wp(10),
  },

  overlay: {
    flex: 1,
    backgroundColor: colors.secondary.darkOverlay, // Overlay oscuro para resaltar las animaciones
    justifyContent: 'center',
    paddingHorizontal: wp(8),
  },

  container: {
    width: '100%',
    alignItems: 'center',
  },

  logoWrapper: {
    alignItems: 'center',
    marginBottom: hp(3),
  },

  logo: {
    width: wp(40),
    height: wp(40),
    resizeMode: 'contain',
  },

  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: hp(6.5),
    marginBottom: spacing.md,
    borderRadius: borderRadius.md,
    paddingHorizontal: wp(4),
    backgroundColor: colors.background.input,
    ...shadows.sm,
  },

  inputIcon: {
    marginRight: wp(3),
    opacity: 0.8,
  },

  inputText: {
    flex: 1,
    color: colors.text.dark,
    fontSize: wp(4),
    fontFamily: typography.fontFamily.primary,
    fontWeight: '500',
  },

  placeholderText: {
    color: colors.text.medium,
  },

  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: hp(4),
    paddingHorizontal: 4,
  },

  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  checkboxIcon: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: borderRadius.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkboxIconChecked: {
    backgroundColor: colors.primary.green,
    borderColor: colors.primary.green,
  },

  checkboxLabel: {
    fontSize: wp(3.5),
    color: colors.text.white,
    fontFamily: typography.fontFamily.primary,
    fontWeight: '600',
  },

  forgotPasswordLink: {
    fontSize: wp(3.5),
    color: colors.primary.green,
    fontWeight: '700',
    fontFamily: typography.fontFamily.primary,
    textDecorationLine: 'underline',
  },

  buttonContainer: {
    width: '100%',
  },

  button: {
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: hp(6.2), // Reducido tamaño
    paddingHorizontal: 20,
    ...shadows.md,
  },

  buttonText: {
    color: colors.primary.green,
    fontSize: wp(4.2),
    fontWeight: '800',
    fontFamily: typography.fontFamily.primary,
    marginRight: 10,
    letterSpacing: 0.5,
  },

  footerWrapper: {
    marginTop: hp(6),
    alignItems: 'center',
  },

  footerText: {
    fontSize: wp(3.5),
    color: colors.text.white,
    fontFamily: typography.fontFamily.primary,
    marginBottom: hp(2),
    fontWeight: '500',
  },

  demoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(30, 59, 79, 0.6)',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },

  demoIcon: {
    marginRight: 10,
  },

  demoButtonText: {
    fontSize: wp(3.8),
    color: colors.primary.white,
    fontWeight: '700',
    fontFamily: typography.fontFamily.primary,
  },
})
