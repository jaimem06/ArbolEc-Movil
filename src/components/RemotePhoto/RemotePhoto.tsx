import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Image as ExpoImage, type ImageContentFit } from 'expo-image';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '@styles/theme';
import { resolveTreePhotoSources, type TreePhotoVariant } from '@utils/treePhotoUrl';

interface RemotePhotoProps {
  uri: string;
  /** Variante reducida para la vista previa; sin ella se carga la foto completa. */
  variant?: TreePhotoVariant;
  style: StyleProp<ViewStyle>;
  contentFit?: ImageContentFit;
  /** Clave de reciclado de expo-image (listas). */
  recyclingKey?: string;
  /** Miniatura: solo icono en el estado de error, sin texto. */
  compact?: boolean;
  /** Color de fondo mientras carga (por defecto gris claro del tema). */
  backgroundColor?: string;
  /** Tono de los indicadores sobre fondos oscuros. */
  tone?: 'light' | 'dark';
  transition?: number;
  accessibilityLabel?: string;
}

type Phase = 'loading' | 'ready' | 'error';

/**
 * Foto de árbol con estados visibles: spinner mientras baja, icono y "reintentar" si falla (sin
 * conexión, foto borrada o proxy caído). Primero pide la variante reducida; si esa URL no existe
 * (fotos anteriores a las variantes) vuelve a la foto completa antes de declarar el error. Usa
 * expo-image con caché en memoria y disco: una foto ya vista se muestra sin conexión.
 */
const RemotePhoto = React.memo(({
  uri,
  variant,
  style,
  contentFit = 'cover',
  recyclingKey,
  compact = false,
  backgroundColor,
  tone = 'dark',
  transition = 150,
  accessibilityLabel,
}: RemotePhotoProps) => {
  const { preview, full } = resolveTreePhotoSources(uri, variant);
  const [phase, setPhase] = useState<Phase>('loading');
  const [useFull, setUseFull] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setPhase('loading');
    setUseFull(false);
  }, [preview, full]);

  const source = useFull || !preview ? full : preview;

  const handleLoad = useCallback(() => setPhase('ready'), []);
  const handleError = useCallback(() => {
    // La variante reducida puede no existir: antes de rendirse, probar la foto completa.
    if (!useFull && preview && preview !== full) {
      setUseFull(true);
      return;
    }
    setPhase('error');
  }, [full, preview, useFull]);

  const retry = useCallback(() => {
    setPhase('loading');
    setUseFull(false);
    setAttempt((value) => value + 1);
  }, []);

  const indicatorColor = tone === 'light' ? '#FFFFFF' : colors.primary.dark;
  const overlayColor = tone === 'light' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';

  return (
    <View
      style={[styles.container, { backgroundColor: backgroundColor ?? colors.background.input }, style]}
      accessibilityLabel={accessibilityLabel}
    >
      {phase !== 'error' ? (
        <ExpoImage
          key={`${source}#${attempt}`}
          source={{ uri: source }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          cachePolicy="memory-disk"
          recyclingKey={recyclingKey ?? source}
          transition={transition}
          onLoad={handleLoad}
          onError={handleError}
        />
      ) : null}

      {phase === 'loading' ? (
        <View pointerEvents="none" style={[styles.overlay, { backgroundColor: overlayColor }]}>
          <ActivityIndicator size={compact ? 'small' : 'large'} color={indicatorColor} />
        </View>
      ) : null}

      {phase === 'error' ? (
        <Pressable
          onPress={retry}
          style={styles.overlay}
          accessibilityRole="button"
          accessibilityLabel="Foto no disponible. Reintentar"
        >
          <MaterialIcons name="cloud-off" size={compact ? 18 : 28} color={indicatorColor} />
          {!compact ? (
            <>
              <Text style={[styles.errorText, { color: indicatorColor }]}>Foto no disponible</Text>
              <Text style={[styles.retryText, { color: indicatorColor }]}>Toca para reintentar</Text>
            </>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
});

RemotePhoto.displayName = 'RemotePhoto';

export default RemotePhoto;

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  retryText: {
    fontSize: 11,
    opacity: 0.8,
    textAlign: 'center',
  },
});
