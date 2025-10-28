import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { spacing, globalTextStyles, colors, shadows } from '@styles/theme';

export default function SectionCard({ title, subtitle, children, right }: any) {
  return (
    <View style={styles.cardContainer}>
      {/* Capa de fondo con gradiente simulado usando múltiples vistas */}
      <View style={styles.backgroundLayer1} />
      <View style={styles.backgroundLayer2} />
      <View style={styles.backgroundLayer3} />
      
      {/* Contenido del card */}
      <View style={styles.content}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.25)',
    ...shadows.lg,
  },
  // Capas de fondo para crear efecto de profundidad
  backgroundLayer1: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.primary.dark,
    opacity: 0.85,
  },
  backgroundLayer2: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.primary.medium,
    opacity: 0.15,
  },
  backgroundLayer3: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
    opacity: 0.05,
  },
  content: {
    padding: spacing.lg,
    position: 'relative',
    zIndex: 1,
  },
});