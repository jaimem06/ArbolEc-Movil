import { StyleSheet } from 'react-native';
import { colors, spacing, borderRadius } from '@styles/theme';

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
  },
  loadingContainer: {
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  loadingText: {
    fontSize: 14,
    color: colors.text.medium,
  },
  chartCard: {
    backgroundColor: `${colors.primary.dark}CC`, // 80% opacity
    borderRadius: borderRadius.xl,
    padding: spacing.md,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 }
  },
  chartCardTablet: {
    padding: spacing.xl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.xs,
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text.white,
    letterSpacing: 0.5,
  },
  chartTitleTablet: {
    fontSize: 28,
  },
  totalBadge: {
    backgroundColor: 'rgba(160, 230, 126, 0.2)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  totalBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary.green,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  contentCol: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  chartWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendContainer: {
    flex: 1,
    marginLeft: spacing.lg,
    justifyContent: 'center',
  },
  legendContainerCol: {
    width: '100%',
    marginLeft: 0,
    marginTop: spacing.md,
  },
  summaryStats: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  summaryItem: {
    alignItems: 'flex-start',
  },
  summaryLabel: {
    fontSize: 10,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  summaryLabelTablet: {
    fontSize: 14,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '300',
    color: colors.text.white,
  },
  summaryValueTablet: {
    fontSize: 30,
  },
  separator: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginBottom: spacing.md,
    width: '100%',
  },
  segmentsList: {
    gap: spacing.md,
  },
  segmentsListGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
  segmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  segmentItemGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '48%', // 2 columns with gap
    marginBottom: spacing.xs,
  },
  segmentLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    overflow: 'hidden', // prevent spill
  },
  // ...
  segmentRight: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  segmentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: spacing.sm,
  },
  segmentDotLarge: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: spacing.sm,
  },
  segmentLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.text.secondary,
    flexShrink: 1,
  },
  segmentLabelTablet: {
    fontSize: 18,
  },
  segmentLabelLarge: {
    fontSize: 14,
  },
  segmentLabelLargeTablet: {
    fontSize: 20,
  },
  segmentValue: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.white,
  },
  segmentValueTablet: {
    fontSize: 20,
    minWidth: 60,
  },
  segmentPercent: {
    fontSize: 11,
    fontWeight: '400',
    color: colors.text.tertiary,
  },
  segmentPercentTablet: {
    fontSize: 16,
  },
});

export default styles;
