import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing } from '@styles/theme';
import ScreenHeader from '@components/ScreenHeader';

interface HeaderBarProps {
  onMenu: () => void;
  onBack: () => void;
  title: string;
  icon?: string;
  rightAction?: React.ReactNode;
}

export default function HeaderBar({ onMenu, onBack, title, icon = 'nature', rightAction }: HeaderBarProps) {
  return (
    <ScreenHeader
      title={title}
      onToggleDrawer={onMenu}
      icon={icon}
      rightAction={
        <View style={styles.rightContainer}>
          {rightAction}
          <TouchableOpacity onPress={onBack} style={styles.backButton}>
            <MaterialIcons name="arrow-back" size={22} color={colors.text.primary} />
          </TouchableOpacity>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  backButton: {
    padding: spacing.xs,
  }
});
