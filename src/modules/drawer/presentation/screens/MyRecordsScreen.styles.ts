import { StyleSheet } from 'react-native';
import { colors, spacing, globalTextStyles, borderRadius, shadows, typography } from '@styles/theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: 100,
  },
  listContentTablet: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
});

export const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
    ...shadows.sm,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  cardTablet: {
    width: '100%',
    maxWidth: '95%',
    alignSelf: 'center',
    marginBottom: spacing.lg,
    borderRadius: borderRadius.lg,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.md,
  },
  cardHeaderTablet: {
    padding: spacing.md,
  },
  speciesText: {
    fontSize: typography.fontSize.lg,
    fontWeight: '700' as const,
    color: colors.primary.dark,
    marginBottom: 2,
  },
  speciesTextTablet: {
    fontSize: typography.fontSize.sm,
    marginBottom: 4,
  },
  commonNameText: {
    fontSize: typography.fontSize.base,
    color: colors.text.dark,
    fontWeight: '500' as const,
    marginBottom: 4,
  },
  commonNameTextTablet: {
    fontSize: typography.fontSize.sm,
    marginBottom: 6,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  locationText: {
    fontSize: typography.fontSize.sm,
    color: colors.text.medium,
  },
  locationTextTablet: {
    fontSize: typography.fontSize.sm,
  },
  deleteButton: {
    padding: 4,
    marginBottom: 4,
  },
  deleteButtonTablet: {
    padding: 8,
  },
  footerSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    paddingTop: 0,
  },
  footerSummaryTablet: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  dateText: {
    fontSize: typography.fontSize.xs,
    color: colors.text.medium,
  },
  dateTextTablet: {
    fontSize: typography.fontSize.xs,
  },
  statusBadge: {
    backgroundColor: 'rgba(255, 152, 0, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 152, 0, 0.3)',
  },
  statusBadgeTablet: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: typography.fontSize.xs,
    color: '#E65100',
    fontWeight: '700' as const,
  },
  statusTextTablet: {
    fontSize: typography.fontSize.xs,
  },
});

export const expandedStyles = StyleSheet.create({
  expandedContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: colors.primary.white,
    borderTopWidth: 1,
    borderTopColor: colors.primary.light,
    paddingTop: spacing.md,
  },
  expandedContentTablet: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    paddingTop: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    gap: spacing.xs,
    width: '100%',
    backgroundColor: colors.primary.green,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 1,
    borderRadius: borderRadius.sm,
  },
  sectionHeaderTablet: {
    marginBottom: spacing.xs,
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  sectionTitle: {
    fontSize: typography.fontSize.base,
    fontWeight: '700' as const,
    color: colors.text.dark,
    flex: 1,
  },
  sectionTitleTablet: {
    fontSize: typography.fontSize.sm,
    fontWeight: '300' as const,
  },
  localPhoto: {
    width: '100%',
    height: 180,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.primary.light,
    backgroundColor: colors.secondary.lightOverlay,
  },
  localPhotoTablet: {
    height: 260,
  },
  detailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  detailGridTablet: {
    gap: spacing.md,
  },
  detailRow: {
    backgroundColor: colors.secondary.lightOverlay,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 1,
    gap: spacing.xs,
    minHeight: 50,
  },
  detailRowTablet: {
    minHeight: 58,
    paddingVertical: spacing.xs + 1,
  },
  detailLabel: {
    ...globalTextStyles.bodySmall,
    color: colors.text.medium,
    fontWeight: '700' as const,
    textTransform: 'uppercase',
  },
  detailLabelTablet: {
    fontSize: 16,
  },
  detailValue: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.dark,
    fontWeight: '600' as const,
    textAlign: 'left',
  },
  detailValueTablet: {
    fontSize: 22,
    lineHeight: 24,
  },
  divider: {
    height: 1,
    backgroundColor: colors.primary.light,
    marginVertical: spacing.md,
  },
  dividerTablet: {
    marginVertical: spacing.sm,
  },
  footerExpanded: {
    marginTop: spacing.lg,
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  footerExpandedTablet: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
});

export const emptyStateStyles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  containerTablet: {
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  mainCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.62)',
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
  },
  mainCardTablet: {
    maxWidth: '100%',
    padding: spacing.xs,
    borderRadius: 20,
  },
  illustrationContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(30, 59, 79, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  illustrationContainerTablet: {
    width: 160,
    height: 160,
    borderRadius: 80,
    marginTop: spacing.lg,
  },
  illustrationInner: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(30, 59, 79, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  illustrationInnerTablet: {
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  title: {
    fontSize: typography.fontSize.xl,
    fontWeight: '700' as const,
    color: colors.primary.dark,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  titleTablet: {
    fontSize: typography.fontSize.lg,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: typography.fontSize.base,
    color: colors.text.medium,
    textAlign: 'center',
    marginBottom: spacing.xl,
    lineHeight: 22,
    maxWidth: 300,
  },
  subtitleTablet: {
    fontSize: typography.fontSize.xs,
    lineHeight: 26,
    maxWidth: '80%',
    marginBottom: spacing.md,
  },
  featuresCard: {
    backgroundColor: 'rgba(30, 59, 79, 0.08)',
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    width: '100%',
    marginBottom: spacing.xl,
  },
  featuresCardTablet: {
    maxWidth: '90%',
    padding: spacing.xl,
    marginBottom: spacing.md,
  },
  featuresTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600' as const,
    color: colors.primary.dark,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  featuresTitleTablet: {
    fontSize: typography.fontSize.sm,
    marginBottom: spacing.lg,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  featureItemTablet: {
    marginBottom: spacing.lg,
    gap: spacing.lg,
  },
  featureIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(160, 230, 126, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  featureIconContainerTablet: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  featureTextContainer: {
    flex: 1,
  },
  featureTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600' as const,
    color: colors.primary.dark,
    marginBottom: 2,
  },
  featureTitleTablet: {
    fontSize: typography.fontSize.sm,
    marginBottom: 4,
  },
  featureDescription: {
    fontSize: typography.fontSize.xs,
    color: colors.text.medium,
  },
  featureDescriptionTablet: {
    fontSize: typography.fontSize.xs,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary.dark,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.md,
    gap: spacing.sm,
    ...shadows.sm,
    marginBottom: spacing.lg,
  },
  createButtonTablet: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing['5xl'],
    borderRadius: borderRadius.lg,
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  createButtonText: {
    color: colors.primary.green,
    fontWeight: '700' as const,
    fontSize: typography.fontSize.base,
  },
  createButtonTextTablet: {
    fontSize: typography.fontSize.sm,
  },
  tipContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    opacity: 0.7,
  },
  tipContainerTablet: {
    gap: spacing.sm,
    paddingBottom: spacing.lg,
  },
  tipText: {
    fontSize: typography.fontSize.xs,
    color: colors.primary.dark,
    fontStyle: 'italic',
  },
  tipTextTablet: {
    fontSize: typography.fontSize.xs,
  },
});

export const headerStyles = StyleSheet.create({
  statsContainer: {
    backgroundColor: colors.primary.white,
    marginHorizontal: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    ...shadows.sm,
  },
  statsContainerTablet: {
    marginHorizontal: spacing.xl,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    maxWidth: '95%',
    alignSelf: 'center',
    width: '100%',
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  syncLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: '500' as const,
    color: colors.primary.dark,
  },
  syncLabelTablet: {
    fontSize: typography.fontSize.base,
  },
  statsRow: {
    flexDirection: 'row',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    backgroundColor: 'rgba(0,0,0,0.1)',
    marginHorizontal: spacing.md,
  },
  statValue: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: '700' as const,
    color: colors.primary.dark,
  },
  statValueTablet: {
    fontSize: typography.fontSize['3xl'],
  },
  statLabel: {
    fontSize: typography.fontSize.xs,
    color: colors.text.medium,
    marginTop: 2,
  },
  statLabelTablet: {
    fontSize: typography.fontSize.xs,
    marginTop: 4,
  },
});

export const syncSettingsStyles = StyleSheet.create({
  container: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  containerTablet: {
    marginHorizontal: spacing.xl,
    maxWidth: '95%',
    alignSelf: 'center',
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  textContainer: {
    flex: 1,
    marginRight: spacing.md,
  },
  label: {
    fontSize: typography.fontSize.sm,
    fontWeight: '500' as const,
    color: colors.primary.dark,
  },
  labelTablet: {
    fontSize: typography.fontSize.base,
  },
  description: {
    fontSize: typography.fontSize.xs,
    color: colors.text.medium,
    marginTop: 2,
  },
  descriptionTablet: {
    fontSize: typography.fontSize.sm,
  },
});

