import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { spacing, globalTextStyles, colors, shadows } from '@styles/theme';

export default function SectionCard({ title, subtitle, children, right }: any) {
  return (
    <View style={styles.cardContainer}>
      <View style={styles.glassBackground} />

      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={globalTextStyles.heading3}>{title}</Text>
          {right}
        </View>
        {subtitle && (
          <Text style={[globalTextStyles.bodySmall, styles.subtitle]}>
            {subtitle}
          </Text>
        )}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: 22,
    overflow: 'hidden',
    position: 'relative',
    marginVertical: spacing.xs,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.3)',
    shadowColor: colors.primary.dark,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.10,
    shadowRadius: 12,
  },
  glassBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.primary.dark,
    opacity: 0.75,
  },
  content: {
    padding: spacing.lg,
    position: 'relative',
    zIndex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  subtitle: {
    color: colors.text.secondary,
    marginBottom: spacing.sm,
    opacity: 0.9,
  },
});