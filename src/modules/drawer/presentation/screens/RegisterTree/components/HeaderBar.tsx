import React from 'react';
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
      onBack={onBack}
      rightAction={rightAction}
    />
  );
}
