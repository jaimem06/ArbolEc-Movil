import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, useWindowDimensions, StyleProp, ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { createMapLegendStyles } from './MapLegend.styles';

type LegendItem = { color: string; label: string };

// Sincronizados: estado de revisión (paleta alineada con la web).
const SYNCED_ITEMS: LegendItem[] = [
  { color: colors.treeMarkers.verified, label: 'Verificado' },
  { color: colors.treeMarkers.unverified, label: 'No verificado' },
  { color: colors.treeMarkers.toCorrect, label: 'Por corregir' },
  { color: colors.treeMarkers.corrected, label: 'Corrección aplicada' },
];

// Locales: registros y borradores que aún no están en el servidor.
const LOCAL_ITEMS: LegendItem[] = [
  { color: colors.treeMarkers.newRegistration, label: 'Registro nuevo' },
  { color: colors.treeMarkers.recentRegistration, label: 'Nuevo de hoy' },
  { color: colors.treeMarkers.localDraft, label: 'Edición / borrador' },
  { color: colors.treeMarkers.registerDraft, label: 'Borrador incompleto' },
];

interface MapLegendProps {
  initiallyExpanded?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Cuadro de leyenda de colores de los marcadores del mapa. Colapsable para no tapar el mapa.
 * Lee los colores desde `colors.treeMarkers` (única fuente de verdad de la paleta de marcadores).
 */
export default function MapLegend({ initiallyExpanded = false, containerStyle }: MapLegendProps) {
  const { width, height } = useWindowDimensions();
  const isTablet = Math.min(width, height) >= 600;
  const styles = useMemo(() => createMapLegendStyles(isTablet), [isTablet]);
  const [expanded, setExpanded] = useState(initiallyExpanded);

  const renderGroup = (title: string, items: LegendItem[]) => (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      {items.map((item) => (
        <View key={item.label} style={styles.row}>
          <View style={[styles.dot, { backgroundColor: item.color }]} />
          <Text style={styles.label} numberOfLines={1}>
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );

  return (
    <View style={[styles.container, containerStyle]} pointerEvents="box-none">
      <TouchableOpacity
        style={styles.header}
        activeOpacity={0.85}
        onPress={() => setExpanded((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel="Leyenda de colores del mapa"
      >
        <MaterialIcons name="layers" size={isTablet ? 18 : 15} color={colors.primary.white} />
        <Text style={styles.headerText}>Leyenda</Text>
        <MaterialIcons
          name={expanded ? 'keyboard-arrow-down' : 'keyboard-arrow-up'}
          size={isTablet ? 20 : 17}
          color={colors.primary.white}
        />
      </TouchableOpacity>

      {expanded && (
        <View style={styles.body} pointerEvents="none">
          {renderGroup('Sincronizados', SYNCED_ITEMS)}
          {renderGroup('Locales', LOCAL_ITEMS)}
        </View>
      )}
    </View>
  );
}
