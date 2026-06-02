import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { spacing, globalTextStyles, colors, shadows, borderRadius } from '@styles/theme';
import { MaterialIcons } from '@expo/vector-icons';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { useCollabStore } from '@store/slices/collabSlice';
import { roleDisplayName } from '@modules/collab/collabUtils';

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
  const { roleLocks, specializedRole, networkRole } = useCollabStore();

  const isCollab = networkRole !== 'none';
  const lockData = section ? roleLocks[section] : null;
  const isLocked = isCollab && lockData && lockData.role !== specializedRole;
  const isMySection = isCollab && lockData && lockData.role === specializedRole;
  const lockOwner = lockData ? `${lockData.lockedBy} (${roleDisplayName(lockData.role)})` : null;

  return (
    <View style={[
      styles.cardContainer,
      isLocked && { borderColor: colors.status.error, borderWidth: 2 },
      isMySection && { borderColor: '#00E676', borderWidth: 2 } // Bright contrasting green
    ]}>
      <View style={[styles.glassBackground, (isLocked || isMySection) && { opacity: 0.95 }]} />

      {/* Minimalist Collab Banner */}
      {isCollab && lockData && (
        <View style={{ 
          backgroundColor: isLocked ? colors.status.error : '#00E676', 
          paddingVertical: 4, 
          paddingHorizontal: 12, 
          flexDirection: 'row', 
          justifyContent: 'center',
          alignItems: 'center'
        }}>
           <MaterialIcons name={isLocked ? "lock" : "edit"} size={12} color={isLocked ? "#fff" : colors.primary.dark} style={{ marginRight: 6 }} />
           <Text style={{ fontSize: 11, color: isLocked ? '#fff' : colors.primary.dark, fontWeight: 'bold' }}>
             {isLocked ? `Asignado a: ${lockOwner}` : `Tu sección - ${roleDisplayName(lockData.role)}`}
           </Text>
        </View>
      )}

      {/* Green Header Section */}
      <View style={[
        styles.headerContainer, 
        isTablet && { paddingVertical: spacing.xs }, 
        isLocked && { backgroundColor: 'rgba(255, 255, 255, 0.1)', borderTopLeftRadius: 0, borderTopRightRadius: 0 }
      ]}>
        <View style={styles.headerContent}>
          {icon && (
            <View style={[styles.iconContainer, isTablet && { width: 50, height: 50 }]}>
              <MaterialIcons name={icon} size={isTablet ? 30 : 22} color={isLocked ? colors.text.medium : colors.primary.dark} />
            </View>
          )}
          <View style={styles.headerTextContainer}>
            <Text style={[
              globalTextStyles.heading3, 
              styles.headerTitle, 
              isTablet && { fontSize: 22 },
              isLocked && { color: colors.text.medium }
            ]}>
                {title}
            </Text>
            {subtitle && (
              <Text style={[
                globalTextStyles.bodySmall,
                styles.headerSubtitle,
                isTablet && { fontSize: 20 },
                isLocked && { color: colors.text.medium }
              ]}>
                {subtitle}
              </Text>
            )}
          </View>
        </View>
        {right && <View style={styles.headerRight}>{right}</View>}
      </View>

      {/* Content Section */}
      <View style={[styles.content, isLocked && { opacity: 0.5 }]} pointerEvents={isLocked ? 'none' : 'auto'}>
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
    ...StyleSheet.absoluteFill,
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