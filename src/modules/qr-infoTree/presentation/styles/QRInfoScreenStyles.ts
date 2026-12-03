import { StyleSheet } from 'react-native';
import { colors, typography, spacing, borderRadius } from '@styles/theme';
import { scale } from '@styles/utils';

/** Paleta clara de la ficha pública: verde del tema para lo identitario, grises fríos para el resto. */
export const QR_COLORS = {
  background: '#F6F8F7',
  surface: '#FFFFFF',
  border: '#E3E8E5',
  heroBg: '#EAF5EA',
  heroBorder: '#CFE6D0',
  textStrong: '#0F172A',
  textBody: '#334155',
  textMuted: '#64748B',
  textSubtle: '#94A3B8',
  green: colors.primary.green,
  greenDark: '#1F6B3A',
  warning: '#B45309',
  warningBg: '#FFF7ED',
  warningBorder: '#FED7AA',
  danger: '#B91C1C',
  dangerBg: '#FEF2F2',
  dangerBorder: '#FECACA',
  info: '#1D4ED8',
  infoBg: '#EFF6FF',
  infoBorder: '#BFDBFE',
};

export const qrInfoScreenStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: QR_COLORS.background,
  },

  // ---- cabecera ------------------------------------------------------------------------------
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: QR_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: QR_COLORS.border,
  },
  backButton: {
    zIndex: 10,
  },
  backButtonContainer: {
    width: scale(36),
    height: scale(36),
    borderRadius: borderRadius.full,
    backgroundColor: QR_COLORS.background,
    borderWidth: 1,
    borderColor: QR_COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: QR_COLORS.textStrong,
    fontFamily: typography.fontFamily.primary,
    letterSpacing: 0.6,
  },
  headerTitleTablet: {
    fontSize: typography.fontSize.lg,
  },

  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  scrollContentTablet: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    padding: spacing.xl,
  },

  // ---- hero ----------------------------------------------------------------------------------
  hero: {
    backgroundColor: QR_COLORS.heroBg,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: QR_COLORS.heroBorder,
    padding: spacing.lg,
    alignItems: 'center',
  },
  heroIcon: {
    width: scale(64),
    height: scale(64),
    borderRadius: borderRadius.full,
    backgroundColor: QR_COLORS.surface,
    borderWidth: 2,
    borderColor: QR_COLORS.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  commonName: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
    color: QR_COLORS.textStrong,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },
  commonNameTablet: {
    fontSize: typography.fontSize['3xl'],
  },
  scientificName: {
    marginTop: 2,
    fontSize: typography.fontSize.base,
    fontStyle: 'italic',
    color: QR_COLORS.greenDark,
    textAlign: 'center',
    fontFamily: typography.fontFamily.elegant,
  },
  scientificNameTablet: {
    fontSize: typography.fontSize.lg,
  },
  familyName: {
    marginTop: 4,
    fontSize: typography.fontSize.sm,
    color: QR_COLORS.textMuted,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    backgroundColor: QR_COLORS.surface,
    borderColor: QR_COLORS.border,
  },
  chipText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: QR_COLORS.textBody,
    fontFamily: typography.fontFamily.primary,
  },

  // ---- métricas ------------------------------------------------------------------------------
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statTile: {
    flex: 1,
    backgroundColor: QR_COLORS.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: QR_COLORS.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: QR_COLORS.textStrong,
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },
  statValueEmpty: {
    fontSize: typography.fontSize.sm,
    color: QR_COLORS.textSubtle,
    fontWeight: typography.fontWeight.semibold,
  },
  statLabel: {
    fontSize: scale(10),
    color: QR_COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },
  statCaption: {
    fontSize: scale(10),
    color: QR_COLORS.textSubtle,
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },

  // ---- secciones -----------------------------------------------------------------------------
  section: {
    backgroundColor: QR_COLORS.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: QR_COLORS.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: QR_COLORS.greenDark,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontFamily: typography.fontFamily.primary,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  infoIcon: {
    width: scale(34),
    height: scale(34),
    borderRadius: borderRadius.base,
    backgroundColor: QR_COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoLabel: {
    fontSize: scale(11),
    color: QR_COLORS.textMuted,
    fontFamily: typography.fontFamily.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  infoValue: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semibold,
    color: QR_COLORS.textStrong,
    fontFamily: typography.fontFamily.primary,
  },
  infoDivider: {
    height: 1,
    backgroundColor: QR_COLORS.border,
  },

  // ---- salud ---------------------------------------------------------------------------------
  healthTags: {
    gap: spacing.sm,
  },
  healthTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.base,
    borderWidth: 1,
  },
  healthTagText: {
    flex: 1,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    fontFamily: typography.fontFamily.primary,
  },
  healthOk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  healthOkText: {
    flex: 1,
    fontSize: typography.fontSize.sm,
    color: QR_COLORS.textBody,
    fontFamily: typography.fontFamily.primary,
  },

  // ---- avisos --------------------------------------------------------------------------------
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: borderRadius.base,
    borderWidth: 1,
  },
  noticeText: {
    flex: 1,
    fontSize: typography.fontSize.sm,
    lineHeight: 19,
    fontFamily: typography.fontFamily.primary,
  },

  // ---- acciones ------------------------------------------------------------------------------
  footer: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: QR_COLORS.greenDark,
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.full,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  primaryHint: {
    textAlign: 'center',
    fontSize: scale(11),
    color: QR_COLORS.textMuted,
    fontFamily: typography.fontFamily.primary,
    marginTop: -2,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: QR_COLORS.surface,
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: QR_COLORS.border,
  },
  secondaryButtonText: {
    color: QR_COLORS.textBody,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  reportButton: {
    borderColor: QR_COLORS.warningBorder,
    backgroundColor: QR_COLORS.warningBg,
  },
  reportButtonText: {
    color: QR_COLORS.warning,
  },
});
