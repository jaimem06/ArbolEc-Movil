import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Keyboard,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { useCollabStore } from '@store/slices/collabSlice';
import { ObservationEntry, visibleObservations } from '@modules/collab/collabUtils';
import {
  addCollabObservation,
  canModifyObservation,
  deleteCollabObservation,
  editCollabObservation,
} from '@modules/collab/collabSession';
import { showConfirm } from '@components/Alerts';
import { COLLAB_UI, MemberAvatar, RoleBadge, formatTimeAgo } from './collab/collabUi';

const BUBBLE_SIZE = 54;
const EDIT_MARK_MS = 1000;

/**
 * Bitácora de observaciones: burbuja arrastrable + hoja inferior. En una sesión colaborativa las
 * notas se sincronizan con el equipo; en modo cola cada nota queda asociada a su árbol.
 */
export default function FloatingObservationButton() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { isTablet } = useScreenDimensions();
  const { observations, myName, pipelineMode, treeQueue, activeQueueId, draftQueueId, networkRole } = useCollabStore(useShallow((s) => ({
    observations: s.observations, myName: s.myName, pipelineMode: s.pipelineMode, treeQueue: s.treeQueue,
    activeQueueId: s.activeQueueId, draftQueueId: s.draftQueueId, networkRole: s.networkRole,
  })));

  const [isRendered, setIsRendered] = useState(false);
  const [text, setText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  const visible = useMemo(() => visibleObservations(observations), [observations]);
  const labels = useMemo(() => new Map(treeQueue.map((item) => [item.queueId, item.label])), [treeQueue]);

  // --- Límites de la burbuja (se actualizan al rotar) ---
  const footerHeight = (isTablet ? 65 : 60) + Math.max(24, insets.bottom);
  const limits = useRef({ top: 0, bottom: 0, left: 0, right: 0, width });
  limits.current = {
    top: insets.top + 12,
    bottom: height - BUBBLE_SIZE - footerHeight - 20,
    left: 12,
    right: width - BUBBLE_SIZE - 12,
    width,
  };
  const sheetMaxHeight = isTablet ? 700 : height * 0.78;

  const bubble = useRef(new Animated.ValueXY({ x: width - BUBBLE_SIZE - 12, y: height - BUBBLE_SIZE - insets.bottom - 140 })).current;
  // Mismo acceso que la versión anterior (probado en dispositivo): tras flattenOffset, _value es la posición.
  const readBubble = () => ({ x: (bubble.x as any)._value as number, y: (bubble.y as any)._value as number });
  const sheetY = useRef(new Animated.Value(height)).current;
  const keyboardHeight = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Al rotar, la burbuja vuelve dentro de la pantalla.
    const { x, y } = readBubble();
    bubble.setValue({
      x: x > width / 2 ? limits.current.right : limits.current.left,
      y: Math.max(limits.current.top, Math.min(limits.current.bottom, y)),
    });
  }, [width, height, bubble]);

  const bubblePan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5,
    onPanResponderGrant: () => {
      bubble.setOffset(readBubble());
      bubble.setValue({ x: 0, y: 0 });
    },
    onPanResponderMove: Animated.event([null, { dx: bubble.x, dy: bubble.y }], { useNativeDriver: false }),
    onPanResponderRelease: () => {
      bubble.flattenOffset();
      const { x, y } = readBubble();
      const l = limits.current;
      Animated.spring(bubble, {
        toValue: { x: x < l.width / 2 - BUBBLE_SIZE / 2 ? l.left : l.right, y: Math.max(l.top, Math.min(l.bottom, y)) },
        useNativeDriver: false,
        friction: 6,
        tension: 40,
      }).start();
    },
  })).current;

  const toggleSheet = (open: boolean) => {
    if (open) {
      setIsRendered(true);
      Animated.spring(sheetY, { toValue: 0, useNativeDriver: false, friction: 8, tension: 40 }).start();
      return;
    }
    Keyboard.dismiss();
    Animated.spring(sheetY, { toValue: height, useNativeDriver: false, friction: 8, tension: 40 })
      // Guard `finished`: setState tras animación interrumpida por desmontaje crashea (useInsertionEffect).
      .start(({ finished }) => { if (finished) setIsRendered(false); });
  };

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => {
      Animated.timing(keyboardHeight, { toValue: e.endCoordinates.height, duration: Platform.OS === 'ios' ? e.duration : 220, useNativeDriver: false }).start();
    });
    const hide = Keyboard.addListener(hideEvent, (e) => {
      Animated.timing(keyboardHeight, { toValue: 0, duration: Platform.OS === 'ios' ? e.duration : 220, useNativeDriver: false }).start();
    });
    return () => { show.remove(); hide.remove(); };
  }, [keyboardHeight]);

  const sheetPan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 5,
    onPanResponderGrant: () => {
      Keyboard.dismiss();
      sheetY.setOffset((sheetY as any)._value);
      sheetY.setValue(0);
    },
    onPanResponderMove: (_, g) => { if (g.dy > 0) sheetY.setValue(g.dy); },
    onPanResponderRelease: (_, g) => {
      sheetY.flattenOffset();
      if (g.vy > 1 || g.dy > 160) toggleSheet(false);
      else Animated.spring(sheetY, { toValue: 0, useNativeDriver: false, friction: 8, tension: 40 }).start();
    },
  })).current;

  const submit = () => {
    if (!text.trim()) return;
    if (editingId) editCollabObservation(editingId, text);
    else addCollabObservation(text);
    setEditingId(null);
    setText('');
  };

  const startEdit = (entry: ObservationEntry) => {
    setEditingId(entry.id);
    setText(entry.text);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setText('');
  };

  const remove = async (entry: ObservationEntry) => {
    const confirmed = await showConfirm({
      title: 'Borrar observación',
      message: networkRole === 'none' ? '¿Quieres borrar esta observación?' : 'Se borrará también en los teléfonos del equipo.',
      confirmText: 'Borrar',
      cancelText: 'Cancelar',
      variant: 'error',
    });
    if (!confirmed) return;
    if (editingId === entry.id) cancelEdit();
    deleteCollabObservation(entry.id);
  };

  const tagOf = (entry: ObservationEntry): string | null => {
    if (!pipelineMode) return null;
    if (!entry.queueId) return 'General';
    if (entry.queueId === draftQueueId) return 'Árbol en curso';
    return labels.get(entry.queueId) ?? 'Árbol guardado';
  };

  const currentTarget = pipelineMode
    ? (activeQueueId ? labels.get(activeQueueId) : null)
    : null;

  return (
    <>
      <Animated.View
        {...bubblePan.panHandlers}
        style={[styles.bubbleContainer, { transform: bubble.getTranslateTransform(), display: isRendered ? 'none' : 'flex' }]}
      >
        <TouchableOpacity
          style={styles.bubble}
          activeOpacity={0.85}
          onPress={() => toggleSheet(true)}
          accessibilityRole="button"
          accessibilityLabel={`Bitácora de observaciones, ${visible.length} notas`}
        >
          <MaterialCommunityIcons name="message-text-outline" size={25} color={COLLAB_UI.text} />
          {visible.length > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{visible.length > 9 ? '9+' : visible.length}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </Animated.View>

      {isRendered ? (
        <Animated.View
          style={[styles.backdrop, { opacity: sheetY.interpolate({ inputRange: [0, sheetMaxHeight], outputRange: [1, 0], extrapolate: 'clamp' }) }]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => toggleSheet(false)} accessibilityLabel="Cerrar bitácora" />
        </Animated.View>
      ) : null}

      <Animated.View
        style={[
          styles.sheet,
          { maxHeight: sheetMaxHeight, transform: [{ translateY: sheetY }] },
          { paddingBottom: Animated.add(keyboardHeight, Math.max(16, insets.bottom + 8)) as any },
        ]}
        pointerEvents={isRendered ? 'auto' : 'none'}
      >
        <View {...sheetPan.panHandlers} style={styles.sheetHeader}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <MaterialCommunityIcons name="forum-outline" size={22} color={COLLAB_UI.accent} />
            <View style={styles.flex}>
              <Text style={styles.title}>Bitácora de observaciones</Text>
              <Text style={styles.subtitle}>
                {networkRole === 'none'
                  ? 'Se agregan al comentario del árbol al guardarlo.'
                  : currentTarget ? `Las nuevas notas irán a ${currentTarget}.` : 'Compartida con el equipo.'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => toggleSheet(false)} style={styles.closeButton} accessibilityLabel="Cerrar">
              <MaterialIcons name="close" size={22} color={COLLAB_UI.text} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => { if (!editingId) scrollRef.current?.scrollToEnd({ animated: true }); }}
          keyboardShouldPersistTaps="handled"
        >
          {visible.length === 0 ? (
            <View style={styles.empty}>
              <MaterialCommunityIcons name="message-text-outline" size={44} color="rgba(255,255,255,0.15)" />
              <Text style={styles.emptyText}>Sin observaciones todavía. Anota lo que veas del árbol.</Text>
            </View>
          ) : visible.map((entry) => {
            const editable = canModifyObservation(entry);
            const edited = (entry.updatedAt ?? entry.timestamp) - entry.timestamp > EDIT_MARK_MS;
            const tag = tagOf(entry);
            const mine = entry.author === myName;
            return (
              <View key={entry.id} style={[styles.item, editingId === entry.id && styles.itemEditing]}>
                <MemberAvatar name={entry.author} role={entry.authorRole} size={32} />
                <View style={styles.flex}>
                  <View style={styles.itemHeader}>
                    <Text style={styles.author} numberOfLines={1}>{mine ? 'Tú' : entry.author}</Text>
                    {entry.authorRole ? <RoleBadge role={entry.authorRole} compact /> : null}
                    <Text style={styles.time}>{formatTimeAgo(entry.updatedAt ?? entry.timestamp)}{edited ? ' · editado' : ''}</Text>
                  </View>
                  <Text style={styles.itemText}>{entry.text}</Text>
                  {tag || editable ? (
                    <View style={styles.itemFooter}>
                      {tag ? <Text style={styles.tag}>{tag}</Text> : <View />}
                      {editable ? (
                        <View style={styles.actions}>
                          <TouchableOpacity onPress={() => startEdit(entry)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Editar observación">
                            <MaterialIcons name="edit" size={17} color={COLLAB_UI.muted} />
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => remove(entry)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Borrar observación">
                            <MaterialIcons name="delete-outline" size={18} color={COLLAB_UI.danger} />
                          </TouchableOpacity>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </ScrollView>

        {editingId ? (
          <View style={styles.editingBar}>
            <MaterialIcons name="edit" size={15} color={COLLAB_UI.warning} />
            <Text style={styles.editingText}>Editando observación</Text>
            <TouchableOpacity onPress={cancelEdit}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.inputArea}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder="Escribe una observación…"
            placeholderTextColor={COLLAB_UI.subtle}
            multiline
            cursorColor={COLLAB_UI.accent}
            maxLength={500}
          />
          <TouchableOpacity
            style={[styles.send, !text.trim() && styles.sendDisabled]}
            onPress={submit}
            disabled={!text.trim()}
            accessibilityRole="button"
            accessibilityLabel={editingId ? 'Guardar cambios' : 'Enviar observación'}
          >
            <MaterialIcons name={editingId ? 'check' : 'send'} size={20} color={text.trim() ? COLLAB_UI.onAccent : COLLAB_UI.subtle} />
          </TouchableOpacity>
        </View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bubbleContainer: { position: 'absolute', top: 0, left: 0, zIndex: 9999 },
  bubble: {
    width: BUBBLE_SIZE, height: BUBBLE_SIZE, borderRadius: BUBBLE_SIZE / 2,
    backgroundColor: '#1E3B4F', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: COLLAB_UI.accent, elevation: 14,
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
  },
  badge: {
    position: 'absolute', top: -4, right: -4, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 4,
    backgroundColor: COLLAB_UI.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#1E3B4F',
  },
  badgeText: { color: COLLAB_UI.onAccent, fontSize: 11, fontWeight: '800' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: COLLAB_UI.overlay, zIndex: 990 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 1000, elevation: 20,
    backgroundColor: COLLAB_UI.sheet, borderTopLeftRadius: 26, borderTopRightRadius: 26,
    borderTopWidth: 1, borderColor: 'rgba(160, 230, 126, 0.14)',
  },
  sheetHeader: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10 },
  handle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, marginBottom: 12, backgroundColor: 'rgba(255,255,255,0.2)' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: COLLAB_UI.text, fontSize: 18, fontWeight: '800' },
  subtitle: { color: COLLAB_UI.subtle, fontSize: 12, marginTop: 1 },
  closeButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: COLLAB_UI.cardStrong },
  list: { flexGrow: 0, flexShrink: 1 },
  listContent: { paddingHorizontal: 16, paddingVertical: 6, gap: 10 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 36 },
  emptyText: { color: COLLAB_UI.subtle, fontSize: 14, textAlign: 'center', paddingHorizontal: 30 },
  item: {
    flexDirection: 'row', gap: 10, padding: 12, borderRadius: 16,
    backgroundColor: COLLAB_UI.card, borderWidth: 1, borderColor: COLLAB_UI.border,
  },
  itemEditing: { borderColor: 'rgba(251, 191, 36, 0.6)' },
  itemHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  author: { color: COLLAB_UI.text, fontSize: 13, fontWeight: '800', maxWidth: '45%' },
  time: { marginLeft: 'auto', color: COLLAB_UI.subtle, fontSize: 11 },
  itemText: { color: COLLAB_UI.text, fontSize: 14, lineHeight: 20, marginTop: 4 },
  itemFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  tag: {
    color: COLLAB_UI.info, fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2,
    borderRadius: 999, backgroundColor: 'rgba(125, 211, 252, 0.12)', overflow: 'hidden',
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  editingBar: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 16, marginTop: 6,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: 'rgba(251, 191, 36, 0.12)',
  },
  editingText: { flex: 1, color: COLLAB_UI.warning, fontSize: 12, fontWeight: '700' },
  cancelText: { color: COLLAB_UI.text, fontSize: 12, fontWeight: '800' },
  inputArea: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginHorizontal: 16, marginTop: 8, padding: 5,
    borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: COLLAB_UI.border,
  },
  input: { flex: 1, color: COLLAB_UI.text, minHeight: 44, maxHeight: 120, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: COLLAB_UI.accent },
  sendDisabled: { backgroundColor: 'rgba(255,255,255,0.1)' },
});
