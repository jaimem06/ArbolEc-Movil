import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, globalTextStyles } from '@styles/theme';
import { useCollabStore } from '@store/slices/collabSlice';
import { TreeQueueItem } from '@modules/collab/treeQueue';
import { ROLE_COLORS } from '@modules/collab/collabConstants';

interface TreeQueueDashboardModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectTree: (queueId: string) => void;
}

const TreeQueueDashboardModal: React.FC<TreeQueueDashboardModalProps> = ({ visible, onClose, onSelectTree }) => {
  const { treeQueue, activeQueueId } = useCollabStore();

  const getStageColor = (item: TreeQueueItem) => {
    if (item.stage === 'completed') return colors.status.success;
    if (item.stage === 'queued') return colors.text.medium;
    if (item.stage === 'geo_pending') return ROLE_COLORS.georreferencial;
    if (!item.completedSections.dasometrico) return ROLE_COLORS.dasometrico;
    return ROLE_COLORS.fitosanitario;
  };

  const getStageName = (item: TreeQueueItem) => {
    if (item.stage === 'completed') return 'Completado';
    if (item.stage === 'queued') return 'En espera';
    if (item.stage === 'geo_pending') return 'Georreferencial';
    if (!item.completedSections.dasometrico) return 'Dasométrico';
    return 'Fitosanitario / Riesgos';
  };

  const pendingTrees = treeQueue.filter(t => t.stage !== 'completed');
  const completedTrees = treeQueue.filter(t => t.stage === 'completed');

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>Dashboard de Lote (Pipeline)</Text>
            <TouchableOpacity onPress={onClose} hitSlop={15}>
              <MaterialIcons name="close" size={24} color={colors.text.primary} />
            </TouchableOpacity>
          </View>

          <View style={styles.legendContainer}>
            <Text style={styles.legendTitle}>Leyenda de Estados:</Text>
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendCircle, { backgroundColor: ROLE_COLORS.georreferencial }]} />
                <Text style={styles.legendText}>Ubicación</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendCircle, { backgroundColor: ROLE_COLORS.dasometrico }]} />
                <Text style={styles.legendText}>Mediciones</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendCircle, { backgroundColor: ROLE_COLORS.fitosanitario }]} />
                <Text style={styles.legendText}>Salud</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendCircle, { backgroundColor: colors.status.success }]} />
                <Text style={styles.legendText}>Listo</Text>
              </View>
            </View>
          </View>

          <ScrollView style={styles.scrollArea}>
            <View style={styles.columnsContainer}>
              
              {/* Pendientes Column */}
              <View style={styles.column}>
                <View style={styles.columnHeader}>
                  <Text style={styles.columnTitle}>En Progreso ({pendingTrees.length})</Text>
                </View>
                {pendingTrees.map(tree => {
                  const color = getStageColor(tree);
                  return (
                    <TouchableOpacity
                      key={tree.queueId}
                      style={[
                        styles.treeCard, 
                        { borderLeftColor: color },
                        tree.queueId === activeQueueId && styles.activeCard
                      ]}
                      onPress={() => {
                        onSelectTree(tree.queueId);
                        onClose();
                      }}
                    >
                      <Text style={styles.treeLabel}>{tree.label}</Text>
                      <Text style={[styles.treeStatus, { color }]}>{getStageName(tree)}</Text>
                    </TouchableOpacity>
                  );
                })}
                {pendingTrees.length === 0 && (
                  <Text style={styles.emptyText}>No hay árboles pendientes</Text>
                )}
              </View>

              {/* Completados Column */}
              <View style={styles.column}>
                <View style={styles.columnHeader}>
                  <Text style={styles.columnTitle}>Completados ({completedTrees.length})</Text>
                </View>
                {completedTrees.map(tree => (
                  <TouchableOpacity
                    key={tree.queueId}
                    style={[
                      styles.treeCard, 
                      { borderLeftColor: colors.status.success },
                      tree.queueId === activeQueueId && styles.activeCard
                    ]}
                    onPress={() => {
                      onSelectTree(tree.queueId);
                      onClose();
                    }}
                  >
                    <Text style={styles.treeLabel}>{tree.label}</Text>
                    <Text style={[styles.treeStatus, { color: colors.status.success }]}>Listo para guardar</Text>
                  </TouchableOpacity>
                ))}
                {completedTrees.length === 0 && (
                  <Text style={styles.emptyText}>No hay árboles completados</Text>
                )}
              </View>

            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  container: {
    width: '100%',
    maxHeight: '90%',
    backgroundColor: '#fff',
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: colors.border.light,
  },
  title: {
    ...globalTextStyles.heading3,
    color: colors.primary.dark,
  },
  legendContainer: {
    padding: spacing.md,
    backgroundColor: '#fafafa',
    borderBottomWidth: 1,
    borderBottomColor: colors.border.light,
  },
  legendTitle: {
    ...globalTextStyles.bodySmall,
    fontWeight: 'bold',
    marginBottom: spacing.xs,
    color: colors.text.medium,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendCircle: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 4,
  },
  legendText: {
    ...globalTextStyles.bodySmall,
    color: colors.text.medium,
    fontSize: 10,
  },
  scrollArea: {
    padding: spacing.md,
  },
  columnsContainer: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  column: {
    flex: 1,
  },
  columnHeader: {
    marginBottom: spacing.sm,
    paddingBottom: spacing.xs,
    borderBottomWidth: 2,
    borderBottomColor: colors.border.light,
  },
  columnTitle: {
    ...globalTextStyles.bodyMedium,
    fontWeight: 'bold',
    color: colors.text.primary,
  },
  treeCard: {
    backgroundColor: '#fff',
    padding: spacing.sm,
    marginBottom: spacing.sm,
    shadowRadius: 2,
    elevation: 2,
  },
  activeCard: {
    backgroundColor: '#f0f8ff',
    borderColor: colors.accent.blue,
    borderWidth: 1,
  },
  treeLabel: {
    ...globalTextStyles.bodyMedium,
    fontWeight: '600',
    color: colors.text.primary,
  },
  treeStatus: {
    ...globalTextStyles.bodySmall,
    fontSize: 11,
    marginTop: 2,
    fontWeight: 'bold',
  },
  emptyText: {
    ...globalTextStyles.bodySmall,
    color: colors.text.tertiary,
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: spacing.md,
  },
});

export default TreeQueueDashboardModal;
