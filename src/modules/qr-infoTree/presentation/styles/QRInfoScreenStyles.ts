import { StyleSheet } from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '@styles/theme';
import { scale } from '@styles/utils';

export const qrInfoScreenStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.dark,
  },
  
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: colors.primary.dark,
    borderBottomWidth: 1,
    borderBottomColor: colors.primary.light,
  },

  backButton: {
    marginRight: spacing.md,
  },

  backButtonContainer: {
    width: scale(40),
    height: scale(40),
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(160, 230, 126, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  headerTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: colors.text.primary,
    fontFamily: typography.fontFamily.primary,
    flex: 1,
  },

  headerTitleTablet: {
    fontSize: typography.fontSize.xl,
  },

  headerDecoration: {
    position: 'absolute',
    right: scale(-20),
    top: scale(-10),
    width: scale(80),
    height: scale(80),
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(160, 230, 126, 0.1)',
  },

  scrollContainer: {
    flex: 1,
  },

  scrollContent: {
    padding: spacing.lg,
  },

  // Header principal mejorado
  heroHeader: {
    backgroundColor: colors.primary.medium,
    padding: spacing.lg,
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.primary.light,
    ...shadows.sm,
  },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    zIndex: 2,
  },

  treeIconContainer: {
    width: scale(45),
    height: scale(45),
    borderRadius: borderRadius.full,
    backgroundColor: colors.background.dark,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
    ...shadows.sm,
  },

  treeIconGradient: {
    width: '100%',
    height: '100%',
    borderRadius: borderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
  },

  titleContent: {
    flex: 1,
  },

  commonName: {
    fontSize: typography.fontSize.xl,
    fontWeight: typography.fontWeight.bold,
    color: colors.text.primary,
    marginBottom: spacing.sm,
    fontFamily: typography.fontFamily.primary,
    lineHeight: typography.fontSize.xl * typography.lineHeight.tight,
  },

  commonNameTablet: {
    fontSize: typography.fontSize['2xl'],
  },

  scientificName: {
    fontSize: typography.fontSize.base,
    fontStyle: 'italic',
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.elegant,
    lineHeight: typography.fontSize.base * typography.lineHeight.normal,
  },

  scientificNameTablet: {
    fontSize: typography.fontSize.lg,
  },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  healthStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.xl,
    ...shadows.sm,
    zIndex: 2,
  },

  healthStatusText: {
    color: colors.text.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    marginLeft: spacing.sm,
    fontFamily: typography.fontFamily.primary,
  },

  // Decoraciones del hero
  heroDecoration: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: '100%',
    height: '100%',
  },

  decorativeCircle1: {
    position: 'absolute',
    top: scale(-30),
    right: scale(-30),
    width: scale(120),
    height: scale(120),
    borderRadius: scale(60),
    backgroundColor: 'rgba(160, 230, 126, 0.1)',
  },

  decorativeCircle2: {
    position: 'absolute',
    bottom: scale(-20),
    right: scale(20),
    width: scale(60),
    height: scale(60),
    borderRadius: scale(30),
    backgroundColor: 'rgba(160, 230, 126, 0.05)',
  },

  // Estadísticas mejoradas
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },

  statCard: {
    flex: 1,
    backgroundColor: colors.primary.medium,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.primary.light,
    ...shadows.sm,
  },

  statCardTablet: {
    padding: spacing.lg,
  },

  statIconContainer: {
    width: scale(44),
    height: scale(44),
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(160, 230, 126, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },

  statLabel: {
    fontSize: typography.fontSize.xs,
    color: colors.text.secondary,
    marginTop: spacing.xs,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
    fontWeight: typography.fontWeight.medium,
  },

  statValue: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: colors.text.primary,
    marginTop: spacing.xs,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },

  statValueTablet: {
    fontSize: typography.fontSize.lg,
  },

  statAccent: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: scale(3),
    backgroundColor: colors.primary.green,
  },

  // Secciones mejoradas
  infoSection: {
    backgroundColor: colors.primary.medium,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.primary.light,
    ...shadows.sm,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },

  sectionTitle: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: colors.text.primary,
    marginBottom: spacing.md,
    fontFamily: typography.fontFamily.primary,
  },

  sectionTitleTablet: {
    fontSize: typography.fontSize.lg,
  },

  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },

  infoLabel: {
    fontSize: typography.fontSize.sm,
    color: colors.text.secondary,
    marginLeft: spacing.sm,
    marginRight: spacing.sm,
    fontWeight: typography.fontWeight.medium,
    fontFamily: typography.fontFamily.primary,
  },

  infoValue: {
    fontSize: typography.fontSize.sm,
    color: colors.text.primary,
    flex: 1,
    fontFamily: typography.fontFamily.primary,
  },

  // Sección de salud mejorada
  healthSection: {
    backgroundColor: colors.primary.medium,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.primary.light,
    ...shadows.sm,
  },

  healthTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },

  healthTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.status.error,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.lg,
  },

  healthTagWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.status.warning,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.lg,
    flex: 1,
  },

  healthTagText: {
    color: colors.text.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.medium,
    marginLeft: spacing.xs,
    fontFamily: typography.fontFamily.primary,
  },

  healthTagSuperscript: {
    color: colors.text.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    marginLeft: spacing.xs,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.xs,
    minWidth: scale(20),
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },

  // Footer mejorado
  footer: {
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.primary.light,
  },

  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },

  viewMoreButton: {
    flex: 3, // Mantener el botón "Ver más" más ancho
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary.dark,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.base,
    ...shadows.sm,
  },

  viewMoreButtonText: {
    color: colors.text.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    marginLeft: spacing.xs,
    fontFamily: typography.fontFamily.primary,
  },

  reportButton: {
    flex: 1, // Mantener el botón "Reportar" más pequeño
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.status.error,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.base,
    ...shadows.sm,
  },

  reportButtonText: {
    color: colors.text.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.medium,
    marginLeft: spacing.xs,
    fontFamily: typography.fontFamily.primary,
  },

  codeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.light,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.base,
    borderWidth: 1,
    borderColor: colors.primary.green,
  },

  codeTagText: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.medium,
    color: colors.text.primary,
    marginLeft: spacing.xs,
    fontFamily: typography.fontFamily.primary,
  },
});