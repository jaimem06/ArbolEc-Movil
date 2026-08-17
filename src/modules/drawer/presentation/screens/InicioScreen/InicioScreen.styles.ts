import { StyleSheet } from 'react-native';
import { colors, spacing, borderRadius, shadows } from '@styles/theme';

export const createStyles = (isTablet: boolean) => StyleSheet.create({
  // Header Styles
  headerContainer: {
    backgroundColor: colors.primary.dark,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  menuButton: {
    padding: spacing.sm,
    borderRadius: borderRadius.sm,
    backgroundColor: `${colors.primary.green}20`,
    ...shadows.sm,
  },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTitle: {
    fontSize: isTablet ? 22 : 18,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  headerSpacer: {
    width: 40,
  },

  // Scroll View
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xl * 2,
    flexGrow: 1,
  },

  // Loading State
  loadingContainer: {
    height: 400,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: spacing.md,
    color: colors.text.medium,
  },

  // Stats Grid
  statsContainer: {
    marginBottom: spacing.xl,
  },
  donutChartsRow: {
    flexDirection: isTablet ? 'row' : 'column',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.lg,
    marginBottom: spacing.lg,
  },
  donutChartWrapper: {
    flex: isTablet ? 1 : undefined,
    width: isTablet ? undefined : '100%',
    alignItems: 'center',
  },
  summaryStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  summaryStatCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.lg,
    padding: isTablet ? spacing.lg : spacing.md,
    ...shadows.md,
  },
  summaryIconContainer: {
    padding: isTablet ? spacing.md : spacing.sm,
    borderRadius: borderRadius.full,
    marginRight: spacing.md,
  },
  summaryTextContainer: {
    flex: 1,
  },
  summaryValue: {
    fontSize: isTablet ? 26 : 22,
    fontWeight: '800',
    color: colors.primary.dark,
    letterSpacing: -0.5,
  },
  summaryLabel: {
    fontSize: isTablet ? 12 : 10,
    fontWeight: '600',
    color: colors.text.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginTop: 2,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: isTablet ? spacing.sm : spacing.xs,
  },
  statCard: {
    width: isTablet ? '31.5%' : '30.5%',
    minWidth: isTablet ? 110 : 90,
    paddingVertical: isTablet ? spacing.sm : spacing.xs,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    borderRadius: borderRadius.sm,
    backgroundColor: colors.background.input,
    ...shadows.md,
  },
  statIconContainer: {
    padding: isTablet ? spacing.sm : spacing.xs,
    borderRadius: borderRadius.full,
    marginBottom: isTablet ? spacing.xs : 2,
  },
  statValue: {
    color: colors.text.dark,
    marginBottom: 2,
    fontSize: isTablet ? 20 : 18,
    lineHeight: isTablet ? 26 : 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statTitle: {
    textAlign: 'center',
    fontSize: isTablet ? 10 : 9,
    color: colors.text.medium,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },

  // Map Section
  mapSection: {
    marginBottom: spacing.xl,
  },
  tenantSelectorSection: {
    marginBottom: spacing.lg,
  },
  mapHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  mapTitle: {
    fontSize: isTablet ? 20 : 18,
    fontWeight: '700',
  },
  styleSelector: {
    flexDirection: 'row',
    backgroundColor: `${colors.primary.dark}15`,
    borderRadius: borderRadius.md,
    padding: 3,
    ...shadows.sm,
  },
  styleButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
  },
  styleButtonActive: {
    backgroundColor: colors.primary.green,
    ...shadows.sm,
  },
  styleButtonText: {
    fontSize: isTablet ? 11 : 10,
    fontWeight: '600',
  },
  styleButtonTextActive: {
    color: colors.text.white,
    fontWeight: '700',
  },
  styleButtonTextInactive: {
    color: colors.text.medium,
  },

  // Map Container
  mapContainer: {
    height: isTablet ? 580 : 420,
    borderRadius: borderRadius.sm,
    overflow: 'hidden',
    backgroundColor: colors.background.dark,
    position: 'relative',
    ...shadows.lg,
  },
  mapOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  mapActivateButton: {
    backgroundColor: colors.primary.dark,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    ...shadows.lg,
  },
  mapActivateText: {
    color: colors.text.primary,
    fontWeight: '700',
    fontSize: isTablet ? 14 : 12,
    letterSpacing: 0.5,
  },
  mapCloseButton: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    backgroundColor: colors.primary.dark,
    padding: spacing.sm,
    borderRadius: borderRadius.full,
    zIndex: 20,
    ...shadows.md,
  },

  // Species Section
  speciesSection: {
    marginBottom: spacing.xl,
  },
  speciesHeader: {
    marginBottom: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: 'flex-start',
  },
  speciesTitle: {
    fontSize: isTablet ? 20 : 18,
    fontWeight: '700',
  },
  speciesCard: {
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.md,
  },
  speciesItem: {
    paddingVertical: spacing.md,
  },
  speciesItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.08)',
  },
  speciesItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  speciesItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  speciesRank: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  speciesRankText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary.white,
  },
  speciesName: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary.dark,
    flex: 1,
  },
  speciesCount: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary.dark,
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: 'rgba(0,0,0,0.08)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    borderRadius: 3,
  },
});

export const lightStyles = StyleSheet.create({
  headerContainer: {
    backgroundColor: colors.primary.dark,
    borderBottomLeftRadius: borderRadius.xl,
    borderBottomRightRadius: borderRadius.xl,
    ...shadows.lg,
  },
  menuButton: {
    padding: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: borderRadius.base,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.primary.white,
    marginLeft: spacing.sm,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    margin: spacing.lg,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: 16,
    fontWeight: '500',
    color: colors.primary.dark,
  },
  statCard: {
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    alignItems: 'center',
    ...shadows.md,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary.dark,
    marginTop: spacing.xs,
  },
  statTitle: {
    fontSize: 9,
    fontWeight: '500',
    color: colors.text.medium,
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  mapHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  mapHeaderFullscreen: {
    marginBottom: 0,
    paddingHorizontal: 0,
    width: '100%',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary.white,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: colors.text.secondary,
    marginTop: 2,
    fontWeight: '400',
  },
  sectionTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: `${colors.primary.dark}CC`, // 80% opacity
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 }
  },
  tenantFilterCard: {
    backgroundColor: `${colors.primary.dark}CC`,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.lg,
    ...shadows.md,
  },
  tenantFilterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  tenantFilterTitle: {
    color: colors.primary.white,
    fontSize: 16,
    fontWeight: '700',
  },
  tenantFilterSubtitle: {
    color: colors.text.secondary,
    fontSize: 12,
  },
  tenantBadge: {
    backgroundColor: `${colors.primary.green}33`,
    borderColor: `${colors.primary.green}66`,
    borderWidth: 1,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  tenantBadgeText: {
    color: colors.primary.white,
    fontSize: 11,
    fontWeight: '700',
  },
  selectorRow: {
    gap: spacing.xs,
  },
  selectorChip: {
    backgroundColor: `${colors.primary.white}E6`,
    borderRadius: borderRadius.base,
    borderWidth: 1,
    borderColor: `${colors.primary.dark}55`,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  selectorChipDisabled: {
    opacity: 0.55,
  },
  selectorChipLabel: {
    color: colors.primary.dark,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 2,
  },
  selectorChipValue: {
    color: colors.primary.dark,
    fontSize: 13,
    fontWeight: '600',
  },
  offlineHint: {
    marginTop: spacing.xs,
    color: colors.status.warning,
    fontSize: 11,
    fontWeight: '600',
  },
  selectorModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  selectorModalCard: {
    backgroundColor: colors.background.card,
    borderRadius: borderRadius.lg,
    maxHeight: '70%',
    overflow: 'hidden',
    ...shadows.lg,
  },
  selectorModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: `${colors.text.secondary}33`,
  },
  selectorModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary.dark,
  },
  selectorOption: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: `${colors.text.secondary}22`,
  },
  selectorOptionActive: {
    backgroundColor: `${colors.primary.green}1F`,
  },
  selectorOptionText: {
    fontSize: 14,
    color: colors.primary.dark,
    fontWeight: '500',
  },
  selectorOptionTextActive: {
    color: colors.primary.dark,
    fontWeight: '700',
  },

  styleSelector: {
    flexDirection: 'row',
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.base,
    padding: spacing.xs,
    ...shadows.sm,
  },
  styleSelectorFullscreen: {
    backgroundColor: `${colors.primary.white}E6`,
    flex: 1,
    marginRight: spacing.sm,
  },
  styleButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.sm,
  },
  styleButtonActive: {
    backgroundColor: colors.primary.dark,
  },
  styleButtonText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.text.medium,
  },
  styleButtonTextActive: {
    color: colors.primary.white,
  },
  mapContainerShadow: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    ...shadows.lg,
  },
  mapOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(30, 59, 79, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mapActivateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.dark,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.lg,
    gap: spacing.sm,
    ...shadows.md,
  },
  mapActivateText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary.white,
  },
  mapCloseButton: {
    backgroundColor: `${colors.primary.dark}E6`,
    borderRadius: borderRadius.full,
    padding: spacing.sm,
    ...shadows.md,
  },
  mapCloseButtonFullscreen: {
    backgroundColor: `${colors.primary.dark}E6`,
    borderRadius: borderRadius.full,
    padding: spacing.sm,
    ...shadows.md,
  },
  mapFullscreenModal: {
    flex: 1,
    backgroundColor: colors.background.dark,
  },
  mapFullscreenContainer: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: colors.background.dark,
  },
  mapFullscreenTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    zIndex: 40,
  },
  speciesHeader: {
    marginBottom: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: 'flex-start',
  },
  speciesCard: {
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.md,
  },
  speciesItem: {
    paddingVertical: spacing.md,
  },
  speciesItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.08)',
  },
  speciesItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  speciesItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  speciesRank: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  speciesRankText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary.white,
  },
  speciesName: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary.dark,
    flex: 1,
  },
  speciesCount: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary.dark,
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: 'rgba(0,0,0,0.08)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    borderRadius: 3,
  },
  // Modo prueba: botón "Actualizar datos de campo" + overlay de progreso de la re-preparación.
  fieldRefreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary.green,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.lg,
    ...shadows.md,
  },
  fieldRefreshButtonDisabled: {
    opacity: 0.6,
  },
  fieldRefreshText: {
    color: colors.primary.white,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  fieldProgressOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  fieldProgressCard: {
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.lg,
  },
  fieldProgressClose: {
    alignSelf: 'flex-end',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.base,
    backgroundColor: colors.primary.dark,
  },
  fieldProgressCloseText: {
    color: colors.primary.white,
    fontWeight: '700',
    fontSize: 13,
  },
});

export const createLightStyles = (isTablet: boolean) => StyleSheet.create({
  statCard: {
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.md,
    padding: isTablet ? spacing.md : spacing.sm,
    alignItems: 'center',
    ...shadows.md,
  },
  statValue: {
    fontSize: isTablet ? 22 : 16,
    fontWeight: '700',
    color: colors.primary.dark,
    marginTop: spacing.xs,
  },
  statTitle: {
    fontSize: isTablet ? 11 : 9,
    fontWeight: '500',
    color: colors.text.medium,
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: isTablet ? 0.5 : 0.3,
  },
});
