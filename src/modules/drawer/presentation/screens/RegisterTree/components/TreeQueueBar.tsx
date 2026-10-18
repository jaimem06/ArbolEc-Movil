import React, { memo, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useCollabStore } from '@store/slices/collabSlice';
import { QUEUE_WARNING_THRESHOLD } from '@modules/collab/collabConstants';
import { getMyQueueRoles, isQueueItemPendingFor } from '@modules/collab/collabSession';
import { initialsOf } from '@modules/collab/collabUtils';
import { TreeQueueItem } from '@modules/collab/treeQueue';
import TreeQueueDashboardModal from './TreeQueueDashboardModal';
import { COLLAB_UI, SectionProgress } from './collab/collabUi';

interface TreeQueueBarProps {
  onSelectTree: (queueId: string) => void;
  onBatchSave: () => void;
}

const subtitleOf = (item: TreeQueueItem) => item.form?.nombreComun || item.form?.especie || item.form?.sitio || 'Sin identificar';

const QueueChip = memo(function QueueChip({
  item, active, forMe, onPress,
}: { item: TreeQueueItem; active: boolean; forMe: boolean; onPress: (id: string) => void }) {
  const done = item.stage === 'completed';
  const editors = item.activeEditors || [];
  return (
    <TouchableOpacity
      style={[styles.chip, active && styles.chipActive, done && styles.chipDone]}
      onPress={() => onPress(item.queueId)}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`${item.label}, ${subtitleOf(item)}${done ? ', completo' : ''}${forMe ? ', pendiente para ti' : ''}`}
    >
      <View style={styles.chipHeader}>
        {done
          ? <MaterialIcons name="check-circle" size={14} color={COLLAB_UI.success} />
          : forMe ? <View style={styles.forMeDot} /> : null}
        <Text style={styles.chipLabel} numberOfLines={1}>{item.label}</Text>
        {editors.length > 0 ? (
          <View style={styles.editors}>
            {editors.slice(0, 2).map((editor) => (
              <View key={editor} style={styles.editor}>
                <Text style={styles.editorText}>{initialsOf(editor)}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      <Text style={styles.chipSubtitle} numberOfLines={1}>{subtitleOf(item)}</Text>
      <SectionProgress completed={item.completedSections} height={3} />
    </TouchableOpacity>
  );
});

/** Cola del modo pipeline: árboles en curso, pendientes propios y guardado en lote. */
const TreeQueueBar: React.FC<TreeQueueBarProps> = ({ onSelectTree, onBatchSave }) => {
  const { treeQueue, activeQueueId, pipelineMode, networkRole, roleLocks, myName, specializedRole } = useCollabStore(useShallow((s) => ({
    treeQueue: s.treeQueue, activeQueueId: s.activeQueueId, pipelineMode: s.pipelineMode,
    networkRole: s.networkRole, roleLocks: s.roleLocks, myName: s.myName, specializedRole: s.specializedRole,
  })));
  const [dashboardVisible, setDashboardVisible] = useState(false);

  const { myRoles, pendingForMe, ready } = useMemo(() => {
    const roles = getMyQueueRoles();
    return {
      myRoles: roles,
      pendingForMe: treeQueue.filter((item) => isQueueItemPendingFor(item, roles)).length,
      ready: treeQueue.filter((item) => item.stage === 'completed').length,
    };
    // roleLocks/myName/specializedRole definen mis roles aunque no se lean aquí directamente.
  }, [treeQueue, roleLocks, myName, specializedRole]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!pipelineMode) return null;

  const isMaster = networkRole === 'master';
  const isLarge = treeQueue.length >= QUEUE_WARNING_THRESHOLD;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.queueButton}
          onPress={() => setDashboardVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Ver la cola completa"
        >
          <MaterialCommunityIcons name="tray-full" size={16} color={COLLAB_UI.accent} />
          <Text style={styles.queueText}>Cola · {treeQueue.length}</Text>
          <MaterialIcons name="expand-more" size={16} color={COLLAB_UI.muted} />
        </TouchableOpacity>

        <View style={styles.counters}>
          {myRoles.length > 0 ? (
            <Text style={[styles.counter, pendingForMe > 0 && { color: COLLAB_UI.info }]}>
              {pendingForMe} para ti
            </Text>
          ) : null}
          <Text style={[styles.counter, ready > 0 && { color: COLLAB_UI.success }]}>{ready} listos</Text>
        </View>

        {isMaster && treeQueue.length > 0 ? (
          <TouchableOpacity style={styles.saveButton} onPress={onBatchSave} accessibilityRole="button">
            <MaterialCommunityIcons name="content-save-all" size={15} color={COLLAB_UI.onAccent} />
            <Text style={styles.saveText}>Guardar lote</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {isLarge ? (
        <View style={styles.warning}>
          <MaterialIcons name="warning-amber" size={14} color={COLLAB_UI.warning} />
          <Text style={styles.warningText}>
            {isMaster ? 'Cola grande: guarda el lote para no acumular datos.' : 'Cola grande: el líder debería guardar el lote.'}
          </Text>
        </View>
      ) : null}

      {treeQueue.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          {treeQueue.map((item) => (
            <QueueChip
              key={item.queueId}
              item={item}
              active={item.queueId === activeQueueId}
              forMe={isQueueItemPendingFor(item, myRoles)}
              onPress={onSelectTree}
            />
          ))}
        </ScrollView>
      ) : (
        <Text style={styles.empty}>
          {isMaster ? 'Llena un árbol y toca "Enviar a la cola" para repartirlo al equipo.' : 'La cola está vacía. Los árboles del líder aparecerán aquí.'}
        </Text>
      )}

      <TreeQueueDashboardModal
        visible={dashboardVisible}
        onClose={() => setDashboardVisible(false)}
        onSelectTree={onSelectTree}
        onBatchSave={isMaster ? onBatchSave : undefined}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLLAB_UI.sheetHeader,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLLAB_UI.border,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  queueButton: {
    flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 999, backgroundColor: COLLAB_UI.cardStrong,
  },
  queueText: { color: COLLAB_UI.text, fontSize: 12, fontWeight: '800' },
  counters: { flex: 1, flexDirection: 'row', gap: 10 },
  counter: { color: COLLAB_UI.subtle, fontSize: 12, fontWeight: '700' },
  saveButton: {
    flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 7,
    borderRadius: 999, backgroundColor: COLLAB_UI.accent,
  },
  saveText: { color: COLLAB_UI.onAccent, fontSize: 12, fontWeight: '800' },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14 },
  warningText: { color: COLLAB_UI.warning, fontSize: 11, fontWeight: '700', flex: 1 },
  scroll: { gap: 8, paddingHorizontal: 12 },
  chip: {
    width: 128, gap: 4, padding: 9, borderRadius: 14,
    backgroundColor: COLLAB_UI.card, borderWidth: 1.5, borderColor: COLLAB_UI.border,
  },
  chipActive: { borderColor: COLLAB_UI.accent, backgroundColor: 'rgba(160, 230, 126, 0.1)' },
  chipDone: { borderColor: 'rgba(74, 222, 128, 0.4)' },
  chipHeader: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipLabel: { flex: 1, color: COLLAB_UI.text, fontSize: 12, fontWeight: '800' },
  chipSubtitle: { color: COLLAB_UI.muted, fontSize: 11 },
  forMeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLLAB_UI.info },
  editors: { flexDirection: 'row' },
  editor: {
    width: 18, height: 18, borderRadius: 9, marginLeft: -4, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLLAB_UI.accent, borderWidth: 1.5, borderColor: COLLAB_UI.sheetHeader,
  },
  editorText: { color: COLLAB_UI.onAccent, fontSize: 8, fontWeight: '800' },
  empty: { color: COLLAB_UI.subtle, fontSize: 12, paddingHorizontal: 14 },
});

export default TreeQueueBar;
