import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { spacing, globalTextStyles, globalComponentStyles, colors } from '@styles/theme';

export default function SectionCard({ title, subtitle, children, right }: any) {
  return (
    <View style={[styles.card, { padding: spacing.lg }]}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: subtitle ? spacing.sm : spacing.base,
        }}
      >
        <Text style={globalTextStyles.heading3}>{title}</Text>
        {right}
      </View>
      {subtitle && (
        <Text style={[globalTextStyles.bodySmall, { color: colors.text.secondary, marginBottom: spacing.base }]}>
          {subtitle}
        </Text>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    backgroundColor: colors.primary.dark + 'af',
  },
});