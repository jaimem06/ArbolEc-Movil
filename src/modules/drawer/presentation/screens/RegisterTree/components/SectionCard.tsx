import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { spacing, globalTextStyles, colors, shadows, borderRadius } from '@styles/theme';
import { MaterialIcons } from '@expo/vector-icons';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { useCollabStore } from '@store/slices/collabSlice';

interface SectionCardProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  icon?: keyof typeof MaterialIcons.glyphMap;
  section?: string;
}

const SectionCard = React.memo(({ title, subtitle, children, right, icon, section }: SectionCardProps) => {
  const { isTablet } = useScreenDimensions();
  const { locks, myName, role } = useCollabStore();

  // Bloqueado si:
  // 1. Hay una sesión activa (role !== none)
  // 2. Esta sección tiene un dueño (locks[section])
  // 3. El dueño NO soy yo (locks[section] !== myName)
  const isLocked = role !== 'none' && section && locks[section] && locks[section] !== '' && locks[section] !== myName;
  const lockOwner = section ? locks[section] : null;

  return (
    <View style={styles.cardContainer}>
      <View style={styles.glassBackground} />

      {/* Green Header Section */}
      <View style={[styles.headerContainer, isTablet && { paddingVertical: spacing.xs }, isLocked && { backgroundColor: colors.primary.medium }]}>
        <View style={styles.headerContent}>
          {(icon || isLocked) && (
            <View style={[styles.iconContainer, isTablet && { width: 50, height: 50 }]}>
              <MaterialIcons name={isLocked ? "lock" : icon} size={isTablet ? 30 : 22} color={isLocked ? colors.primary.green : colors.primary.dark} />
            </View>
          )}
          <View style={styles.headerTextContainer}>
            <Text style={[globalTextStyles.heading3, styles.headerTitle, isTablet && { fontSize: 22 }]}>
                {title} {isLocked && <Text style={{ fontSize: 10, color: '#fff' }}>(Asignado a: {lockOwner})</Text>}
            </Text>
            {subtitle && (
              <Text style={[
                globalTextStyles.bodySmall,
                styles.headerSubtitle,
                isTablet && { fontSize: 20 }
              ]}>
                {subtitle}
              </Text>
            )}
          </View>
        </View>
        {right && <View style={styles.headerRight}>{right}</View>}
      </View>

      {/* Content Section */}
      {/* Card Content with children mapping for lock prop passing */}
      <View style={[styles.content, isLocked && { opacity: 0.7 }]}>
        {React.Children.map(children, child => {
          if (React.isValidElement(child) && (child.type as any) !== React.Fragment) {
            return React.cloneElement(child as React.ReactElement<any>, { section });
          }
          return child;
        })}
      </View>
    </View>
  );
});

export default SectionCard;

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
    opacity: 1, // Solid background for maximum daylight contrast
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