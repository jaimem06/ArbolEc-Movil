import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { spacing, globalTextStyles, colors, shadows, borderRadius } from '@styles/theme';
import { MaterialIcons } from '@expo/vector-icons';

interface SectionCardProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  icon?: keyof typeof MaterialIcons.glyphMap;
}

export default function SectionCard({ title, subtitle, children, right, icon }: SectionCardProps) {
  return (
    <View style={styles.cardContainer}>
      <View style={styles.glassBackground} />

      {/* Green Header Section */}
      <View style={styles.headerContainer}>
        <View style={styles.headerContent}>
          {icon && (
            <View style={styles.iconContainer}>
              <MaterialIcons name={icon} size={22} color={colors.primary.dark} />
            </View>
          )}
          <View style={styles.headerTextContainer}>
            <Text style={[globalTextStyles.heading3, styles.headerTitle]}>{title}</Text>
            {subtitle && (
              <Text style={[globalTextStyles.bodySmall, styles.headerSubtitle]}>
                {subtitle}
              </Text>
            )}
          </View>
        </View>
        {right && <View style={styles.headerRight}>{right}</View>}
      </View>

      {/* Content Section */}
      <View style={styles.content}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    marginVertical: spacing.sm,
    borderWidth: 1.5,
    borderColor: 'rgba(160, 230, 126, 0.4)',
    shadowColor: colors.primary.dark,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
  },
  glassBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.primary.dark,
    opacity: 0.80,
  },
  headerContainer: {
    backgroundColor: colors.primary.green,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderTopLeftRadius: borderRadius.lg,
    borderTopRightRadius: borderRadius.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    position: 'relative',
    zIndex: 2,
    ...shadows.sm,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconContainer: {
    width: 35,
    height: 35,
    borderRadius: borderRadius.md,
    backgroundColor: 'rgba(30, 59, 79, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  headerTextContainer: {
    flex: 1,
  },
  headerTitle: {
    color: colors.primary.dark,
    fontWeight: '700',
    fontSize: 16,
  },
  headerSubtitle: {
    color: colors.primary.dark,
    opacity: 0.75,
    marginTop: spacing.xs / 2,
    fontSize: 12,
  },
  headerRight: {
    marginLeft: spacing.md,
  },
  content: {
    padding: spacing.md,
    position: 'relative',
    zIndex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    gap: spacing.sm,
  },
});