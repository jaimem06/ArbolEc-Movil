import { Platform, StyleSheet } from 'react-native';
import { colors, spacing, borderRadius, shadows, globalTextStyles } from '@styles/theme';

/** Alto del pin central. Su punta marca el centro exacto de la cámara. */
export const CENTER_PIN_SIZE = 30;

/** Norte en rojo, como en una brújula física. */
const COMPASS_NORTH_COLOR = colors.status.error;

export const mapMeasureStyles = StyleSheet.create({
  // --- FAB activar/desactivar (abajo-izquierda, simétrico a GeolocationButton) ---
  toggleButton: {
    position: 'absolute',
    bottom: spacing['5xl'] + spacing['3xl'] + (Platform.OS === 'ios' ? 34 : 0),
    left: spacing.lg,
    zIndex: 30,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary.dark,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.2)',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: { elevation: 8 },
    }),
  },
  toggleButtonActive: {
    backgroundColor: colors.measure.capture,
    borderColor: colors.primary.white,
  },

  // --- Pin arrastrable de un vértice de la medición ---
  markerHit: {
    // Área de toque generosa alrededor del pin para arrastrar con el dedo.
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  markerPin: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.4,
        shadowRadius: 2,
      },
      android: { elevation: 3 },
    }),
  },
  markerPinSelected: {
    borderColor: colors.primary.white,
    borderWidth: 3,
  },
  markerLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  markerLockBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(16, 37, 54, 0.95)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // --- Indicador de arrastre: 4 flechas en los bordes de `markerHit` (40px), centradas en el pin.
  // Rellena exactamente `markerHit` para que el bitmap del PointAnnotation (Android) no las recorte.
  dragArrows: {
    ...StyleSheet.absoluteFill,
  },
  dragArrow: {
    position: 'absolute',
    width: 0,
    height: 0,
    // Sombra para contraste sobre satélite (el triángulo se dibuja con bordes).
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.5,
        shadowRadius: 1,
      },
      android: { elevation: 2 },
    }),
  },
  // markerHit = 40px → centro en 20; triángulos de 12px de base → offset 14 (14..26, centro 20).
  dragArrowUp: {
    top: 0,
    left: 14,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: colors.primary.white,
  },
  dragArrowDown: {
    bottom: 0,
    left: 14,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.primary.white,
  },
  dragArrowLeft: {
    left: 0,
    top: 14,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderRightWidth: 9,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: colors.primary.white,
  },
  dragArrowRight: {
    right: 0,
    top: 14,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderLeftWidth: 9,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: colors.primary.white,
  },

  // --- Marcador del punto de centrar (fase de mira) ---
  centerMarkerContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 6,
  },
  // Sube el glifo medio alto para que su punta caiga en el centro exacto de la cámara.
  centerMarkerPin: {
    transform: [{ translateY: -CENTER_PIN_SIZE / 2 }],
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.45,
        shadowRadius: 3,
      },
      android: { elevation: 4 },
    }),
  },
  // Marca fina de la coordenada exacta, bajo la punta del pin.
  centerMarkerDot: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.primary.white,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.55)',
  },

  // --- Brújula estilo iOS (fase de mira y punto seleccionado) ---
  compassContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  compassStack: {
    alignItems: 'center',
  },
  compassDial: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Capa que gira con el heading (marcas + cardinales); el índice rojo queda fuera de ella.
  compassDialInner: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  compassRing: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    backgroundColor: 'rgba(16, 37, 54, 0.35)',
  },
  compassTick: {
    width: 1.5,
    borderRadius: 1,
  },
  // Índice rojo fijo arriba: hacia dónde apunta el dispositivo. Centrado con left:50% y
  // media base negativa (el triángulo mide 10px de ancho vía bordes).
  compassIndex: {
    position: 'absolute',
    top: -1,
    left: '50%',
    marginLeft: -5,
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: COMPASS_NORTH_COLOR,
  },
  compassReadoutWrap: {
    position: 'absolute',
    top: '100%',
    left: -40,
    right: -40,
    marginTop: spacing.xs,
    alignItems: 'center',
  },
  compassReadout: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(16, 37, 54, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  compassReadoutText: {
    color: colors.primary.white,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  compassSlotNorth: {
    position: 'absolute',
    top: 6,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  compassSlotSouth: {
    position: 'absolute',
    bottom: 6,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  compassSlotEast: {
    position: 'absolute',
    right: 6,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  compassSlotWest: {
    position: 'absolute',
    left: 6,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  compassLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary.white,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  compassLabelNorth: {
    color: COMPASS_NORTH_COLOR,
    fontSize: 12,
  },

  // --- Brújula global de rumbo del dispositivo (dial + lectura compacta) ---
  headingCompass: {
    alignItems: 'center',
  },
  headingCompassReadout: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(16, 37, 54, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  headingCompassText: {
    color: colors.primary.white,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },

  // --- Panel de medición en dos fases (overlay top-center) ---
  panelWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    zIndex: 40,
  },
  panel: {
    width: 288,
    maxWidth: '92%',
    backgroundColor: 'rgba(16, 37, 54, 0.92)',
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border.medium,
    overflow: 'hidden',
    ...shadows.md,
  },
  panelHeader: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.base,
  },
  panelHeaderDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border.light,
  },
  panelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  panelTitle: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.white,
    fontSize: 13,
    fontWeight: '600',
  },
  panelHint: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 11,
    marginTop: 1,
  },
  panelFixButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
    backgroundColor: colors.measure.capture,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  panelFixButtonText: {
    color: '#0c2342',
    fontSize: 12,
    fontWeight: '700',
  },
  // Botones compactos que envuelven en 2 filas cuando hay varias acciones (mediciones).
  panelActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  panelAction: {
    borderRadius: borderRadius.base,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  panelActionDestructive: {
    backgroundColor: 'rgba(220, 80, 70, 0.9)',
  },
  panelActionCancel: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  panelActionWarn: {
    backgroundColor: 'rgba(245, 158, 11, 0.85)',
  },
  panelActionPrimary: {
    backgroundColor: colors.measure.capture,
  },
  panelActionText: {
    color: colors.text.white,
    fontSize: 11,
    fontWeight: '600',
  },
  panelActionPrimaryText: {
    color: '#0c2342',
    fontSize: 11,
    fontWeight: '700',
  },
  panelGroups: {
    maxHeight: 150,
  },
  panelGroup: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  panelGroupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  panelGroupTitle: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.white,
    fontSize: 13,
    fontWeight: '600',
  },
  panelGroupLegend: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  panelGroupValue: {
    color: colors.text.white,
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 0,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  panelGroupLock: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  panelGroupLockActive: {
    backgroundColor: colors.measure.capture,
  },
  panelGroupClose: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  panelGroupCloseDisabled: {
    opacity: 0.35,
  },
  panelChips: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  panelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
    borderWidth: 1.5,
    backgroundColor: 'rgba(255,255,255,0.08)',
    flexShrink: 0,
  },
  panelChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text.white,
  },
  panelChipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  panelConnector: {
    width: 10,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.4)',
    flexShrink: 0,
  },
});
