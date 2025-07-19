import React from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { globalTextStyles, globalComponentStyles, colors, spacing } from '@styles/theme';

// Example component showcasing the global styles
export default function StyleShowcase() {
  return (
    <ScrollView style={globalComponentStyles.container}>
      <View style={globalComponentStyles.contentContainer}>
        
        {/* Typography Examples */}
        <Text style={globalTextStyles.elegantTitle}>
          Elegant Typography
        </Text>
        <Text style={globalTextStyles.elegantSubtitle}>
          Beautiful and consistent text styles
        </Text>
        
        <Text style={[globalTextStyles.heading1, { marginTop: spacing.xl }]}>
          Heading 1
        </Text>
        <Text style={globalTextStyles.heading2}>
          Heading 2
        </Text>
        <Text style={globalTextStyles.heading3}>
          Heading 3
        </Text>
        
        <Text style={[globalTextStyles.bodyLarge, { marginTop: spacing.lg }]}>
          This is large body text that demonstrates the elegant typography system
          with proper line height and font family.
        </Text>
        
        <Text style={globalTextStyles.bodyMedium}>
          This is medium body text that follows the design system guidelines
          for consistent spacing and readability.
        </Text>
        
        <Text style={globalTextStyles.bodySmall}>
          This is small body text used for secondary information and captions.
        </Text>
        
        <Text style={globalTextStyles.caption}>
          Caption text for very small details
        </Text>
        
        {/* Button Examples */}
        <TouchableOpacity 
          style={[globalComponentStyles.primaryButton, { marginTop: spacing.xl }]}
          onPress={() => console.log('Primary button pressed')}
        >
          <Text style={globalComponentStyles.primaryButtonText}>
            Primary Button
          </Text>
        </TouchableOpacity>
        
        {/* Card Example */}
        <View style={[globalComponentStyles.card, { marginTop: spacing.lg }]}>
          <Text style={globalTextStyles.heading3}>
            Card Component
          </Text>
          <Text style={globalTextStyles.bodyMedium}>
            This card uses the global card styling with consistent padding,
            border radius, and shadow effects.
          </Text>
        </View>
        
        {/* Color Palette Display */}
        <Text style={[globalTextStyles.heading2, { marginTop: spacing.xl }]}>
          Color Palette
        </Text>
        
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.lg }}>
          <View style={{
            backgroundColor: colors.primary.dark,
            width: 60,
            height: 60,
            margin: spacing.sm,
            borderRadius: spacing.base,
          }} />
          <View style={{
            backgroundColor: colors.primary.green,
            width: 60,
            height: 60,
            margin: spacing.sm,
            borderRadius: spacing.base,
          }} />
          <View style={{
            backgroundColor: colors.primary.medium,
            width: 60,
            height: 60,
            margin: spacing.sm,
            borderRadius: spacing.base,
          }} />
          <View style={{
            backgroundColor: colors.status.success,
            width: 60,
            height: 60,
            margin: spacing.sm,
            borderRadius: spacing.base,
          }} />
          <View style={{
            backgroundColor: colors.status.warning,
            width: 60,
            height: 60,
            margin: spacing.sm,
            borderRadius: spacing.base,
          }} />
          <View style={{
            backgroundColor: colors.status.error,
            width: 60,
            height: 60,
            margin: spacing.sm,
            borderRadius: spacing.base,
          }} />
        </View>
        
      </View>
    </ScrollView>
  );
}