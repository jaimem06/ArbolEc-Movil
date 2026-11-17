import { StyleSheet } from 'react-native';
import { borderRadius, colors, spacing, typography } from '@styles/theme';
import { scale } from '@styles/utils';

/**
 * Formulario ciudadano con la paleta de la app (azul oscuro + verde), sin tarjetas: las secciones
 * se separan con líneas finas y un número de paso; los campos van sobre superficies claras para
 * que el texto se lea en campo. Mismos tonos que el panel del árbol en el mapa.
 */
export const reportUi = {
  background: colors.primary.dark,
  hairline: 'rgba(160, 230, 126, 0.18)',
  hairlineSoft: 'rgba(255, 255, 255, 0.08)',
  accent: colors.primary.green,
  text: colors.text.primary,
  textMuted: colors.text.secondary,
  textSubtle: colors.text.tertiary,
  input: 'rgba(255, 255, 255, 0.94)',
  inputText: '#1E293B',
  inputHint: '#94A3B8',
  chipBg: 'rgba(255, 255, 255, 0.06)',
  chipBorder: 'rgba(255, 255, 255, 0.18)',
  warning: colors.status.warning,
  error: '#FF8A80',
};

const PHOTO_SIZE = scale(72);

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: reportUi.background,
  },
  flex: {
    flex: 1,
  },

  // ---- cabecera -----------------------------------------------------------------------------
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: reportUi.background,
    borderBottomWidth: 1,
    borderBottomColor: reportUi.hairline,
  },
  backButton: {
    width: scale(36),
    height: scale(36),
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: reportUi.hairline,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  headerTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: reportUi.text,
    fontFamily: typography.fontFamily.primary,
    letterSpacing: 0.6,
  },

  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },

  // ---- árbol reportado: una línea, sin tarjeta --------------------------------------------------
  treeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: reportUi.hairline,
  },
  treeIcon: {
    width: scale(40),
    height: scale(40),
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  treeInfo: {
    flex: 1,
    minWidth: 0,
  },
  treeLabel: {
    fontSize: scale(10),
    color: reportUi.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 1,
    fontWeight: typography.fontWeight.bold,
  },
  treeTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  treeCode: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: reportUi.text,
    letterSpacing: 0.5,
  },
  treeSpecie: {
    fontSize: typography.fontSize.sm,
    color: reportUi.accent,
    fontStyle: 'italic',
    fontFamily: typography.fontFamily.elegant,
    flexShrink: 1,
  },
  treeDistance: {
    fontSize: scale(11),
    marginTop: 2,
  },

  // ---- secciones: número de paso + título, separadas por líneas ---------------------------------
  section: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: reportUi.hairline,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  sectionStep: {
    width: scale(22),
    height: scale(22),
    borderRadius: borderRadius.full,
    backgroundColor: reportUi.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionStepText: {
    color: colors.primary.dark,
    fontSize: scale(11),
    fontWeight: typography.fontWeight.bold,
  },
  sectionTitle: {
    flex: 1,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: reportUi.text,
  },
  sectionHint: {
    fontSize: typography.fontSize.sm,
    color: reportUi.textSubtle,
    marginBottom: spacing.md,
    lineHeight: typography.fontSize.sm * 1.4,
  },
  fieldError: {
    fontSize: typography.fontSize.sm,
    color: reportUi.error,
    marginTop: spacing.sm,
  },

  // ---- problemas -----------------------------------------------------------------------------
  categoryBlock: {
    marginBottom: spacing.md,
  },
  categoryTitle: {
    fontSize: scale(10),
    fontWeight: typography.fontWeight.bold,
    color: reportUi.accent,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: borderRadius.full,
    backgroundColor: reportUi.chipBg,
    borderWidth: 1,
    borderColor: reportUi.chipBorder,
  },
  chipSelected: {
    backgroundColor: reportUi.accent,
    borderColor: reportUi.accent,
  },
  chipText: {
    fontSize: typography.fontSize.sm,
    color: reportUi.textMuted,
    fontWeight: typography.fontWeight.medium,
  },
  chipTextSelected: {
    color: colors.primary.dark,
    fontWeight: typography.fontWeight.bold,
  },
  stateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  stateText: {
    fontSize: typography.fontSize.sm,
    color: reportUi.textMuted,
    flexShrink: 1,
  },

  // ---- campos --------------------------------------------------------------------------------
  input: {
    backgroundColor: reportUi.input,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    color: reportUi.inputText,
    fontSize: typography.fontSize.base,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  inputError: {
    borderColor: reportUi.error,
  },
  textArea: {
    minHeight: scale(96),
    textAlignVertical: 'top',
  },
  counter: {
    alignSelf: 'flex-end',
    fontSize: scale(11),
    color: reportUi.textSubtle,
    marginTop: spacing.xs,
  },
  fieldRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  field: {
    flex: 1,
    minWidth: 0,
  },
  inputLabel: {
    fontSize: scale(10),
    fontWeight: typography.fontWeight.bold,
    color: reportUi.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.xs,
    marginTop: spacing.sm,
  },

  // ---- fotos ---------------------------------------------------------------------------------
  photoCounter: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: reportUi.chipBorder,
  },
  photoCounterReady: {
    borderColor: reportUi.accent,
  },
  photoCounterText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: reportUi.textMuted,
  },
  photoCounterTextReady: {
    color: reportUi.accent,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    flex: 1,
  },
  photoThumbWrapper: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
  },
  photoThumb: {
    width: '100%',
    height: '100%',
    borderRadius: borderRadius.md,
    backgroundColor: reportUi.chipBg,
  },
  photoRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: scale(22),
    height: scale(22),
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary.dark,
    borderWidth: 1.5,
    borderColor: reportUi.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoSlot: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: reportUi.chipBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  photoButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 42,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.45)',
  },
  photoButtonText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: reportUi.accent,
  },
  disabled: {
    opacity: 0.45,
  },

  // ---- avisos --------------------------------------------------------------------------------
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingLeft: spacing.md,
    borderLeftWidth: 2,
  },
  noticeOk: {
    borderLeftColor: reportUi.accent,
  },
  noticeWarning: {
    borderLeftColor: reportUi.warning,
  },
  noticeText: {
    flex: 1,
    fontSize: typography.fontSize.sm,
    lineHeight: typography.fontSize.sm * 1.4,
    color: reportUi.textMuted,
  },

  privacyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  privacyText: {
    flex: 1,
    fontSize: scale(11),
    color: reportUi.textSubtle,
    lineHeight: scale(11) * 1.45,
  },

  // ---- pie ------------------------------------------------------------------------------------
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: reportUi.background,
    borderTopWidth: 1,
    borderTopColor: reportUi.hairline,
  },
  submitButton: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 50,
    borderRadius: borderRadius.full,
    backgroundColor: reportUi.accent,
  },
  submitText: {
    color: colors.primary.dark,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },
  submitHint: {
    textAlign: 'center',
    fontSize: scale(11),
    color: reportUi.textSubtle,
    marginTop: spacing.sm,
  },
});
