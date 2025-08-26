import { StyleSheet } from 'react-native';
import { colors } from '@styles/theme';

export const COLORS = {
  green: colors.primary.green,
};

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'none',
  },
  loaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.green,
    marginHorizontal: 8,
  },
});
