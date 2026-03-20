import React, { useState } from 'react';
import {
  View,
  Image,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Dimensions,
  StatusBar,
  Platform,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius } from '@styles/theme';

interface PhotoCarouselProps {
  uris: string[];
  /** Height of the inline photo preview. Default: 200 */
  previewHeight?: number;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

export default function PhotoCarousel({ uris, previewHeight = 200 }: PhotoCarouselProps) {
  const [index, setIndex] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);

  if (!uris.length) return null;

  const total = uris.length;
  const currentUri = uris[index];

  const prev = () => setIndex((i) => (i - 1 + total) % total);
  const next = () => setIndex((i) => (i + 1) % total);

  return (
    <>
      <View style={styles.container}>
        {/* Photo preview — tap to open fullscreen */}
        <TouchableOpacity activeOpacity={0.9} onPress={() => setFullscreen(true)}>
          <Image
            source={{ uri: currentUri }}
            style={[styles.preview, { height: previewHeight }]}
            resizeMode="cover"
          />
          <View style={styles.expandBadge}>
            <MaterialIcons name="open-in-full" size={14} color="#fff" />
          </View>
        </TouchableOpacity>

        {/* Prev / Counter / Next — only when multiple photos */}
        {total > 1 && (
          <View style={styles.navRow}>
            <TouchableOpacity onPress={prev} style={styles.navBtn} activeOpacity={0.7}>
              <MaterialIcons name="chevron-left" size={28} color={colors.primary.dark} />
            </TouchableOpacity>
            <Text style={styles.counter}>{index + 1} / {total}</Text>
            <TouchableOpacity onPress={next} style={styles.navBtn} activeOpacity={0.7}>
              <MaterialIcons name="chevron-right" size={28} color={colors.primary.dark} />
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Fullscreen modal */}
      <Modal
        visible={fullscreen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setFullscreen(false)}
      >
        <View style={styles.overlay}>
          {/* Close button */}
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={() => setFullscreen(false)}
            activeOpacity={0.8}
          >
            <MaterialIcons name="close" size={26} color="#fff" />
          </TouchableOpacity>

          {/* Full image */}
          <Image
            source={{ uri: currentUri }}
            style={styles.fullImage}
            resizeMode="contain"
          />

          {/* Navigation and counter inside modal */}
          {total > 1 && (
            <>
              <TouchableOpacity style={[styles.modalNav, styles.modalNavLeft]} onPress={prev} activeOpacity={0.7}>
                <MaterialIcons name="chevron-left" size={36} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalNav, styles.modalNavRight]} onPress={next} activeOpacity={0.7}>
                <MaterialIcons name="chevron-right" size={36} color="#fff" />
              </TouchableOpacity>
            </>
          )}

          <Text style={styles.modalCounter}>{index + 1} / {total}</Text>
        </View>
      </Modal>
    </>
  );
}

const TOP_OFFSET = Platform.OS === 'ios' ? 54 : (StatusBar.currentHeight ?? 0) + 12;

const styles = StyleSheet.create({
  container: {
    marginTop: spacing.sm,
    borderRadius: borderRadius.sm,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.primary.light,
  },
  preview: {
    width: '100%',
    backgroundColor: colors.background.input,
  },
  expandBadge: {
    position: 'absolute',
    bottom: spacing.xs,
    right: spacing.xs,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 4,
    padding: 4,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.primary.white,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  navBtn: {
    padding: spacing.xs,
  },
  counter: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text.dark,
  },
  // Fullscreen modal
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtn: {
    position: 'absolute',
    top: TOP_OFFSET,
    right: spacing.md,
    zIndex: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 20,
    padding: 6,
  },
  fullImage: {
    width: SCREEN_W,
    height: SCREEN_H * 0.78,
  },
  modalNav: {
    position: 'absolute',
    top: '50%',
    marginTop: -24,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 24,
    padding: spacing.xs,
  },
  modalNavLeft: {
    left: spacing.md,
  },
  modalNavRight: {
    right: spacing.md,
  },
  modalCounter: {
    position: 'absolute',
    bottom: spacing.xl,
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
});
