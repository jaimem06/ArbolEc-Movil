import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, useWindowDimensions, StyleProp, ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { createMapLegendStyles } from './MapLegend.styles';

type LegendItem = { color: string; label: string };

// Estado de revisión (paleta alineada con la web). Aplica a sincronizados y pendientes.
const STATUS_ITEMS: LegendItem[] = [
  { color: colors.treeMarkers.verified, label: 'Verificado' },
  { color: colors.treeMarkers.unverified, label: 'No verificado' },
  { color: colors.treeMarkers.toCorrect, label: 'Por corregir' },
  { color: colors.treeMarkers.corrected, label: 'Corrección aplicada' },
];

// Marcadores de registro.
const REGISTER_ITEMS: LegendItem[] = [
  { color: colors.treeMarkers.newRegistration, label: 'Último registro' },
  { color: colors.treeMarkers.registerDraft, label: 'Borrador' },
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

  // Anclada abajo: el cuadro se abre hacia arriba y el botón no se mueve, así se cierra con el
  // mismo toque (antes empujaba el botón hacia arriba).
  return (
    <View style={[styles.container, containerStyle]} pointerEvents="box-none">
      {expanded && (
        <View style={styles.body} pointerEvents="none">
          {renderGroup('Estado', STATUS_ITEMS)}
          {renderGroup('Registro', REGISTER_ITEMS)}
        </View>
      )}

      <TouchableOpacity
        style={[styles.header, expanded && styles.headerActive]}
        activeOpacity={0.85}
        onPress={() => setExpanded((value) => !value)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel="Leyenda de colores del mapa"
      >
        <MaterialIcons name="layers" size={isTablet ? 20 : 17} color={expanded ? colors.primary.dark : colors.primary.green} />
        <Text style={[styles.headerText, expanded && styles.headerTextActive]}>Leyenda</Text>
        <MaterialIcons
          name={expanded ? 'keyboard-arrow-down' : 'keyboard-arrow-up'}
          size={isTablet ? 22 : 19}
          color={expanded ? colors.primary.dark : colors.primary.white}
        />
      </TouchableOpacity>
    </View>
  );
}
