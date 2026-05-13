import React from 'react';
import { TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import ScreenHeader from '@components/ScreenHeader';

interface HeaderBarProps {
  onMenu: () => void;
  onBack: () => void;
  title: string;
  icon?: string;
}

export default function HeaderBar({ onMenu, onBack, title, icon = 'nature' }: HeaderBarProps) {
  return (
    <ScreenHeader
      title={title}
      onToggleDrawer={onMenu}
      icon={icon}
      rightAction={
        <TouchableOpacity onPress={onBack}>
          <MaterialIcons name="arrow-back" size={22} color={colors.text.primary} />
        </TouchableOpacity>
      }
    />
  );
}
