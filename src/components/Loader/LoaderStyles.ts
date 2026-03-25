import { StyleSheet } from 'react-native';
import { colors } from '@styles/theme';
import { green } from 'react-native-reanimated/lib/typescript/Colors';

export const COLORS = {
  green: colors.primary.green,
};

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  loaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    backgroundColor: COLORS.green,
  },
});
