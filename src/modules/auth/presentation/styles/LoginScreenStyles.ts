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
    backgroundColor: colors.background.dark,
  },

  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 25, 35, 0.55)', // Elegant subtle darkening
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: wp(6),
    paddingVertical: 28,
  },

  developerCredit: {
    marginTop: 20,
  },

  container: {
    width: '100%',
    alignItems: 'center',
  },

  logoWrapper: {
    alignItems: 'center',
    marginBottom: hp(4),
  },

  logo: {
    width: wp(38),
    height: wp(38),
    resizeMode: 'contain',
  },

  welcomeSubtitle: {
    fontSize: wp(5.5),
    color: colors.primary.white,
    fontFamily: typography.fontFamily.elegant,
    fontWeight: '600',
    marginTop: hp(2),
    letterSpacing: 0.5,
    textAlign: 'center',
  },

  welcomeDescription: {
    fontSize: wp(3.8),
    color: 'rgba(255, 255, 255, 0.7)',
    fontFamily: typography.fontFamily.primary,
    marginTop: hp(0.5),
    textAlign: 'center',
    fontWeight: '400',
    letterSpacing: 0.3,
  },

  formCard: {
    width: '100%',
    backgroundColor: 'rgba(20, 35, 50, 0.65)', // Pseudo Glassmorphism
    borderRadius: borderRadius.xl,
    paddingVertical: hp(4),
    paddingHorizontal: wp(5),
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
    alignItems: 'center',
  },

  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: hp(7),
    width: '100%',
    marginBottom: spacing.md,
    borderRadius: borderRadius.lg,
    paddingHorizontal: wp(4),
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },

  inputIcon: {
    marginRight: wp(3),
    opacity: 0.9,
    color: 'rgba(255, 255, 255, 0.8)',
  },

  inputText: {
    flex: 1,
    color: colors.text.white,
    fontSize: wp(4.2),
    fontFamily: typography.fontFamily.primary,
    fontWeight: '500',
  },

  placeholderText: {
    color: 'rgba(255, 255, 255, 0.45)',
  },

  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginTop: 8,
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
    borderColor: 'rgba(255, 255, 255, 0.5)',
    borderRadius: borderRadius.sm,
    backgroundColor: 'transparent',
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
    color: 'rgba(255, 255, 255, 0.85)',
    fontFamily: typography.fontFamily.primary,
    fontWeight: '500',
  },

  forgotPasswordLink: {
    fontSize: wp(3.5),
    color: colors.primary.green,
    fontWeight: '600',
    fontFamily: typography.fontFamily.primary,
    textDecorationLine: 'underline',
  },

  buttonContainer: {
    width: '100%',
    marginBottom: hp(2),
  },

  button: {
    backgroundColor: colors.primary.green,
    borderRadius: borderRadius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: hp(6.5),
    paddingHorizontal: 20,
    shadowColor: colors.primary.green,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },

  buttonText: {
    color: colors.primary.dark,
    fontSize: wp(4.5),
    fontWeight: '800',
    fontFamily: typography.fontFamily.primary,
    letterSpacing: 0.5,
  },

  testModeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: hp(2),
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },

  testModeText: {
    fontSize: wp(3.2),
    color: 'rgba(255, 255, 255, 0.5)',
    fontWeight: '500',
    fontFamily: typography.fontFamily.primary,
    marginLeft: 6,
    letterSpacing: 0.5,
  },
})
