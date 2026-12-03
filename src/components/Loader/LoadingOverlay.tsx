import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '@styles/theme';
import Loader from './Loader';

interface LoadingOverlayProps {
  visible: boolean;
  /** Texto bajo los puntos; por defecto ninguno (mismo loader en Registrar árbol y Lista de árboles). */
  text?: string;
  /** Velo de fondo: `light` para pantallas claras (Registrar árbol); `none` sobre fondos oscuros (lista). */
  veil?: 'light' | 'none';
}

/**
 * Capa de carga global: cubre a su contenedor (debe ser `position: relative` o un flex normal) con un
 * velo claro y el loader de puntos centrado. Se monta solo mientras es visible.
 */
export default function LoadingOverlay({ visible, text, veil = 'light' }: LoadingOverlayProps) {
  if (!visible) return null;
  return (
    <View style={[styles.overlay, veil === 'light' && styles.veilLight]} pointerEvents="auto">
      <Loader text={text} />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // Sin `elevation`: en Android dibuja una sombra alrededor de una vista translúcida.
    zIndex: 50,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  veilLight: {
    backgroundColor: colors.primary.light + 'CC',
  },
});
