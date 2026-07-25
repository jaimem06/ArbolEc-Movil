import { StyleSheet } from 'react-native';

import { colors, typography } from '@styles/theme';
import {
  boundedScaleForWidth,
  getPublicMapSelectorMetrics,
} from '@modules/map/presentation/utils/publicMapControlsLayout';

export const createResponsiveStyles = (width: number) => {
  const metrics = getPublicMapSelectorMetrics(width);
  const boundedScale = (size: number, max = size * 1.18): number =>
    boundedScaleForWidth(size, width, max);

  return {
    container: {
      top: metrics.top,
      left: metrics.horizontalInset,
      right: metrics.horizontalInset,
    },
    selectorRow: {
      maxWidth: metrics.selectorMaxWidth,
      gap: metrics.isTablet ? boundedScale(8, 10) : boundedScale(4, 6),
    },
    chip: {
      minHeight: metrics.rowMinHeight,
      gap: metrics.isTablet ? boundedScale(5, 7) : boundedScale(3, 5),
      paddingHorizontal: metrics.isTablet ? boundedScale(12, 16) : boundedScale(8, 10),
      paddingVertical: metrics.isTablet ? boundedScale(8, 10) : boundedScale(6, 7),
      borderRadius: metrics.isTablet ? boundedScale(10, 12) : boundedScale(8, 10),
    },
    chipText: {
      fontSize: metrics.isTablet ? boundedScale(14, 16) : boundedScale(12, 14),
    },
    offlineChip: {
      maxWidth: metrics.selectorMaxWidth,
      marginTop: metrics.offlineMarginTop,
      minHeight: metrics.offlineMinHeight,
      gap: metrics.isTablet ? boundedScale(8, 10) : boundedScale(6, 8),
      paddingHorizontal: metrics.isTablet ? boundedScale(12, 16) : boundedScale(10, 12),
      paddingVertical: metrics.isTablet ? boundedScale(8, 10) : boundedScale(6, 8),
      borderRadius: metrics.isTablet ? boundedScale(10, 12) : boundedScale(8, 10),
    },
    offlineText: {
      fontSize: metrics.isTablet ? boundedScale(14, 16) : boundedScale(12, 14),
      lineHeight: metrics.isTablet ? boundedScale(18, 20) : boundedScale(16, 18),
    },
    retryButton: {
      minHeight: metrics.isTablet ? boundedScale(34, 38) : boundedScale(30, 34),
      gap: metrics.isTablet ? boundedScale(4, 5) : boundedScale(3, 4),
      paddingHorizontal: metrics.isTablet ? boundedScale(10, 12) : boundedScale(8, 10),
      paddingVertical: metrics.isTablet ? boundedScale(5, 6) : boundedScale(4, 5),
      borderRadius: metrics.isTablet ? boundedScale(8, 10) : boundedScale(6, 8),
    },
    retryButtonText: {
      fontSize: metrics.isTablet ? boundedScale(13, 15) : boundedScale(12, 14),
    },
    modalContent: {
      maxWidth: metrics.isTablet ? Math.min(width - metrics.horizontalInset * 2, 640) : undefined,
      paddingTop: metrics.isTablet ? boundedScale(20, 24) : boundedScale(16, 20),
      paddingHorizontal: metrics.isTablet ? boundedScale(20, 24) : boundedScale(16, 20),
      paddingBottom: metrics.isTablet ? boundedScale(28, 34) : boundedScale(24, 30),
      borderTopLeftRadius: metrics.isTablet ? boundedScale(14, 16) : boundedScale(10, 14),
      borderTopRightRadius: metrics.isTablet ? boundedScale(14, 16) : boundedScale(10, 14),
    },
    modalTitle: {
      fontSize: metrics.isTablet ? boundedScale(18, 20) : boundedScale(16, 18),
      marginBottom: metrics.isTablet ? boundedScale(14, 16) : boundedScale(12, 14),
    },
    listContent: {
      gap: metrics.isTablet ? boundedScale(8, 10) : boundedScale(6, 8),
    },
    listItem: {
      minHeight: metrics.isTablet ? boundedScale(54, 60) : boundedScale(46, 54),
      gap: metrics.isTablet ? boundedScale(12, 14) : boundedScale(10, 12),
      paddingHorizontal: metrics.isTablet ? boundedScale(14, 18) : boundedScale(12, 14),
      paddingVertical: metrics.isTablet ? boundedScale(10, 12) : boundedScale(8, 10),
      borderRadius: metrics.isTablet ? boundedScale(10, 12) : boundedScale(8, 10),
    },
    listItemTitle: {
      fontSize: metrics.isTablet ? boundedScale(16, 18) : boundedScale(14, 16),
    },
    listItemSubtitle: {
      marginTop: metrics.isTablet ? boundedScale(3, 4) : boundedScale(2, 3),
      fontSize: metrics.isTablet ? boundedScale(14, 16) : boundedScale(12, 14),
    },
    emptyText: {
      fontSize: metrics.isTablet ? boundedScale(16, 18) : boundedScale(14, 16),
      paddingVertical: metrics.isTablet ? boundedScale(30, 36) : boundedScale(24, 30),
    },
  };
};

export const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    zIndex: 35,
    alignItems: 'center',
  },
  selectorRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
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
    fontWeight: typography.fontWeight.semibold,
    textAlign: 'center',
  },
  offlineChip: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 209, 102, 0.45)',
    backgroundColor: 'rgba(45, 51, 31, 0.9)',
  },
  offlineText: {
    flex: 1,
    minWidth: 0,
    color: '#FFE7A1',
    fontFamily: typography.fontFamily.primary,
    fontWeight: typography.fontWeight.medium,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFD166',
  },
  retryButtonDisabled: {
    opacity: 0.65,
  },
  retryButtonText: {
    color: '#203013',
    fontFamily: typography.fontFamily.primary,
    fontWeight: typography.fontWeight.bold,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  modalContent: {
    width: '100%',
    alignSelf: 'center',
    maxHeight: '68%',
    backgroundColor: colors.background.dark,
  },
  modalTitle: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.primary,
    fontWeight: typography.fontWeight.bold,
  },
  list: {
    width: '100%',
  },
  listContent: {
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    fontWeight: typography.fontWeight.semibold,
  },
  listItemSubtitle: {
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.primary,
  },
  emptyText: {
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },
});
