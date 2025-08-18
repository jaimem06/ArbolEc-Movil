import React from 'react';
import { View, Text } from 'react-native';
import { spacing, globalTextStyles, globalComponentStyles } from '@styles/theme';

export default function SectionCard({ title, children, right }: any) {
  return (
    <View style={[globalComponentStyles.card, { padding: spacing.lg }]}>
      <View style={{ flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom: spacing.base }}>
        <Text style={globalTextStyles.heading3}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}
