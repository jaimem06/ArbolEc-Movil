import React from 'react';
import { View, Text } from 'react-native';
import { colors, spacing, globalTextStyles } from '@styles/theme';

export default function Stepper({ step, total }: { step:number; total:number }) {
  const percent = ((step+1)/total)*100;
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.base }}>
      <View style={{ height: 6, backgroundColor: colors.primary.light, borderRadius: 6, overflow:'hidden' }}>
        <View style={{ width: `${percent}%`, height: '100%', backgroundColor: colors.primary.green }} />
      </View>
      <Text style={[globalTextStyles.caption, { marginTop: spacing.xs }]}>{`Paso ${step+1} de ${total}`}</Text>
    </View>
  );
}
