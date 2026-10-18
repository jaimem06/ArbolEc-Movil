import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import type { RootStackParamList } from '@navigation/AppNavigator';
import { colors, typography } from '@styles/theme';
import { developerProfile } from '../../data/developerProfile';

interface DeveloperCreditProps {
  onPress?: () => void;
  disabled?: boolean;
}

export default function DeveloperCredit({ onPress, disabled = false }: DeveloperCreditProps) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <TouchableOpacity
      onPress={onPress ?? (() => navigation.navigate('Developer'))}
      style={styles.button}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={`Desarrollado por ${developerProfile.name}. Conoce al creador de ArbolEC.`}
      accessibilityHint="Abre su presentación y datos de contacto."
    >
      <Image source={developerProfile.portrait} style={styles.portrait} accessible={false} />
      <View style={styles.copy}>
        <Text style={styles.label}>Desarrollado por</Text>
        <Text style={styles.name}>{developerProfile.name}</Text>
      </View>
      <MaterialIcons name="chevron-right" size={18} color={colors.text.secondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 10,
  },
  portrait: {
    width: 30,
    height: 30,
    borderRadius: 10,
  },
  copy: {
    flexShrink: 1,
    gap: 2,
  },
  label: {
    fontFamily: typography.fontFamily.primary,
    fontSize: 10,
    color: colors.text.secondary,
  },
  name: {
    fontFamily: typography.fontFamily.primary,
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary.white,
  },
});
