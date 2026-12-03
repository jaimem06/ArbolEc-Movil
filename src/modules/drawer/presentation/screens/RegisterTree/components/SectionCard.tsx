import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { spacing, globalTextStyles, colors, borderRadius } from '@styles/theme';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { useCollabStore } from '@store/slices/collabSlice';
import { roleDisplayName } from '@modules/collab/collabUtils';
import { ROLE_COLORS, ROLE_ICONS } from '@modules/collab/collabConstants';

const MY_SECTION_COLOR = '#00E676';
const LOCKED_COLOR = '#F87171';

interface SectionCardProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  icon?: keyof typeof MaterialIcons.glyphMap;
  section?: string;
  zIndex?: number;
}

const SectionCard = React.memo(({ title, subtitle, children, right, icon, section, zIndex = 1 }: SectionCardProps) => {
  const { isTablet } = useScreenDimensions();
  // Selector mínimo: con el store completo, cada tarjeta se redibujaba con cualquier cambio de la
  // cola, los pares o las observaciones.
  const { lockData, isCollab, myName } = useCollabStore(useShallow((s) => ({
    lockData: section ? s.roleLocks[section] : undefined,
    isCollab: s.networkRole !== 'none',
    myName: s.myName,
  })));

  const isLocked = Boolean(isCollab && lockData && lockData.lockedBy !== myName);
  const isMySection = Boolean(isCollab && lockData && lockData.lockedBy === myName);
  const roleColor = lockData?.role ? ROLE_COLORS[lockData.role] : MY_SECTION_COLOR;

  return (
    <View style={[styles.outerWrapper, { zIndex }]}>
      <View style={[
        styles.cardContainerInner,
        isLocked && { borderColor: `${LOCKED_COLOR}AA`, borderWidth: 2 },
        isMySection && { borderColor: MY_SECTION_COLOR, borderWidth: 2 }
      ]}>
        <View style={styles.glassBackground} />

        {/* Franja colaborativa: de quién es la sección */}
        {isCollab && lockData && (
          <View style={[styles.collabBanner, isLocked ? styles.collabBannerLocked : styles.collabBannerMine]}>
            <MaterialIcons
              name={isLocked ? 'lock' : 'edit'}
              size={14}
              color={isLocked ? LOCKED_COLOR : colors.primary.dark}
            />
            <Text
              style={[styles.collabBannerText, { color: isLocked ? '#FDE2E2' : colors.primary.dark }]}
              numberOfLines={1}
            >
              {isLocked ? `A cargo de ${lockData.lockedBy}` : 'Tu sección'}
            </Text>
            {lockData.role ? (
              <View style={[styles.collabRole, { backgroundColor: isLocked ? `${roleColor}26` : 'rgba(15, 42, 28, 0.14)' }]}>
                <MaterialCommunityIcons
                  name={ROLE_ICONS[lockData.role] as any}
                  size={12}
                  color={isLocked ? roleColor : colors.primary.dark}
                />
                <Text style={[styles.collabRoleText, { color: isLocked ? roleColor : colors.primary.dark }]}>
                  {roleDisplayName(lockData.role)}
                </Text>
              </View>
            ) : null}
          </View>
        )}

        {/* Green Header Section */}
        <View style={[
          styles.headerContainer, 
          isTablet && { paddingVertical: spacing.xs },
          (!isCollab || !lockData) && { borderTopLeftRadius: borderRadius.lg, borderTopRightRadius: borderRadius.lg }
        ]}>
          <View style={styles.headerContent}>
            {icon && (
              <View style={[styles.iconContainer, isTablet && { width: 50, height: 50 }]}>
                <MaterialIcons name={icon} size={isTablet ? 30 : 22} color={isLocked ? colors.text.medium : (isMySection ? '#00E676' : colors.primary.dark)} />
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

        {/* Secure Lock Overlay to intercept ALL touches if pointerEvents fails on absolute children */}
        {isLocked && (
          <View 
            style={[StyleSheet.absoluteFill, { zIndex: 9999, elevation: 9999, backgroundColor: 'transparent' }]} 
            pointerEvents="auto"
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
          />
        )}
      </View>
    </View>
  );
});

export default SectionCard;

const styles = StyleSheet.create({
  outerWrapper: {
    marginVertical: spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: Platform.OS === 'ios' ? 0.2 : 0.5, // Reduced opacity
    shadowRadius: 6,
    elevation: 3, // Reduced elevation to prevent shadow overlap bugs
  },
  cardContainerInner: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.primary.dark, // Ensure background is solid inside
  },
  glassBackground: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.primary.dark,
    opacity: 1, 
  },
  headerContainer: {
    backgroundColor: colors.primary.green,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    position: 'relative',
    zIndex: 2,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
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
    fontWeight: '800',
    fontSize: 16,
  },
  headerSubtitle: {
    color: colors.primary.dark,
    opacity: 0.85,
    fontSize: 12,
  },
  headerRight: {
    marginLeft: spacing.md,
  },
  collabBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    zIndex: 10,
  },
  collabBannerMine: {
    backgroundColor: MY_SECTION_COLOR,
  },
  collabBannerLocked: {
    backgroundColor: 'rgba(248, 113, 113, 0.16)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(248, 113, 113, 0.35)',
  },
  collabBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
  },
  collabRole: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  collabRoleText: {
    fontSize: 11,
    fontWeight: '700',
  },
  content: {
    // Más aire vertical: el contenido del step se sentía compactado. paddingVertical mayor que el
    // horizontal + gap más amplio entre campos aumenta el alto sin ensanchar. SectionCard es exclusivo
    // de RegisterTree, así que no afecta otras pantallas.
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
    position: 'relative',
    zIndex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    gap: spacing.md,
  },
});