import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '@styles/theme';
import { moderateScale } from '@styles/scaling';
import { bearingCardinal } from '@utils/distanceUtils';
import { mapMeasureStyles as styles } from './MapMeasure.styles';

interface MeasureCompassProps {
  /**
   * Rumbo en grados horarios desde el norte (0 = N). En fase de mira es el `heading` de la
   * cámara (norte del mapa); en el punto seleccionado es el rumbo físico del dispositivo.
   * `null` → dial estático con N arriba y sin lectura (permiso denegado / sin magnetómetro).
   */
  heading: number | null;
  /** Diámetro del dial en px. */
  size?: number;
  /** `true` → overlay de pantalla completa centrado (fase de mira). `false` → inline (MarkerView). */
  centered?: boolean;
  /** Muestra la lectura grande estilo iOS ("296° NO") bajo el dial. */
  showReadout?: boolean;
}

const DEFAULT_SIZE = moderateScale(96);
const NORTH_COLOR = colors.status.error;

// 24 marcas (cada 15°); cardinales cada 90°, intermedias cada 30°.
const TICK_COUNT = 24;
const CARDINALS = [
  { key: 'N', slot: styles.compassSlotNorth },
  { key: 'E', slot: styles.compassSlotEast },
  { key: 'S', slot: styles.compassSlotSouth },
  { key: 'O', slot: styles.compassSlotWest },
] as const;

/**
 * Brújula estilo iOS: dial con marcas de grados y cardinales `N/E/S/O`, índice rojo fijo
 * arriba y lectura opcional. El dial contrarrota `-heading` para que el rumbo actual quede
 * bajo el índice; las letras se re-enderezan (`+heading`) para permanecer legibles. Es un
 * visual puro: el llamador decide la fuente del `heading` y el tamaño.
 */
export default function MeasureCompass({
  heading,
  size = DEFAULT_SIZE,
  centered = true,
  showReadout = false,
}: MeasureCompassProps) {
  const hasHeading = heading != null && Number.isFinite(heading);
  const safeHeading = hasHeading ? heading : 0;
  const dialRotation = { transform: [{ rotate: `${-safeHeading}deg` }] };
  const uprightRotation = { transform: [{ rotate: `${safeHeading}deg` }] };

  const dialSize = { width: size, height: size };
  const ringStyle = { borderRadius: size / 2 };

  // Las marcas no dependen del heading (solo el giro del dial), así que se memoizan.
  const ticks = useMemo(() => {
    const majorLen = Math.max(6, size * 0.14);
    const midLen = majorLen * 0.7;
    const minorLen = majorLen * 0.45;
    return Array.from({ length: TICK_COUNT }, (_, i) => {
      const isCardinal = i % 6 === 0;
      const isMid = i % 2 === 0;
      const length = isCardinal ? majorLen : isMid ? midLen : minorLen;
      return (
        <View
          key={i}
          style={[StyleSheet.absoluteFill, tickBox, { transform: [{ rotate: `${i * (360 / TICK_COUNT)}deg` }] }]}
          pointerEvents="none"
        >
          <View
            style={[
              styles.compassTick,
              {
                height: length,
                opacity: isCardinal ? 0.95 : isMid ? 0.7 : 0.4,
                backgroundColor: i === 0 ? NORTH_COLOR : colors.primary.white,
              },
            ]}
          />
        </View>
      );
    });
  }, [size]);

  const readout = hasHeading
    ? `${Math.round(safeHeading)}° ${bearingCardinal(safeHeading)}`
    : null;

  const content = (
    <View style={styles.compassStack} pointerEvents="none">
      <View style={[styles.compassDial, dialSize]}>
        {/* Anillo + dial giratorio (marcas y cardinales rotan juntos). */}
        <View style={[StyleSheet.absoluteFill, styles.compassDialInner, dialRotation]}>
          <View style={[styles.compassRing, ringStyle]} />
          {ticks}
          {CARDINALS.map(({ key, slot }) => (
            <View key={key} style={slot}>
              <View style={uprightRotation}>
                <Text
                  style={[styles.compassLabel, key === 'N' && styles.compassLabelNorth]}
                  allowFontScaling={false}
                >
                  {key}
                </Text>
              </View>
            </View>
          ))}
        </View>
        {/* Índice rojo FIJO arriba: marca hacia dónde apunta el dispositivo. */}
        <View style={styles.compassIndex} pointerEvents="none" />
      </View>
      {showReadout && readout && (
        // Flotante bajo el dial: no cambia el alto del stack → el dial queda centrado en el punto.
        <View style={styles.compassReadoutWrap} pointerEvents="none">
          <View style={styles.compassReadout}>
            <Text style={styles.compassReadoutText} allowFontScaling={false}>
              {readout}
            </Text>
          </View>
        </View>
      )}
    </View>
  );

  if (!centered) return content;
  return (
    <View style={styles.compassContainer} pointerEvents="none">
      {content}
    </View>
  );
}

const tickBox = { alignItems: 'center' as const, justifyContent: 'flex-start' as const };
