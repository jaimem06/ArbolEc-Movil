import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import type { RootStackParamList } from '@navigation/AppNavigator';
import { colors, typography } from '@styles/theme';

interface DeveloperCreditProps {
  onPress?: () => void;
  disabled?: boolean;
}

/** Enlace discreto a la pantalla del desarrollador (Login y pie del menú lateral). */
export default function DeveloperCredit({ onPress, disabled = false }: DeveloperCreditProps) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <TouchableOpacity
      onPress={onPress ?? (() => navigation.navigate('Developer'))}
      style={styles.button}
      disabled={disabled}
      activeOpacity={0.6}
      hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel="Acerca del desarrollador"
      accessibilityHint="Abre su presentación y datos de contacto."
    >
      <MaterialIcons name="info-outline" size={14} color={colors.text.secondary} />
      <Text style={styles.label}>Acerca del desarrollador</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    paddingHorizontal: 8,
    gap: 6,
  },
  label: {
    fontFamily: typography.fontFamily.primary,
    fontSize: 12,
    color: colors.text.secondary,
  },
});
