import { Platform } from 'react-native';

export const PUBLIC_MAP_TABLET_BREAKPOINT = 600;

const BASE_WIDTH = 375;

export const scaleForWidth = (size: number, width: number): number =>
  (width / BASE_WIDTH) * size;

export const boundedScaleForWidth = (
  size: number,
  width: number,
  max = size * 1.18,
): number => Math.min(scaleForWidth(size, width), max);

export const isPublicMapTabletWidth = (width: number): boolean =>
  width >= PUBLIC_MAP_TABLET_BREAKPOINT;

export const getPublicMapSelectorMetrics = (width: number) => {
  const isTablet = isPublicMapTabletWidth(width);
  const boundedScale = (size: number, max = size * 1.18) =>
    boundedScaleForWidth(size, width, max);
  const horizontalInset = isTablet
    ? boundedScale(24, 32)
    : boundedScale(12, 16);
  const selectorMaxWidth = isTablet
    ? Math.min(width - horizontalInset * 2, width >= 900 ? 760 : 680)
    : undefined;
  const top = Platform.select({
    ios: isTablet ? boundedScale(104, 116) : boundedScale(88, 96),
    android: isTablet ? boundedScale(100, 112) : boundedScale(84, 92),
    default: isTablet ? boundedScale(100, 112) : boundedScale(84, 92),
  }) as number;
  const rowMinHeight = isTablet
    ? boundedScale(42, 48)
    : boundedScale(34, 38);
  const offlineMinHeight = isTablet
    ? boundedScale(42, 48)
    : boundedScale(34, 38);
  const offlineMarginTop = isTablet
    ? boundedScale(8, 12)
    : boundedScale(6, 8);

  return {
    isTablet,
    top,
    horizontalInset,
    selectorMaxWidth,
    rowMinHeight,
    offlineMinHeight,
    offlineMarginTop,
  };
};

export const getPublicTreeCountTop = (width: number): number => {
  const metrics = getPublicMapSelectorMetrics(width);
  const boundedScale = (size: number, max = size * 1.18) =>
    boundedScaleForWidth(size, width, max);
  const preferredTop = metrics.isTablet
    ? boundedScale(44, 52)
    : boundedScale(36, 42);
  const estimatedCountHeight = metrics.isTablet
    ? boundedScale(40, 46)
    : boundedScale(32, 36);
  const minimumGap = metrics.isTablet
    ? boundedScale(14, 18)
    : boundedScale(10, 12);

  return Math.min(preferredTop, metrics.top - estimatedCountHeight - minimumGap);
};
