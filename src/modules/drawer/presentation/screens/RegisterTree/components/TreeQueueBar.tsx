import React, { useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated } from 'react-native';
import { useCollabStore } from '@store/slices/collabSlice';
import { colors, spacing, borderRadius, globalTextStyles } from '@styles/theme';
import { ROLE_COLORS, QUEUE_WARNING_THRESHOLD } from '@modules/collab/collabConstants';
import { MaterialIcons } from '@expo/vector-icons';
import { TreeQueueItem } from '@modules/collab/treeQueue';
import TreeQueueDashboardModal from './TreeQueueDashboardModal';

interface TreeQueueBarProps {
  onSelectTree: (queueId: string) => void;
  onBatchSave: () => void;
}

const getStageColor = (item: TreeQueueItem, isActive: boolean) => {
  if (isActive) return colors.primary.green;
  if (item.stage === 'completed') return colors.status.success;
  if (item.stage === 'queued') return colors.text.medium;
  if (item.stage === 'geo_pending') return ROLE_COLORS.georreferencial;
  
  if (!item.completedSections.dasometrico) return ROLE_COLORS.dasometrico;
  return ROLE_COLORS.fitosanitario;
};

const getStageIcon = (item: TreeQueueItem) => {
  if (item.stage === 'completed') return 'check-circle';
  if (item.stage === 'queued') return 'hourglass-empty';
  if (item.stage === 'geo_pending') return 'map';
  if (!item.completedSections.dasometrico) return 'straighten';
  return 'bug-report';
};

const TreeQueueBar: React.FC<TreeQueueBarProps> = ({ onSelectTree, onBatchSave }) => {
  const { treeQueue, activeQueueId, pipelineMode, networkRole } = useCollabStore();
  const [dashboardVisible, setDashboardVisible] = React.useState(false);
  const warningOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (pipelineMode && treeQueue.length >= QUEUE_WARNING_THRESHOLD) {
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(warningOpacity, { toValue: 1, duration: 1000, useNativeDriver: true }),
          Animated.timing(warningOpacity, { toValue: 0.3, duration: 1000, useNativeDriver: true })
        ])
      );
      animation.start();
      return () => animation.stop();
    } else {
      warningOpacity.stopAnimation();
      warningOpacity.setValue(0);
    }
  }, [pipelineMode, treeQueue.length, warningOpacity]);

  if (!pipelineMode) return null;

  const isWarning = treeQueue.length >= QUEUE_WARNING_THRESHOLD;

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.warningBg, { opacity: warningOpacity }]} />
      
      <View style={styles.header}>
        <TouchableOpacity style={styles.dashboardBtn} onPress={() => setDashboardVisible(true)}>
          <MaterialIcons name="dashboard" size={18} color={colors.primary.dark} />
          <Text style={styles.title}>
            Cola: {treeQueue.length} {treeQueue.length === 1 ? 'árbol' : 'árboles'}
          </Text>
        </TouchableOpacity>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {isWarning && (
            <Text style={styles.warningText}>⚠️ Considera guardar lote</Text>
          )}
          {networkRole === 'master' && treeQueue.length > 0 && (
            <TouchableOpacity style={styles.batchSaveBtn} onPress={onBatchSave}>
              <MaterialIcons name="save-alt" size={14} color={colors.primary.dark} />
              <Text style={styles.batchSaveText}>Guardar Lote</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {treeQueue.map((item) => {
          const isActive = item.queueId === activeQueueId;
          const color = getStageColor(item, isActive);
          const iconName = getStageIcon(item);

          return (
            <TouchableOpacity
              key={item.queueId}
              style={[
                styles.chip,
                { borderColor: color, backgroundColor: isActive ? `${color}20` : '#fff' },
                isActive && styles.activeChip
              ]}
              onPress={() => onSelectTree(item.queueId)}
            >
              <MaterialIcons name={iconName} size={16} color={color} style={styles.icon} />
              <Text style={[styles.chipText, { color }]}>{item.label}</Text>
              
              {item.activeEditors && item.activeEditors.length > 0 && (
                <View style={styles.editorBadge}>
                  <Text style={styles.editorText}>{item.activeEditors[0][0]}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <TreeQueueDashboardModal 
        visible={dashboardVisible} 
        onClose={() => setDashboardVisible(false)} 
        onSelectTree={onSelectTree}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#f5f5f5',
    borderTopWidth: 1,
    borderTopColor: colors.border.light,
    paddingVertical: spacing.xs,
    position: 'relative',
    overflow: 'hidden',
  },
  warningBg: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.status.warning,
    opacity: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.xs,
  },
  dashboardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: borderRadius.sm,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border.light,
  },
  title: {
    ...globalTextStyles.bodySmall,
    fontWeight: 'bold',
    color: colors.text.medium,
  },
  warningText: {
    ...globalTextStyles.bodySmall,
    color: colors.status.error,
    fontWeight: 'bold',
    fontSize: 10,
  },
  scrollContent: {
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    minWidth: 80,
  },
  activeChip: {
    borderWidth: 2,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
  },
  icon: {
    marginRight: 4,
  },
  chipText: {
    ...globalTextStyles.bodySmall,
    fontWeight: 'bold',
    fontSize: 11,
  },
  editorBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: colors.primary.dark,
    width: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editorText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: 'bold',
  },
  batchSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.green,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
    gap: 4,
  },
  batchSaveText: {
    color: colors.primary.dark,
    fontSize: 10,
    fontWeight: 'bold',
  }
});

export default TreeQueueBar;
