import { StyleSheet, Platform } from 'react-native';
import { colors, typography, spacing, borderRadius } from '@styles/theme';

export const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: spacing.xl + spacing.lg + (Platform.OS === 'ios' ? 0 : 0),
    right: spacing.lg,
    zIndex: 20,
    backgroundColor: colors.primary.dark,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.base,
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
    fontSize: typography.fontSize.sm,
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },

  // Contenedor del contenido
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  icon: {
    marginRight: spacing.xs,
  },
});