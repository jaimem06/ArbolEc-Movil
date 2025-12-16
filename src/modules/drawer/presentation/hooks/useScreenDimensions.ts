import React from 'react';
import { Dimensions } from 'react-native';

export const useScreenDimensions = () => {
  const [dimensions, setDimensions] = React.useState(() => Dimensions.get('window'));

  React.useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setDimensions(window);
    });
    return () => subscription?.remove();
  }, []);

  const { width, height } = dimensions;
  const smallestWidth = Math.min(width, height);
  // Define breakpoint for tablet (>= 600dp is standard for 7-inch tablets, 960dp fits comfortably)
  const isTablet = smallestWidth >= 600;
  const isLandscape = width > height;

  return {
    ...dimensions,
    isTablet,
    isLandscape,
    smallestWidth,
  };
};
