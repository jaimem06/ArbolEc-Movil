import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import type { ViewStyle } from 'react-native';
import { colors, globalTextStyles } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { useCollabStore } from '@store/slices/collabSlice';
import { buildOrderedLevels, getTrafficTone, normalizeTrafficValue, withAlpha } from './trafficLightUtils';

const toneColorMap = {
  success: colors.status.success,
  warning: colors.status.warning,
  error: colors.status.error,
  extended: colors.status.extended,
} as const;

interface TrafficLightSelectorProps {
  value?: string;
  options?: string[];
  onChange: (selectedValue: string) => void;
  fallbackLevels?: string[];
  levelOrder?: string[];
  dimAlpha?: number;
  columns?: 1 | 2 | 3 | 4;
  section?: string;
}

const DEFAULT_DIM_ALPHA = 0.4;

export default function TrafficLightSelector({
  value = '',
  options = [],
  onChange,
  fallbackLevels,
  levelOrder,
  dimAlpha = DEFAULT_DIM_ALPHA,
  columns = 1,
  section,
}: TrafficLightSelectorProps) {
  const { isTablet } = useScreenDimensions();
  const { locks, myName, role } = useCollabStore();
  
  const isLocked = role !== 'none' && section && locks[section] && locks[section] !== '' && locks[section] !== myName;

  const levels = React.useMemo(
    () => buildOrderedLevels(options, fallbackLevels, levelOrder),
    [options, fallbackLevels, levelOrder]
  );
  const hasFourLevels = levels.length === 4;

  const hasSelectedValue = value.trim().length > 0;
  const normalizedColumns = Math.max(1, columns);
  const effectiveColumns =
    normalizedColumns > 1 && levels.length > 0 && levels.length % normalizedColumns === 0
      ? normalizedColumns
      : 1;
  const useMultiRow = effectiveColumns > 1;
  const itemWidthPercentage: ViewStyle['width'] =
    effectiveColumns === 2 ? '50%' : `${100 / effectiveColumns}%`;

  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: useMultiRow ? 'wrap' : 'nowrap',
        borderRadius: 14,
        paddingHorizontal: useMultiRow ? 0 : 2,
        paddingVertical: 2,
        overflow: 'visible',
        opacity: isLocked ? 0.6 : 1,
        backgroundColor: isLocked ? 'rgba(0,0,0,0.05)' : 'transparent',
      }}
    >
      {levels.map((level, index) => {
        const isSelected = normalizeTrafficValue(value) === normalizeTrafficValue(level);
        const tone = getTrafficTone(level, index, levels.length);
        const backgroundColor = toneColorMap[tone];
        const effectiveBackgroundColor = !isSelected && hasSelectedValue
          ? withAlpha(backgroundColor, dimAlpha)
          : backgroundColor;

        const isFirst = index === 0;
        const isLast = index === levels.length - 1;
        const dividerLeftWidth = isSelected ? (isFirst ? 2 : undefined) : (index === 0 ? 0 : 1);
        const dividerLeftColor = isSelected ? colors.primary.white : 'rgba(0,0,0,0.18)';
        const shouldScale = isSelected && !useMultiRow;

        return (
          <TouchableOpacity
            key={`${normalizeTrafficValue(level)}-${index}`}
            activeOpacity={0.9}
            onPress={() => !isLocked && onChange(level)}
            disabled={!!isLocked}
            style={{
              flex: useMultiRow ? undefined : 1,
              width: useMultiRow ? itemWidthPercentage : undefined,
              height: hasFourLevels ? (isTablet ? 54 : 50) : (isTablet ? 46 : 42),
              paddingHorizontal: hasFourLevels ? 2 : 0,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: effectiveBackgroundColor,
              
              // New border logic applied to children
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderTopColor: isSelected ? colors.primary.white : 'rgba(0,0,0,0.14)',
              borderBottomColor: isSelected ? colors.primary.white : 'rgba(0,0,0,0.14)',
              
              borderLeftWidth: isFirst ? 1 : (isSelected ? 2 : 1),
              borderLeftColor: isSelected ? colors.primary.white : (isFirst ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.18)'),
              
              borderRightWidth: isLast ? 1 : (isSelected ? 2 : 0),
              borderRightColor: isSelected ? colors.primary.white : (isLast ? 'rgba(0,0,0,0.14)' : 'transparent'),

              borderTopLeftRadius: isFirst ? 13 : 0,
              borderBottomLeftRadius: isFirst ? 13 : 0,
              borderTopRightRadius: isLast ? 13 : 0,
              borderBottomRightRadius: isLast ? 13 : 0,
              transform: [{ scale: shouldScale ? 1.08 : 1 }],
              zIndex: isSelected ? 2 : 1,
              
              // Specific overrides
              ...(useMultiRow ? {
                borderWidth: 1,
                borderColor: 'rgba(0,0,0,0.12)',
              } : {}),
              ...(isSelected && !useMultiRow ? {
                borderWidth: 2,
                borderColor: colors.primary.white,
              } : {}),
            }}
          >
            <Text
              numberOfLines={2}
              style={{
                ...globalTextStyles.caption,
                color: colors.text.white,
                fontWeight: isSelected ? '700' : '600',
                textAlign: 'center',
                lineHeight: hasFourLevels
                  ? (isTablet ? 14 : 13)
                  : undefined,
                fontSize: hasFourLevels
                  ? (isTablet ? (isSelected ? 14 : 13) : (isSelected ? 13 : 12))
                  : (isTablet ? (isSelected ? 17 : 16) : (isSelected ? 15 : 14)),
              }}
            >
              {level}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
