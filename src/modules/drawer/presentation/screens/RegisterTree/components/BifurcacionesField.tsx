import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Input } from './FormPrimitives';
import { colors, spacing, borderRadius, globalTextStyles } from '@styles/theme';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';

type Mode = 'selector' | 'escritura';

const QUICK_OPTIONS = ['0', '1', '2', '3'];
const MIN = 0;
const MAX = 10;

const sanitizeBifurcaciones = (text: string): string => {
  if (text === '') return '';
  if (!/^\d+$/.test(text)) return null as unknown as string;
  const clamped = Math.min(MAX, Math.max(MIN, parseInt(text, 10)));
  return String(clamped);
};

const resolveInitialMode = (value: string): Mode =>
  value && !QUICK_OPTIONS.includes(value) ? 'escritura' : 'selector';

interface BifurcacionesFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}

export default function BifurcacionesField({ label, value, onChange, required }: BifurcacionesFieldProps) {
  const { isTablet } = useScreenDimensions();
  const [mode, setMode] = useState<Mode>(() => resolveInitialMode(value));

  const handleChangeText = (text: string) => {
    const sanitized = sanitizeBifurcaciones(text);
    if (sanitized === null) return;
    onChange(sanitized);
  };

  return (
    <View>
      <View style={styles.header}>
        <Text style={[styles.title, isTablet && styles.titleTablet]}>
          {label}
          {required && <Text style={{ color: colors.primary.green }}> *</Text>}
        </Text>
        <View style={styles.modeSwitch}>
          <ModeButton label="Opciones" active={mode === 'selector'} isTablet={isTablet} onPress={() => setMode('selector')} />
          <ModeButton label="Escribir" active={mode === 'escritura'} isTablet={isTablet} onPress={() => setMode('escritura')} />
        </View>
      </View>

      {mode === 'selector' ? (
        <View style={styles.optionsRow}>
          {QUICK_OPTIONS.map((option) => {
            const selected = value === option;
            return (
              <TouchableOpacity
                key={option}
                activeOpacity={0.8}
                onPress={() => onChange(option)}
                style={[
                  styles.optionChip,
                  isTablet && styles.optionChipTablet,
                  selected && styles.optionChipSelected,
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    isTablet && styles.optionTextTablet,
                    selected && styles.optionTextSelected,
                  ]}
                >
                  {option}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <Input
          value={value}
          onChangeText={handleChangeText}
          placeholder="0 a 10"
          keyboardType="number-pad"
          maxLength={2}
        />
      )}
    </View>
  );
}

const ModeButton = ({
  label,
  active,
  isTablet,
  onPress,
}: {
  label: string;
  active: boolean;
  isTablet: boolean;
  onPress: () => void;
}) => (
  <TouchableOpacity
    activeOpacity={0.8}
    onPress={onPress}
    style={[styles.modeButton, isTablet && styles.modeButtonTablet, active && styles.modeButtonActive]}
  >
    <Text
      style={[
        styles.modeButtonText,
        isTablet && styles.modeButtonTextTablet,
        active && styles.modeButtonTextActive,
      ]}
    >
      {label}
    </Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
    paddingHorizontal: spacing.xs,
    gap: spacing.sm,
  },
  title: {
    ...globalTextStyles.bodySmall,
    flexShrink: 1,
    color: colors.text.primary,
    fontWeight: '600',
    fontSize: 13,
  },
  titleTablet: {
    fontSize: 18,
  },
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(160, 230, 126, 0.12)',
    padding: 2,
    gap: 2,
  },
  modeButton: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
  },
  modeButtonTablet: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  modeButtonActive: {
    backgroundColor: colors.primary.green,
  },
  modeButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.text.medium,
  },
  modeButtonTextTablet: {
    fontSize: 14,
  },
  modeButtonTextActive: {
    color: colors.primary.dark,
    fontWeight: '700',
  },
  optionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  optionChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs + 1,
    borderRadius: borderRadius.md,
    borderWidth: 1.5,
    borderColor: 'rgba(160, 230, 126, 0.4)',
    backgroundColor: colors.background.input,
  },
  optionChipTablet: {
    paddingVertical: spacing.sm,
  },
  optionChipSelected: {
    borderColor: colors.primary.green,
    backgroundColor: 'rgba(160, 230, 126, 0.18)',
  },
  optionText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text.dark,
  },
  optionTextTablet: {
    fontSize: 18,
  },
  optionTextSelected: {
    color: colors.primary.green,
    fontWeight: '700',
  },
});
