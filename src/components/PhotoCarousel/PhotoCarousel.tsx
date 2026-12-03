import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Dimensions,
  StatusBar,
  Platform,
  FlatList,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius } from '@styles/theme';
import RemotePhoto from '@components/RemotePhoto/RemotePhoto';

interface PhotoCarouselProps {
  uris: string[];
  /** Height of the inline photo preview. Default: 200 */
  previewHeight?: number;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

/**
 * Carrusel de fotos de un árbol. Tanto las vistas previas como el visor piden la variante `_md`
 * (800 px, suficiente para la pantalla y mucho más liviana que la foto de 1920 px); cada foto muestra
 * su propio estado de carga o de error en vez de un recuadro vacío (ver RemotePhoto).
 */
const PhotoCarousel = React.memo(({ uris, previewHeight = 200 }: PhotoCarouselProps) => {
  const [index, setIndex] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [containerWidth, setContainerWidth] = useState(SCREEN_W);
  const insets = useSafeAreaInsets();

  const total = uris.length;
  const safeIndex = total > 0 ? Math.min(index, total - 1) : 0;
  const currentUri = uris[safeIndex];

  React.useEffect(() => {
    setIndex(0);
    setFullscreen(false);
  }, [uris]);

  const prev = React.useCallback(() => setIndex((i) => total ? (i - 1 + total) % total : 0), [total]);
  const next = React.useCallback(() => setIndex((i) => total ? (i + 1) % total : 0), [total]);

  const handleScroll = React.useCallback((e: any) => {
    if (containerWidth > 0) {
      const newIndex = Math.round(e.nativeEvent.contentOffset.x / containerWidth);
      if (newIndex !== index && newIndex >= 0 && newIndex < total) {
        setIndex(newIndex);
      }
    }
  }, [containerWidth, index, total]);

  const renderItem = React.useCallback(({ item, index: photoIndex }: { item: string; index: number }) => {
    const ImageComponent = (
      <RemotePhoto
        uri={item}
        variant="md"
        style={[styles.preview, { width: containerWidth, height: previewHeight }]}
        contentFit="cover"
        recyclingKey={`${item}-${photoIndex}`}
      />
    );

    return (
      <View style={{ width: containerWidth, height: previewHeight }}>
        <TouchableOpacity activeOpacity={0.9} onPress={() => { setIndex(photoIndex); setFullscreen(true); }}>
          {ImageComponent}
        </TouchableOpacity>
      </View>
    );
  }, [containerWidth, previewHeight]);

  if (!total) return null;

  return (
    <>
      <View 
        style={[styles.container, { height: previewHeight }]}
        onLayout={(e) => { if (e.nativeEvent.layout.width > 0) setContainerWidth(e.nativeEvent.layout.width); }}
      >
        <FlatList
          data={uris}
          style={{ flex: 1, width: '100%' }}
          extraData={containerWidth}
          keyExtractor={(uri, i) => `${uri}-${i}`}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleScroll}
          renderItem={renderItem}
        />

        {/* Pagination Dots */}
        {total > 1 && (
          <View style={styles.paginationContainer} pointerEvents="none">
            {uris.map((_, i) => (
              <View key={i} style={[styles.dot, i === safeIndex && styles.dotActive]} />
            ))}
          </View>
        )}

        {/* Minimalist Expand Hint */}
        <View style={styles.expandHintContainer} pointerEvents="none">
          <View style={styles.expandTextBadge}>
            <Text style={styles.expandText}>Toca para ver completa</Text>
          </View>
        </View>
      </View>

      {/* Visor a pantalla completa: montado solo al abrirlo. Un Modal por tarjeta, aunque esté
          cerrado, encarece cada fila y deja huecos en blanco al desplazar rápido la lista. */}
      {fullscreen ? <Modal
        visible
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setFullscreen(false)}
      >
        <View style={styles.overlay}>
          {/* Close button */}
          <View style={[styles.headerModal, { top: Math.max(insets.top, 16) }]}>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={() => setFullscreen(false)}
              activeOpacity={0.8}
            >
              <MaterialIcons name="close" size={26} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Full image with basic zoom support (iOS native, Android basic) */}
          <ScrollView
            maximumZoomScale={4}
            minimumZoomScale={1}
            centerContent
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <RemotePhoto
              uri={currentUri}
              variant="md"
              style={styles.fullImage}
              contentFit="contain"
              backgroundColor="transparent"
              tone="light"
            />
          </ScrollView>

          {/* Navigation inside modal */}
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

          {/* Counter inside modal */}
          {total > 1 && (
            <Text style={[styles.modalCounter, { bottom: Math.max(insets.bottom, 16) + spacing.md }]}>
              {safeIndex + 1} / {total}
            </Text>
          )}
        </View>
      </Modal> : null}
    </>
  );
});

export default PhotoCarousel;

const styles = StyleSheet.create({
  container: {
    width: '100%',
    overflow: 'hidden',
    backgroundColor: colors.background.input,
  },
  preview: {
    backgroundColor: colors.background.input,
  },
  expandHintContainer: {
    position: 'absolute',
    bottom: spacing.sm,
    left: spacing.sm,
  },
  expandTextBadge: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  expandText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  paginationContainer: {
    position: 'absolute',
    top: spacing.sm,
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  dotActive: {
    backgroundColor: '#fff',
    width: 16,
  },
  // Fullscreen modal
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerModal: {
    position: 'absolute',
    right: spacing.md,
    zIndex: 10,
  },
  closeBtn: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 20,
    padding: 6,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: SCREEN_W,
    height: SCREEN_H * 0.8,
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
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.sm,
  },
});
