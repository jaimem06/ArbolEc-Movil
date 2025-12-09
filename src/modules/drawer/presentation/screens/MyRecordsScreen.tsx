import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl, StyleSheet, Alert, LayoutAnimation, Platform, UIManager } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, globalComponentStyles, borderRadius, shadows, theme } from '@styles/theme';
import { getLocalTrees, deleteLocalTree } from './RegisterTree/data/localTreeService';

// Habilitar LayoutAnimation para Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const DetailRow = ({ label, value }: { label: string, value: string | null | undefined }) => {
  if (!value) return null;
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}:</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
};

const SectionHeader = ({ title, icon }: { title: string, icon: any }) => (
  <View style={styles.sectionHeader}>
    <MaterialIcons name={icon} size={14} color={colors.primary.dark} />
    <Text style={styles.sectionTitle}>{title}</Text>
  </View>
);

// Componente individual para cada registro para manejar su propio estado de expansión
const RecordItem = ({ item, onDelete }: { item: any, onDelete: (id: number) => void }) => {
  const [expanded, setExpanded] = useState(false);

  const toggleExpand = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded(!expanded);
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity activeOpacity={0.8} onPress={toggleExpand}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1, marginRight: spacing.md }}>
            <Text style={styles.speciesText}>
              {item.especie || 'Especie desconocida'}
            </Text>
            <Text style={styles.commonNameText}>
              {item.nombreComun || 'Nombre común no registrado'}
            </Text>

            <View style={styles.locationContainer}>
              <MaterialIcons name="place" size={14} color={colors.text.medium} />
              <Text style={styles.locationText} numberOfLines={1}>
                {item.sitio} • {item.parroquia}
              </Text>
            </View>
          </View>

          <View style={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <TouchableOpacity
              onPress={() => onDelete(item.id)}
              style={styles.deleteButton}
            >
              <MaterialIcons name="delete-outline" size={20} color={colors.status.error} />
            </TouchableOpacity>
            <MaterialIcons
              name={expanded ? "expand-less" : "expand-more"}
              size={24}
              color={colors.text.medium}
              style={{ marginTop: 8 }}
            />
          </View>
        </View>

        {/* Resumen inferior siempre visible (Fecha y Estado) */}
        {!expanded && (
          <View style={styles.footerSummary}>
            <Text style={styles.dateText}>
              {new Date(item.fechaRegistro).toLocaleDateString()}
            </Text>
            <View style={styles.statusBadge}>
              <Text style={styles.statusText}>PENDIENTE</Text>
            </View>
          </View>
        )}
      </TouchableOpacity>

      {/* Contenido Expandible */}
      {expanded && (
        <View style={styles.expandedContent}>
          {/* Ubicación */}
          <SectionHeader title="Ubicación" icon="location-on" />
          <DetailRow label="Tipo de Sitio" value={item.tipoSitio} />
          <DetailRow label="Sección" value={item.seccion} />
          <DetailRow label="Latitud" value={item.lat} />
          <DetailRow label="Longitud" value={item.lng} />
          <DetailRow label="Altitud" value={item.altitud ? `${item.altitud} m` : null} />

          {/* Taxonomía */}
          <View style={styles.divider} />
          <SectionHeader title="Taxonomía" icon="park" />
          <DetailRow label="Familia" value={item.familia} />
          <DetailRow label="Colector" value={item.colector} />
          <DetailRow label="Comentario" value={item.comentario} />

          {/* Mediciones */}
          <View style={styles.divider} />
          <SectionHeader title="Mediciones" icon="straighten" />
          <View style={styles.gridContainer}>
            <View style={{ flex: 1 }}>
              <DetailRow label="Altura Total" value={`${item.alturaTotal} m`} />
              <DetailRow label="DAP" value={`${item.diametro} cm`} />
              <DetailRow label="Copa N-S" value={`${item.copaNS} m`} />
            </View>
            <View style={{ flex: 1 }}>
              <DetailRow label="Alt. Com." value={`${item.alturaComercial} m`} />
              <DetailRow label="Follaje" value={`${item.follaje}%`} />
              <DetailRow label="Copa E-O" value={`${item.copaEO} m`} />
            </View>
          </View>
          <DetailRow label="Madurez" value={item.madurez} />
          <DetailRow label="Estado" value={item.estadoActual} />

          {/* Fitosanitario (Solo si hay datos relevantes) */}
          {(item.tipoEnfermedad || item.plagas || item.problemasFisicos) && (
            <>
              <View style={styles.divider} />
              <SectionHeader title="Salud" icon="medical-services" />
              <DetailRow label="Enfermedad" value={item.tipoEnfermedad} />
              <DetailRow label="Plagas" value={item.plagas} />
              <DetailRow label="Problemas Físicos" value={item.problemasFisicos} />
            </>
          )}

          <View style={styles.footerExpanded}>
            <Text style={styles.dateText}>
              Registrado: {new Date(item.fechaRegistro).toLocaleString()}
            </Text>
            <View style={styles.statusBadge}>
              <Text style={styles.statusText}>PENDIENTE DE SINCRONIZACIÓN</Text>
            </View>
          </View>

        </View>
      )}
    </View>
  );
};

export default function MyRecordsScreen({ navigation, onToggleDrawer }: any) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRecords = async () => {
    setLoading(true);
    const data = await getLocalTrees();
    setRecords(data);
    setLoading(false);
  };

  useFocusEffect(
    useCallback(() => {
      loadRecords();
    }, [])
  );

  const handleDelete = (id: number) => {
    Alert.alert(
      "Eliminar registro",
      "¿Estás seguro de que deseas eliminar este árbol de tu base de datos local?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteLocalTree(id);
              loadRecords(); // Reload list
            } catch (error) {
              Alert.alert("Error", "No se pudo eliminar el registro.");
            }
          }
        }
      ]
    );
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: colors.background.primary }}>
        {/* Use primary (dark) for header safe area to match header bar if we want contrast, 
             OR use white if we want full light theme. 
             Since headerBar is usually dark in this app, let's keep the top safe area dark 
             but change the rest. Or let's make the header bar light too? 
             The user asked for "fondo a color claro". Let's make the main container light.
         */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onToggleDrawer} style={styles.menuButton}>
            <MaterialIcons name="menu" size={24} color={colors.primary.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Mis Registros</Text>
          <View style={{ width: 40 }} />
        </View>
      </SafeAreaView>

      <View style={styles.contentContainer}>
        <FlatList
          data={records}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => <RecordItem item={item} onDelete={handleDelete} />}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100 }}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialIcons name="inventory-2" size={64} color={colors.text.medium} />
              <Text style={styles.emptyText}>
                No tienes registros guardados localmente.
              </Text>
              <TouchableOpacity
                style={styles.createButton}
                onPress={() => navigation.navigate('RegisterTree')}
              >
                <Text style={styles.createButtonText}>Registrar Árbol</Text>
              </TouchableOpacity>
            </View>
          }
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={loadRecords} tintColor={colors.primary.dark} colors={[colors.primary.dark]} />
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5', // Light background
  },
  contentContainer: {
    flex: 1,
    backgroundColor: '#F5F5F5', // Light background
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.primary.dark, // Keep header dark for contrast
  },
  headerTitle: {
    ...globalTextStyles.heading3,
    color: colors.primary.white,
  },
  menuButton: {
    padding: spacing.sm,
    borderRadius: borderRadius.sm,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  // Card Styles
  card: {
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
    ...shadows.sm,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.md,
  },
  speciesText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary.dark,
    marginBottom: 2,
  },
  commonNameText: {
    fontSize: 14,
    color: colors.text.dark,
    fontWeight: '500',
    marginBottom: 4,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  locationText: {
    fontSize: 12,
    color: colors.text.medium,
  },
  deleteButton: {
    padding: 4,
    marginBottom: 4,
  },
  footerSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    paddingTop: 0,
  },
  dateText: {
    fontSize: 11,
    color: colors.text.medium,
  },
  statusBadge: {
    backgroundColor: 'rgba(255, 152, 0, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 152, 0, 0.3)',
  },
  statusText: {
    fontSize: 10,
    color: '#E65100', // Darker orange for better readability on light bg
    fontWeight: '700',
  },
  // Expanded Styles
  expandedContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: '#FAFAFA', // Slightly different bg for expanded area
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
    paddingTop: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary.dark,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  detailLabel: {
    fontSize: 12,
    color: colors.text.medium,
    flex: 1,
  },
  detailValue: {
    fontSize: 12,
    color: colors.text.dark,
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(0,0,0,0.05)',
    marginVertical: spacing.md,
  },
  gridContainer: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  footerExpanded: {
    marginTop: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
  },
  // Empty State
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xl * 2,
  },
  emptyText: {
    color: colors.text.medium, // Darker text for light theme
    marginTop: spacing.md,
    textAlign: 'center',
  },
  createButton: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary.dark,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.base,
    ...shadows.sm,
  },
  createButtonText: {
    color: colors.primary.green,
    fontWeight: 'bold',
  },
});
