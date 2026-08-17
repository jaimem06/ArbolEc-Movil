import React, { useState, useEffect, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, TextInput, Text, Platform, Pressable, Keyboard, Dimensions, Animated, PanResponder, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, globalTextStyles, shadows, typography } from '@styles/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScreenDimensions } from '../../../hooks/useScreenDimensions';
import { useCollabStore } from '@store/slices/collabSlice';
import CollabManager from '@modules/collab/CollabManager';
import { roleDisplayName } from '@modules/collab/collabUtils';

interface Props {}

const BUBBLE_SIZE = 52;
const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');

const handleDismissKeyboard = () => {
  Keyboard.dismiss();
};

const generateId = () => Date.now().toString(36) + Math.random().toString(36).substring(2);

export default function FloatingObservationButton(props: Props) {
  const [isRendered, setIsRendered] = useState(false);
  const [newText, setNewText] = useState('');
  const insets = useSafeAreaInsets();
  const { isTablet } = useScreenDimensions();
  
  const { observations, addObservation, removeObservation, updateObservation, myName, specializedRole, sessionActive } = useCollabStore();
  const [editingId, setEditingId] = useState<string | null>(null);

  const bubblePosition = useRef(new Animated.ValueXY({
    x: SCREEN_WIDTH - BUBBLE_SIZE - spacing.md,
    y: SCREEN_HEIGHT - BUBBLE_SIZE - insets.bottom - 120
  })).current;
  
  const sheetTranslateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const keyboardHeight = useRef(new Animated.Value(0)).current;

  const FOOTER_APPROX_HEIGHT = (isTablet ? 65 : 60) + Math.max(24, insets.bottom);
  const SHEET_MAX_HEIGHT = isTablet ? 700 : SCREEN_HEIGHT * 0.75;

  const TOP_LIMIT = insets.top + spacing.md;
  const BOTTOM_LIMIT = SCREEN_HEIGHT - BUBBLE_SIZE - FOOTER_APPROX_HEIGHT - 20;
  const LEFT_LIMIT = spacing.md;
  const RIGHT_LIMIT = SCREEN_WIDTH - BUBBLE_SIZE - spacing.md;

  const bubblePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 5 || Math.abs(gestureState.dy) > 5;
      },
      onPanResponderGrant: () => {
        bubblePosition.setOffset({
          x: (bubblePosition.x as any)._value,
          y: (bubblePosition.y as any)._value
        });
        bubblePosition.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event(
        [null, { dx: bubblePosition.x, dy: bubblePosition.y }],
        { useNativeDriver: false }
      ),
      onPanResponderRelease: (e, gestureState) => {
        bubblePosition.flattenOffset();
        const currentX = (bubblePosition.x as any)._value;
        const currentY = (bubblePosition.y as any)._value;
        const finalY = Math.max(TOP_LIMIT, Math.min(BOTTOM_LIMIT, currentY));
        const isLeft = currentX < SCREEN_WIDTH / 2 - BUBBLE_SIZE / 2;
        Animated.spring(bubblePosition, {
          toValue: { x: isLeft ? LEFT_LIMIT : RIGHT_LIMIT, y: finalY },
          useNativeDriver: false,
          friction: 6,
          tension: 40
        }).start();
      }
    })
  ).current;

  const toggleSheet = (open: boolean) => {
    if (open) {
      setIsRendered(true);
      Animated.spring(sheetTranslateY, {
        toValue: 0,
        useNativeDriver: false,
        friction: 8,
        tension: 40
      }).start();
    } else {
      handleDismissKeyboard();
      Animated.spring(sheetTranslateY, {
        toValue: SCREEN_HEIGHT,
        useNativeDriver: false,
        friction: 8,
        tension: 40
      // Guard `finished`: setState tras animación interrumpida por desmontaje crashea
      // (useInsertionEffect) — mismo fix que Drawer/MapStyleSelector.
      }).start(({ finished }) => { if (finished) setIsRendered(false); });
    }
  };

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      Animated.timing(keyboardHeight, {
        toValue: e.endCoordinates.height,
        duration: Platform.OS === 'ios' ? e.duration : 250,
        useNativeDriver: false,
      }).start();
    });
    const hideSub = Keyboard.addListener(hideEvent, (e) => {
      Animated.timing(keyboardHeight, {
        toValue: 0,
        duration: Platform.OS === 'ios' ? e.duration : 250,
        useNativeDriver: false,
      }).start();
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [keyboardHeight]);

  const sheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 5,
      onPanResponderGrant: () => {
        handleDismissKeyboard();
        sheetTranslateY.setOffset((sheetTranslateY as any)._value);
        sheetTranslateY.setValue(0);
      },
      onPanResponderMove: (e, gestureState) => {
        if (gestureState.dy > 0) {
          sheetTranslateY.setValue(gestureState.dy);
        }
      },
      onPanResponderRelease: (e, gestureState) => {
        sheetTranslateY.flattenOffset();
        if (gestureState.vy > 1 || gestureState.dy > SHEET_MAX_HEIGHT / 3) {
          toggleSheet(false);
        } else {
          Animated.spring(sheetTranslateY, {
            toValue: 0,
            useNativeDriver: false,
            friction: 8,
            tension: 40
          }).start();
        }
      }
    })
  ).current;

  const submitObservation = () => {
    if (!newText.trim()) return;
    
    if (editingId) {
      updateObservation(editingId, newText.trim());
      setEditingId(null);
    } else {
      const entry = {
        id: generateId(),
        author: myName || 'Usuario Local',
        authorRole: specializedRole,
        text: newText.trim(),
        timestamp: Date.now()
      };
      addObservation(entry);
    }
    
    setNewText('');
    
    if (sessionActive) {
      setTimeout(() => {
        CollabManager.sendMessage({
          type: 'OBS_SYNC',
          data: { observations: useCollabStore.getState().observations }
        });
      }, 50);
    }
  };

  const handleDelete = (id: string) => {
    removeObservation(id);
    if (sessionActive) {
      setTimeout(() => {
        CollabManager.sendMessage({
          type: 'OBS_SYNC',
          data: { observations: useCollabStore.getState().observations }
        });
      }, 50);
    }
  };

  const handleEdit = (id: string, text: string) => {
    setEditingId(id);
    setNewText(text);
  };

  const scrollViewRef = useRef<ScrollView>(null);

  return (
    <>
      <Animated.View 
        {...bubblePanResponder.panHandlers}
        style={[styles.bubbleContainer, { 
          transform: bubblePosition.getTranslateTransform(),
          opacity: isRendered ? 0 : 1,
          display: isRendered ? 'none' : 'flex'
        }]}>
        <TouchableOpacity
          style={styles.bubbleButton}
          activeOpacity={0.8}
          onPress={() => toggleSheet(true)}
        >
          <View style={styles.innerCircle}>
              <MaterialIcons name="rate-review" size={26} color={colors.primary.white} />
          </View>
          {observations.length > 0 && (
            <View style={styles.badge}>
                <Text style={styles.badgeText}>{observations.length > 9 ? '9+' : observations.length}</Text>
            </View>
          )}
        </TouchableOpacity>
      </Animated.View>

      {isRendered && (
        <Animated.View style={[styles.backdrop, {
          opacity: sheetTranslateY.interpolate({
            inputRange: [0, SHEET_MAX_HEIGHT],
            outputRange: [1, 0],
            extrapolate: 'clamp'
          })
        }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => toggleSheet(false)} />
        </Animated.View>
      )}

      <Animated.View 
        style={[
          styles.sheetContainer, 
          { maxHeight: SHEET_MAX_HEIGHT, bottom: 0 },
          { transform: [{ translateY: sheetTranslateY }], paddingBottom: Animated.add(keyboardHeight, Math.max(20, insets.bottom + spacing.xl)) as any }
        ]}
        pointerEvents={isRendered ? 'auto' : 'none'}
      >
        <View {...sheetPanResponder.panHandlers} style={styles.sheetHeaderWrapper}>
          <View style={styles.dragHandle} />
          <View style={styles.modalHeader}>
            <View style={styles.headerTitleRow}>
              <MaterialIcons name="forum" size={24} color={colors.primary.green} />
              <Text style={styles.modalTitle}>Bitácora de Observaciones</Text>
            </View>
            <TouchableOpacity onPress={() => toggleSheet(false)} style={styles.closeButton}>
              <MaterialIcons name="close" size={24} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.contentWrapper}>
          <ScrollView 
            ref={scrollViewRef}
            style={styles.obsList}
            contentContainerStyle={styles.obsListContent}
            onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={true}
          >
            {observations.length === 0 ? (
                <View style={styles.emptyObs}>
                    <MaterialIcons name="speaker-notes-off" size={48} color="rgba(255,255,255,0.1)" />
                    <Text style={styles.emptyObsText}>No hay observaciones registradas. Añade una para empezar.</Text>
                </View>
            ) : (
                observations.map((obs) => (
                    <View key={obs.id} style={styles.obsItem}>
                        <View style={styles.obsHeader}>
                            <Text style={styles.obsAuthor}>{obs.author}</Text>
                            {obs.authorRole && (
                                <View style={styles.obsRoleBadge}>
                                    <Text style={styles.obsRoleText}>{roleDisplayName(obs.authorRole)}</Text>
                                </View>
                            )}
                            <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <Text style={styles.obsTime}>{new Date(obs.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                              <TouchableOpacity style={styles.actionIconBg} onPress={() => handleEdit(obs.id, obs.text)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                                <MaterialIcons name="edit" size={15} color={colors.primary.dark} />
                              </TouchableOpacity>
                              <TouchableOpacity style={styles.actionIconBg} onPress={() => handleDelete(obs.id)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                                <MaterialIcons name="close" size={17} color={colors.primary.dark} />
                              </TouchableOpacity>
                            </View>
                        </View>
                        <Text style={styles.obsText}>{obs.text}</Text>
                    </View>
                ))
            )}
          </ScrollView>

          <View style={styles.inputArea}>
            <TextInput
              style={styles.input}
              value={newText}
              onChangeText={setNewText}
              placeholder="Escribe una observación..."
              placeholderTextColor={colors.text.medium}
              multiline
              cursorColor={colors.primary.dark}
            />
            <TouchableOpacity 
                style={[styles.sendButton, !newText.trim() && styles.sendButtonDisabled]}
                onPress={submitObservation}
                disabled={!newText.trim()}
            >
                <MaterialIcons name="send" size={20} color={newText.trim() ? colors.primary.dark : "rgba(255,255,255,0.3)"} />
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  bubbleContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 9999,
  },
  bubbleButton: {
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    backgroundColor: colors.background.dark,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.lg,
    elevation: 15,
    borderWidth: 2,
    borderColor: colors.primary.green,
  },
  innerCircle: {
    width: '100%',
    height: '100%',
    borderRadius: BUBBLE_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.primary.dark,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.status.error,
    borderWidth: 2,
    borderColor: colors.background.dark,
    zIndex: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  backdrop: {
    position: 'absolute',
    top: -SCREEN_HEIGHT,
    bottom: -SCREEN_HEIGHT,
    left: -SCREEN_WIDTH,
    right: -SCREEN_WIDTH,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    zIndex: 990,
  },
  sheetContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: '100%',
    backgroundColor: colors.primary.dark,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    zIndex: 1000,
    ...shadows.lg,
    elevation: 20,
    display: 'flex',
    flexDirection: 'column',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  sheetHeaderWrapper: {
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.primary.dark,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
  },
  dragHandle: {
    width: 48,
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: spacing.xs,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  modalTitle: {
    ...globalTextStyles.heading3,
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  contentWrapper: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    display: 'flex',
    flexDirection: 'column',
  },
  obsList: {
    flex: 1,
    marginBottom: spacing.md,
  },
  obsListContent: {
    paddingVertical: spacing.sm,
  },
  emptyObs: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl * 2,
    gap: spacing.md,
  },
  emptyObsText: {
    color: colors.text.secondary,
    textAlign: 'center',
    fontSize: 15,
    paddingHorizontal: spacing.xl,
  },
  obsItem: {
    backgroundColor: colors.background.dark,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  obsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  obsAuthor: {
    fontWeight: 'bold',
    color: colors.primary.green,
    fontSize: 14,
  },
  obsRoleBadge: {
    backgroundColor: 'rgba(160, 230, 126, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  obsRoleText: {
    color: colors.primary.green,
    fontSize: 11,
    fontWeight: 'bold',
  },
  obsTime: {
    color: colors.text.secondary,
    fontSize: 12,
  },
  obsText: {
    color: '#fff',
    fontSize: 15,
    lineHeight: 22,
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: colors.background.dark,
    borderRadius: borderRadius.xl,
    padding: spacing.xs,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  input: {
    flex: 1,
    color: '#fff',
    minHeight: 48,
    maxHeight: 120,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary.green,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
    marginRight: 2,
  },
  sendButtonDisabled: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  actionIconBg: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
});
