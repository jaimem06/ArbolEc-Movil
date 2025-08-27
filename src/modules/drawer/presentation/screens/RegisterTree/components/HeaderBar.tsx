import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, borderRadius } from '@styles/theme';

export default function HeaderBar({ onMenu, onBack, title }: any) {
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: colors.primary.dark }}>
      <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal:spacing.lg, paddingVertical:spacing.md }}>
        <TouchableOpacity onPress={onMenu} style={{ padding:spacing.sm, borderRadius:borderRadius.sm, backgroundColor:colors.primary.medium }}>
          <MaterialIcons name="menu" size={22} color={colors.text.primary} />
        </TouchableOpacity>
        <View style={{ flexDirection:'row', alignItems:'center' }}>
          <MaterialIcons name="nature" size={18} color={colors.primary.green} />
          <Text style={[globalTextStyles.heading3, { marginLeft: spacing.sm }]}>{title}</Text>
        </View>
        <TouchableOpacity onPress={onBack}>
          <MaterialIcons name="arrow-back" size={22} color={colors.text.primary} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
