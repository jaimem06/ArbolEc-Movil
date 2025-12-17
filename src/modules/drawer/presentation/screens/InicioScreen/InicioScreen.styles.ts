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
  },
  speciesTitle: {
    fontSize: isTablet ? 20 : 18,
    fontWeight: '700',
  },
  speciesCard: {
    backgroundColor: colors.background.input,
    borderRadius: borderRadius.sm,
    overflow: 'hidden',
    ...shadows.md,
  },
  speciesItem: {
    padding: spacing.lg,
  },
  speciesItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#f5f5f5',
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
    gap: spacing.sm,
  },
  speciesRank: {
    width: isTablet ? 36 : 32,
    height: isTablet ? 36 : 32,
    borderRadius: borderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.sm,
  },
  speciesRankText: {
    color: colors.text.white,
    fontWeight: '800',
    fontSize: isTablet ? 16 : 14,
  },
  speciesName: {
    flex: 1,
    color: colors.text.dark,
    fontWeight: '700',
    fontSize: isTablet ? 17 : 15,
    letterSpacing: -0.3,
  },
  speciesCount: {
    fontWeight: '800',
    color: colors.primary.dark,
    fontSize: isTablet ? 15 : 13,
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: '#f5f5f5',
    borderRadius: borderRadius.sm,
    width: '100%',
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    borderRadius: borderRadius.sm,
  },
});
