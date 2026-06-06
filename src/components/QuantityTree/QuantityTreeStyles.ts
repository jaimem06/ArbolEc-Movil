import { StyleSheet, Platform } from 'react-native';
import { colors, typography } from '@styles/theme';
import {
  boundedScaleForWidth,
  getPublicTreeCountTop,
  isPublicMapTabletWidth,
} from '@modules/map/presentation/utils/publicMapControlsLayout';

export type QuantityTreePlacement = 'default' | 'publicMap';

const getDefaultTop = (width: number): number => {
  const isTablet = isPublicMapTabletWidth(width);

  return isTablet
    ? boundedScaleForWidth(44, width, 52)
    : boundedScaleForWidth(36, width, 42);
};

export const createResponsiveStyles = (
  width: number,
  placement: QuantityTreePlacement,
) => {
  const isTablet = isPublicMapTabletWidth(width);
  const boundedScale = (size: number, max = size * 1.18): number =>
    boundedScaleForWidth(size, width, max);

  return {
    container: {
      top: placement === 'publicMap' ? getPublicTreeCountTop(width) : getDefaultTop(width),
      right: isTablet ? boundedScale(24, 32) : boundedScale(16, 20),
      paddingHorizontal: isTablet ? boundedScale(14, 18) : boundedScale(12, 14),
      paddingVertical: isTablet ? boundedScale(8, 10) : boundedScale(6, 8),
      borderRadius: isTablet ? boundedScale(10, 12) : boundedScale(8, 10),
    },
    text: {
      fontSize: isTablet ? boundedScale(14, 16) : boundedScale(12, 14),
    },
    icon: {
      marginRight: isTablet ? boundedScale(6, 8) : boundedScale(4, 6),
    },
  };
};

export const getQuantityTreeIconSize = (width: number): number => {
  const isTablet = isPublicMapTabletWidth(width);

  return isTablet
    ? boundedScaleForWidth(22, width, 24)
    : boundedScaleForWidth(20, width, 22);
};

export const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    zIndex: 20,
    backgroundColor: colors.primary.dark,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.2)',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
      },
      android: {
        elevation: 4,
      },
    }),
  },

  // Texto principal
  text: {
    color: colors.primary.green,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },

  // Contenedor del contenido
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  icon: {},
});
