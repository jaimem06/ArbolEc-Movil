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
  
  const { observations, addObservation, myName, specializedRole, sessionActive } = useCollabStore();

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
      }).start(() => setIsRendered(false));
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
    const entry = {
      id: generateId(),
      author: myName || 'Usuario Local',
      authorRole: specializedRole,
      text: newText.trim(),
      timestamp: Date.now()
    };
    
    addObservation(entry);
    setNewText('');
    
    if (sessionActive) {
      // Allow local state to update before broadcasting
      setTimeout(() => {
        CollabManager.sendMessage({
          type: 'OBS_SYNC',
          data: { observations: useCollabStore.getState().observations }
        });
      }, 50);
    }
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
              <MaterialIcons name="forum" size={24} color={colors.primary.dark} />
              <Text style={styles.modalTitle}>Bitácora de Observaciones</Text>
            </View>
            <TouchableOpacity onPress={() => toggleSheet(false)} style={styles.closeButton}>
              <MaterialIcons name="close" size={24} color={colors.text.secondary} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.contentWrapper}>
          <ScrollView 
            ref={scrollViewRef}
            style={styles.obsList}
            contentContainerStyle={styles.obsListContent}
            onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
          >
            {observations.length === 0 ? (
                <View style={styles.emptyObs}>
                    <MaterialIcons name="speaker-notes-off" size={48} color="rgba(0,0,0,0.1)" />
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
                            <Text style={styles.obsTime}>{new Date(obs.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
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
                <MaterialIcons name="send" size={20} color={colors.primary.white} />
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
    backgroundColor: colors.primary.white,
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
    borderWidth: 2,
    borderColor: colors.primary.green,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.status.error,
    borderWidth: 2,
    borderColor: colors.primary.white,
    zIndex: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  backdrop: {
    position: 'absolute',
    top: -SCREEN_HEIGHT,
    bottom: -SCREEN_HEIGHT,
    left: -SCREEN_WIDTH,
    right: -SCREEN_WIDTH,
    backgroundColor: 'rgba(21, 33, 43, 0.6)',
    zIndex: 990,
  },
  sheetContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: '100%',
    backgroundColor: colors.primary.white,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    zIndex: 1000,
    ...shadows.lg,
    elevation: 20,
    display: 'flex',
    flexDirection: 'column',
  },
  sheetHeaderWrapper: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.primary.white,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
  },
  dragHandle: {
    width: 40,
    height: 5,
    backgroundColor: '#D1D5DB',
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
    color: colors.primary.dark,
    fontSize: 18,
    fontWeight: '800',
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  contentWrapper: {
    flex: 1,
    paddingHorizontal: spacing.md,
    display: 'flex',
    flexDirection: 'column',
  },
  obsList: {
    flex: 1,
    marginBottom: spacing.sm,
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
    color: colors.text.tertiary,
    textAlign: 'center',
    fontSize: 14,
    paddingHorizontal: spacing.xl,
  },
  obsItem: {
    backgroundColor: '#F8FAFC',
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  obsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
    gap: spacing.xs,
  },
  obsAuthor: {
    fontWeight: 'bold',
    color: colors.primary.dark,
    fontSize: 13,
  },
  obsRoleBadge: {
    backgroundColor: 'rgba(160, 230, 126, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  obsRoleText: {
    color: colors.primary.green,
    fontSize: 10,
    fontWeight: 'bold',
  },
  obsTime: {
    color: colors.text.tertiary,
    fontSize: 11,
    marginLeft: 'auto',
  },
  obsText: {
    color: colors.text.primary,
    fontSize: 14,
    lineHeight: 20,
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#F5F7F8',
    borderRadius: borderRadius.lg,
    padding: spacing.xs,
    borderWidth: 1,
    borderColor: '#E1E8ED',
    gap: spacing.xs,
  },
  input: {
    flex: 1,
    color: colors.text.dark,
    minHeight: 40,
    maxHeight: 120,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary.green,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
    marginRight: 4,
  },
  sendButtonDisabled: {
    backgroundColor: '#D1D5DB',
  },
});
