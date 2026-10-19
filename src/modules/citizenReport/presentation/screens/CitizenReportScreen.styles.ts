import { StyleSheet } from 'react-native';
import { borderRadius, shadows, spacing, typography } from '@styles/theme';
import { scale } from '@styles/utils';
import { lightUi } from '../components/reportUi';

const PHOTO_SIZE = scale(92);

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: lightUi.background,
  },
  flex: {
    flex: 1,
  },

  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: lightUi.background,
    borderBottomWidth: 1,
    borderBottomColor: lightUi.surfaceMuted,
  },
  backButton: {
    width: scale(36),
    height: scale(36),
    borderRadius: borderRadius.full,
    backgroundColor: lightUi.surfaceMuted,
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
    color: lightUi.textStrong,
    fontFamily: typography.fontFamily.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },

  treeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    backgroundColor: lightUi.surface,
    borderWidth: 1,
    borderColor: lightUi.border,
    gap: spacing.md,
  },
  treeIcon: {
    width: scale(44),
    height: scale(44),
    borderRadius: borderRadius.full,
    backgroundColor: lightUi.okSurface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  treeInfo: {
    flex: 1,
  },
  treeLabel: {
    fontSize: scale(10),
    color: lightUi.textHint,
    textTransform: 'uppercase',
    letterSpacing: 1,
    fontWeight: typography.fontWeight.bold,
  },
  treeCode: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: lightUi.text,
    marginTop: spacing.xs,
  },
  treeSpecie: {
    fontSize: typography.fontSize.sm,
    color: lightUi.textMuted,
    fontStyle: 'italic',
    marginTop: spacing.xs,
  },

  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.base,
    borderRadius: borderRadius.md,
    borderWidth: 1,
  },
  noticeOk: {
    backgroundColor: lightUi.okSurface,
    borderColor: lightUi.okBorder,
  },
  noticeWarning: {
    backgroundColor: lightUi.warningSurface,
    borderColor: lightUi.warningBorder,
  },
  noticeText: {
    flex: 1,
    fontSize: typography.fontSize.sm,
    lineHeight: typography.fontSize.sm * 1.4,
  },

  section: {
    marginTop: spacing['2xl'],
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: lightUi.text,
  },
  sectionHint: {
    fontSize: typography.fontSize.sm,
    color: lightUi.textSubtle,
    marginBottom: spacing.md,
    lineHeight: typography.fontSize.sm * 1.4,
  },
  fieldError: {
    fontSize: typography.fontSize.sm,
    color: lightUi.errorText,
    marginTop: spacing.sm,
  },

  categoryBlock: {
    marginBottom: spacing.md,
  },
  categoryTitle: {
    fontSize: scale(10),
    fontWeight: typography.fontWeight.bold,
    color: lightUi.textHint,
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
    paddingVertical: spacing.base,
    borderRadius: borderRadius.full,
    backgroundColor: lightUi.surfaceMuted,
    borderWidth: 1,
    borderColor: lightUi.border,
  },
  chipSelected: {
    backgroundColor: lightUi.accent,
    borderColor: lightUi.accent,
  },
  chipText: {
    fontSize: typography.fontSize.sm,
    color: lightUi.textMuted,
    fontWeight: typography.fontWeight.medium,
  },
  chipTextSelected: {
    color: '#FFFFFF',
    fontWeight: typography.fontWeight.bold,
  },
  stateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.md,
    backgroundColor: lightUi.surface,
    borderWidth: 1,
    borderColor: lightUi.border,
  },
  stateText: {
    fontSize: typography.fontSize.sm,
    color: lightUi.textMuted,
    flexShrink: 1,
  },

  input: {
    backgroundColor: lightUi.surface,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: lightUi.text,
    fontSize: typography.fontSize.base,
    borderWidth: 1,
    borderColor: lightUi.border,
  },
  inputError: {
    borderColor: lightUi.errorText,
  },
  textArea: {
    minHeight: scale(110),
    textAlignVertical: 'top',
  },
  counter: {
    alignSelf: 'flex-end',
    fontSize: scale(11),
    color: lightUi.textHint,
    marginTop: spacing.xs,
  },
  inputLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: lightUi.textMuted,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },

  photoCounter: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    backgroundColor: lightUi.surfaceMuted,
  },
  photoCounterReady: {
    backgroundColor: lightUi.okSurface,
  },
  photoCounterText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: lightUi.textMuted,
  },
  photoCounterTextReady: {
    color: lightUi.okText,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  photoThumbWrapper: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
  },
  photoThumb: {
    width: '100%',
    height: '100%',
    borderRadius: borderRadius.md,
    backgroundColor: lightUi.surfaceMuted,
  },
  photoRemove: {
    position: 'absolute',
    top: -spacing.sm,
    right: -spacing.sm,
    width: scale(24),
    height: scale(24),
    borderRadius: borderRadius.full,
    backgroundColor: lightUi.textStrong,
    borderWidth: 2,
    borderColor: lightUi.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoSlot: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: lightUi.borderStrong,
    backgroundColor: lightUi.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  photoButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: lightUi.border,
    backgroundColor: lightUi.background,
  },
  photoButtonText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: lightUi.textStrong,
  },
  disabled: {
    opacity: 0.45,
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
    color: lightUi.textSubtle,
    lineHeight: scale(11) * 1.45,
  },

  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: lightUi.background,
    borderTopWidth: 1,
    borderTopColor: lightUi.surfaceMuted,
  },
  submitButton: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.full,
    backgroundColor: lightUi.accent,
    ...shadows.sm,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },
  submitHint: {
    textAlign: 'center',
    fontSize: scale(11),
    color: lightUi.textHint,
    marginTop: spacing.sm,
  },
});
