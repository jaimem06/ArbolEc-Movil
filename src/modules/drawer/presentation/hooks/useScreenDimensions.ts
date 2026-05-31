import { useWindowDimensions } from 'react-native';

export const useScreenDimensions = () => {
  const { width, height } = useWindowDimensions();

  const smallestWidth = Math.min(width, height);
  // Define breakpoint for tablet (>= 600dp is standard for 7-inch tablets)
  const isTablet = smallestWidth >= 600;
  const isLandscape = width > height;

  return {
    width,
    height,
    isTablet,
    isLandscape,
    smallestWidth,
  };
};
