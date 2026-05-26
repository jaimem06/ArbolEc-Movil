import { Dimensions } from 'react-native';

const { height: screenHeight } = Dimensions.get('window');

export const getIconSizes = (isTablet: boolean) => ({
  closeIcon: isTablet ? 28 : 22,
  searchIcon: isTablet ? 20 : 18,
  addNewIcon: isTablet ? 20 : 18,
  selectedItemCloseIcon: isTablet ? 18 : 14,
  optionCheckboxIcon: isTablet ? 24 : 20,
});

export const createSelectModalStyles = (isTablet: boolean) => ({
    // Mantenemos una estructura vacía o mínima para no romper importaciones existentes
    // aunque la mayoría se movió a localStyles dentro de los componentes.
});

export default createSelectModalStyles;