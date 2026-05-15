import { Dimensions, Platform, StyleSheet } from 'react-native';

import { colors, typography } from '@styles/theme';
import { scale } from '@styles/utils';

const { width } = Dimensions.get('window');
const isTabletWidth = width >= 600;

const boundedScale = (size: number, max = size * 1.18): number =>
  Math.min(scale(size), max);

const selectorMaxWidth = isTabletWidth ? boundedScale(430, 460) : undefined;
const modalMaxWidth = isTabletWidth ? boundedScale(520, 560) : undefined;

export const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: Platform.select({
      ios: boundedScale(88, 96),
      android: boundedScale(84, 92),
      default: boundedScale(84, 92),
    }),
    left: boundedScale(12, 16),
    right: boundedScale(12, 16),
    zIndex: 35,
    alignItems: 'center',
  },
  selectorRow: {
    width: '100%',
    maxWidth: selectorMaxWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: boundedScale(4, 6),
  },
  chip: {
    flex: 1,
    minWidth: 0,
    minHeight: boundedScale(34, 38),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: boundedScale(3, 5),
    paddingHorizontal: boundedScale(8, 10),
    paddingVertical: boundedScale(6, 7),
    borderRadius: boundedScale(8, 10),
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.28)',
    backgroundColor: colors.secondary.darkOverlay,
  },
  chipDisabled: {
    opacity: 0.65,
  },
  chipText: {
    flexShrink: 1,
    minWidth: 0,
    color: colors.text.primary,
    fontFamily: typography.fontFamily.primary,
    fontSize: boundedScale(12, 14),
    fontWeight: typography.fontWeight.semibold,
    textAlign: 'center',
  },
  offlineChip: {
    width: '100%',
    maxWidth: selectorMaxWidth,
    marginTop: boundedScale(6, 8),
    minHeight: boundedScale(34, 38),
    flexDirection: 'row',
    alignItems: 'center',
    gap: boundedScale(6, 8),
    paddingHorizontal: boundedScale(10, 12),
    paddingVertical: boundedScale(6, 8),
    borderRadius: boundedScale(8, 10),
    borderWidth: 1,
    borderColor: 'rgba(255, 209, 102, 0.45)',
    backgroundColor: 'rgba(45, 51, 31, 0.9)',
  },
  offlineText: {
    flex: 1,
    minWidth: 0,
    color: '#FFE7A1',
    fontFamily: typography.fontFamily.primary,
    fontSize: boundedScale(12, 14),
    fontWeight: typography.fontWeight.medium,
    lineHeight: boundedScale(16, 18),
  },
  retryButton: {
    minHeight: boundedScale(30, 34),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: boundedScale(3, 4),
    paddingHorizontal: boundedScale(8, 10),
    paddingVertical: boundedScale(4, 5),
    borderRadius: boundedScale(6, 8),
    backgroundColor: '#FFD166',
  },
  retryButtonDisabled: {
    opacity: 0.65,
  },
  retryButtonText: {
    color: '#203013',
    fontFamily: typography.fontFamily.primary,
    fontSize: boundedScale(12, 14),
    fontWeight: typography.fontWeight.bold,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  modalContent: {
    width: '100%',
    maxWidth: modalMaxWidth,
    alignSelf: 'center',
    maxHeight: '68%',
    paddingTop: boundedScale(16, 20),
    paddingHorizontal: boundedScale(16, 20),
    paddingBottom: boundedScale(24, 30),
    borderTopLeftRadius: boundedScale(10, 14),
    borderTopRightRadius: boundedScale(10, 14),
    backgroundColor: colors.background.dark,
  },
  modalTitle: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.primary,
    fontSize: boundedScale(16, 18),
    fontWeight: typography.fontWeight.bold,
    marginBottom: boundedScale(12, 14),
  },
  list: {
    width: '100%',
  },
  listContent: {
    gap: boundedScale(6, 8),
  },
  listItem: {
    minHeight: boundedScale(46, 54),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: boundedScale(10, 12),
    paddingHorizontal: boundedScale(12, 14),
    paddingVertical: boundedScale(8, 10),
    borderRadius: boundedScale(8, 10),
    borderWidth: 1,
    borderColor: colors.border.light,
    backgroundColor: colors.primary.dark,
  },
  listItemSelected: {
    borderColor: 'rgba(160, 230, 126, 0.65)',
    backgroundColor: colors.primary.medium,
  },
  listItemTextGroup: {
    flex: 1,
    minWidth: 0,
  },
  listItemTitle: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.primary,
    fontSize: boundedScale(14, 16),
    fontWeight: typography.fontWeight.semibold,
  },
  listItemSubtitle: {
    marginTop: boundedScale(2, 3),
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.primary,
    fontSize: boundedScale(12, 14),
  },
  emptyText: {
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.primary,
    fontSize: boundedScale(14, 16),
    paddingVertical: boundedScale(24, 30),
    textAlign: 'center',
  },
});
