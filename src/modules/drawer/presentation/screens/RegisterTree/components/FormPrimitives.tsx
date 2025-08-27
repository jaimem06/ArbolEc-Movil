import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, globalComponentStyles, borderRadius, shadows } from '@styles/theme';

export const Label = ({ text, help }: { text: string; help?: string }) => (
  <View style={{ marginBottom: spacing.xs }}>
    <Text style={[globalTextStyles.bodySmall, { color: colors.text.secondary }]}>{text}</Text>
    {!!help && <Text style={globalTextStyles.caption}>{help}</Text>}
  </View>
);

export const Input = (props: any) => (
  <View style={globalComponentStyles.inputContainer}>
    <TextInput
      {...props}
      style={[globalComponentStyles.inputText, { paddingVertical: spacing.sm }]}
      placeholderTextColor={colors.text.medium}
    />
  </View>
);

export const Select = ({ value, placeholder, onPress }: any) => (
  <TouchableOpacity onPress={onPress} style={[globalComponentStyles.inputContainer, { justifyContent:'space-between' }]}>
    <Text style={[globalComponentStyles.inputText, { color: value ? colors.text.dark : colors.text.medium }]}>
      {value || placeholder}
    </Text>
    <MaterialIcons name="arrow-drop-down" size={22} color={colors.text.dark} />
  </TouchableOpacity>
);

export const Row = ({ children }: any) => <View style={{ flexDirection:'row', gap: spacing.md }}>{children}</View>;
export const Col = ({ children, flex=1 }: any) => <View style={{ flex }}>{children}</View>;

export const Accordion = ({ title, children }: any) => {
  const [open, setOpen] = useState(false);
  return (
    <View style={[globalComponentStyles.card, { padding: spacing.md }]}>
      <TouchableOpacity onPress={() => setOpen(!open)} style={{ flexDirection:'row', justifyContent:'space-between', alignItems:'center' }}>
        <Text style={globalTextStyles.bodyLarge}>{title}</Text>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={22} color={colors.primary.green}/>
      </TouchableOpacity>
      {open && <View style={{ marginTop: spacing.md }}>{children}</View>}
    </View>
  );
};

export const ChipTabs = ({ items, current, onChange }: any) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
    <View style={{ flexDirection:'row', gap: spacing.sm }}>
      {items.map((t: string, i: number) => {
        const active = i === current;
        return (
          <TouchableOpacity key={t} onPress={() => onChange(i)} style={{
            paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.full,
            backgroundColor: active ? colors.primary.green : colors.primary.light, ...shadows.sm
          }}>
            <Text style={{
              ...globalTextStyles.bodySmall,
              color: active ? colors.primary.dark : colors.text.primary,
              fontWeight: active ? '700' : '500'
            }}>{t}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </ScrollView>
);
