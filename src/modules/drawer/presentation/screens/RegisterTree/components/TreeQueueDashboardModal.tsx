import React, { useMemo, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useCollabStore } from '@store/slices/collabSlice';
import { ALL_ROLES, ROLE_COLORS, ROLE_DISPLAY_NAMES } from '@modules/collab/collabConstants';
import { getMyQueueRoles, isQueueItemPendingFor, isQueueItemReady } from '@modules/collab/collabSession';
import { TreeQueueItem } from '@modules/collab/treeQueue';
import { COLLAB_UI, collabStyles, formatTimeAgo } from './collab/collabUi';

interface TreeQueueDashboardModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectTree: (queueId: string) => void;
  /** Solo para el líder. */
  onBatchSave?: () => void;
}

type Filter = 'all' | 'mine' | 'ready';

const stageText = (item: TreeQueueItem): string => {
  if (item.stage === 'completed') return isQueueItemReady(item) ? 'Listo para guardar' : 'Completo, con datos pendientes';
  const missing = ALL_ROLES.filter((role) => !item.completedSections[role]).map((role) => ROLE_DISPLAY_NAMES[role]);
  return `Falta: ${missing.join(' y ')}`;
};

/** Vista completa de la cola: resumen, filtros y acceso a cada árbol. */
const TreeQueueDashboardModal: React.FC<TreeQueueDashboardModalProps> = ({ visible, onClose, onSelectTree, onBatchSave }) => {
  const insets = useSafeAreaInsets();
  const { treeQueue, activeQueueId } = useCollabStore(useShallow((s) => ({ treeQueue: s.treeQueue, activeQueueId: s.activeQueueId })));
  const [filter, setFilter] = useState<Filter>('all');

  const { myRoles, mine, ready } = useMemo(() => {
    const roles = getMyQueueRoles();
    return {
      myRoles: roles,
      mine: treeQueue.filter((item) => isQueueItemPendingFor(item, roles)),
      ready: treeQueue.filter((item) => item.stage === 'completed'),
    };
  }, [treeQueue, visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = filter === 'mine' ? mine : filter === 'ready' ? ready : treeQueue;
  const filters: { key: Filter; label: string; count: number; hidden?: boolean }[] = [
    { key: 'all', label: 'Todos', count: treeQueue.length },
    { key: 'mine', label: 'Para mí', count: mine.length, hidden: myRoles.length === 0 },
    { key: 'ready', label: 'Completos', count: ready.length },
  ];

  const open = (queueId: string) => {
    onSelectTree(queueId);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.dismiss} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>Cola de árboles</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton} accessibilityLabel="Cerrar">
              <MaterialIcons name="close" size={22} color={COLLAB_UI.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.tiles}>
            <Tile value={treeQueue.length} label="en la cola" color={COLLAB_UI.text} />
            {myRoles.length > 0 ? <Tile value={mine.length} label="para ti" color={COLLAB_UI.info} /> : null}
            <Tile value={ready.length} label="completos" color={COLLAB_UI.success} />
          </View>

          <View style={styles.segmented}>
            {filters.filter((f) => !f.hidden).map((f) => (
              <TouchableOpacity
                key={f.key}
                style={[styles.segment, filter === f.key && styles.segmentActive]}
                onPress={() => setFilter(f.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: filter === f.key }}
              >
                <Text style={[styles.segmentText, filter === f.key && styles.segmentTextActive]}>{f.label} · {f.count}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <FlatList
            data={data}
            keyExtractor={(item) => item.queueId}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.empty}>
                <MaterialCommunityIcons name="tray-arrow-down" size={36} color={COLLAB_UI.subtle} />
                <Text style={collabStyles.caption}>
                  {filter === 'mine' ? 'No tienes árboles pendientes.' : filter === 'ready' ? 'Aún no hay árboles completos.' : 'La cola está vacía.'}
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const active = item.queueId === activeQueueId;
              const forMe = isQueueItemPendingFor(item, myRoles);
              return (
                <TouchableOpacity
                  style={[styles.row, active && styles.rowActive]}
                  onPress={() => open(item.queueId)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir ${item.label}`}
                >
                  <View style={styles.rowHeader}>
                    <Text style={styles.rowLabel}>{item.label}</Text>
                    {forMe ? <Text style={styles.forMe}>Para ti</Text> : null}
                    {active ? <Text style={styles.activeTag}>Abierto</Text> : null}
                    <Text style={styles.time}>{formatTimeAgo(item.createdAt)}</Text>
                  </View>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {item.form?.nombreComun || item.form?.especie || 'Sin identificar'}
                    {item.form?.sitio ? ` · ${item.form.sitio}` : ''}
                  </Text>
                  <View style={styles.roles}>
                    {ALL_ROLES.map((role) => {
                      const done = item.completedSections[role];
                      return (
                        <View key={role} style={[styles.rolePill, { borderColor: done ? ROLE_COLORS[role] : COLLAB_UI.border }]}>
                          <MaterialIcons
                            name={done ? 'check-circle' : 'radio-button-unchecked'}
                            size={12}
                            color={done ? ROLE_COLORS[role] : COLLAB_UI.subtle}
                          />
                          <Text style={[styles.rolePillText, done && { color: ROLE_COLORS[role] }]}>{ROLE_DISPLAY_NAMES[role]}</Text>
                        </View>
                      );
                    })}
                  </View>
                  <View style={styles.rowFooter}>
                    <Text style={[collabStyles.caption, styles.flex]} numberOfLines={1}>{stageText(item)}</Text>
                    {item.activeEditors?.length ? (
                      <Text style={collabStyles.caption} numberOfLines={1}>Editando: {item.activeEditors.join(', ')}</Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            }}
          />

          {onBatchSave && treeQueue.length > 0 ? (
            <View style={styles.footer}>
              <TouchableOpacity
                style={collabStyles.primaryButton}
                onPress={() => { onClose(); onBatchSave(); }}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons name="content-save-all" size={18} color={COLLAB_UI.onAccent} />
                <Text style={collabStyles.primaryText}>Guardar lote ({treeQueue.length})</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
};

const Tile = ({ value, label, color }: { value: number; label: string; color: string }) => (
  <View style={styles.tile}>
    <Text style={[styles.tileValue, { color }]}>{value}</Text>
    <Text style={collabStyles.caption}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: COLLAB_UI.overlay, justifyContent: 'flex-end' },
  dismiss: { flex: 1, minHeight: 40 },
  sheet: {
    maxHeight: '90%', backgroundColor: COLLAB_UI.sheet, borderTopLeftRadius: 26, borderTopRightRadius: 26,
    borderTopWidth: 1, borderColor: 'rgba(160, 230, 126, 0.14)',
  },
  handle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, marginTop: 10, backgroundColor: 'rgba(255,255,255,0.2)' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14 },
  title: { color: COLLAB_UI.text, fontSize: 19, fontWeight: '800' },
  closeButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: COLLAB_UI.cardStrong },
  tiles: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 14 },
  tile: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: COLLAB_UI.card, borderWidth: 1, borderColor: COLLAB_UI.border },
  tileValue: { fontSize: 22, fontWeight: '800' },
  segmented: { flexDirection: 'row', margin: 20, marginBottom: 10, padding: 3, borderRadius: 14, backgroundColor: COLLAB_UI.card },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 11 },
  segmentActive: { backgroundColor: COLLAB_UI.accent },
  segmentText: { color: COLLAB_UI.muted, fontSize: 12, fontWeight: '700' },
  segmentTextActive: { color: COLLAB_UI.onAccent, fontWeight: '800' },
  list: { flexGrow: 0 },
  listContent: { paddingHorizontal: 20, paddingBottom: 16, gap: 10 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 36 },
  row: { padding: 14, borderRadius: 16, gap: 8, backgroundColor: COLLAB_UI.card, borderWidth: 1, borderColor: COLLAB_UI.border },
  rowActive: { borderColor: COLLAB_UI.accent, backgroundColor: 'rgba(160, 230, 126, 0.08)' },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { color: COLLAB_UI.text, fontSize: 15, fontWeight: '800' },
  forMe: { color: COLLAB_UI.info, fontSize: 11, fontWeight: '800' },
  activeTag: { color: COLLAB_UI.accent, fontSize: 11, fontWeight: '800' },
  time: { marginLeft: 'auto', color: COLLAB_UI.subtle, fontSize: 11 },
  rowTitle: { color: COLLAB_UI.muted, fontSize: 13 },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rolePill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  rolePillText: { color: COLLAB_UI.subtle, fontSize: 11, fontWeight: '700' },
  rowFooter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  footer: { paddingHorizontal: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLLAB_UI.border },
});

export default TreeQueueDashboardModal;
