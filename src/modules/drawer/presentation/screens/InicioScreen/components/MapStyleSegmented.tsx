import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, borderRadius, spacing } from '@styles/theme';

export interface MapStyleOption {
  id: string;
  name: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  url: string;
}

interface MapStyleSegmentedProps {
  options: readonly MapStyleOption[];
  value: string;
  onChange: (url: string) => void;
  isTablet?: boolean;
}

/** Selector de estilo del mapa (3D / Satélite / Calle) como control segmentado con ícono. */
export default function MapStyleSegmented({ options, value, onChange, isTablet = false }: MapStyleSegmentedProps) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {options.map((option) => {
        const active = option.url === value;
        return (
          <TouchableOpacity
            key={option.id}
            onPress={() => onChange(option.url)}
            activeOpacity={0.8}
            style={[styles.segment, isTablet && styles.segmentTablet, active && styles.segmentActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`Estilo de mapa ${option.name}`}
          >
            <MaterialCommunityIcons
              name={option.icon}
              size={isTablet ? 19 : 16}
              color={active ? colors.primary.dark : colors.text.secondary}
            />
            <Text
              style={[styles.label, isTablet && styles.labelTablet, active && styles.labelActive]}
              numberOfLines={1}
            >
              {option.name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 3,
    gap: 3,
    borderRadius: borderRadius.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: colors.border.light,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    minHeight: 36,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.base,
  },
  segmentTablet: {
    minHeight: 42,
  },
  segmentActive: {
    backgroundColor: colors.primary.green,
  },
  label: {
    flexShrink: 1,
    color: colors.text.secondary,
    fontSize: 13,
    fontWeight: '600',
  },
  labelTablet: {
    fontSize: 15,
  },
  labelActive: {
    color: colors.primary.dark,
    fontWeight: '800',
  },
});
