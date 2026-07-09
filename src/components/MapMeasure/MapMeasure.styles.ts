import { Platform, StyleSheet } from 'react-native';
import { colors, spacing, borderRadius, shadows, globalTextStyles } from '@styles/theme';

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

  // --- Mira central (punto B) para mapas de inventario en modo medición ---
  crosshairContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  crosshairRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.measure.capture,
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
  },
  crosshairVertical: {
    position: 'absolute',
    width: 1,
    height: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  crosshairHorizontal: {
    position: 'absolute',
    width: 22,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },

  // --- Etiqueta fija de distancia (overlay top-center) ---
  badgeWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 40,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: '90%',
    backgroundColor: colors.secondary.darkOverlay,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border.medium,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.base,
    ...shadows.md,
  },
  badgeCompact: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  // Modo lista (multipunto): apila las filas en columna.
  badgeColumn: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: spacing.xs,
    minWidth: 168,
  },
  badgeList: {
    flexDirection: 'column',
    gap: spacing.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  badgeRowLabel: {
    flex: 1,
    color: colors.primary.green,
    fontSize: 11,
    fontWeight: '600',
  },
  badgeRowValue: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.white,
    fontWeight: '700',
    fontSize: 13,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  badgeRowClear: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeClearColumn: {
    marginLeft: 0,
    alignSelf: 'center',
  },
  badgeDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  badgeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  badgeTextBlock: {
    flexShrink: 1,
  },
  badgeValue: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.white,
    fontWeight: '700',
    fontSize: 15,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  badgeValueCompact: {
    fontSize: 12,
  },
  badgeSub: {
    color: colors.primary.green,
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  badgeHint: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
  },
  badgeClear: {
    marginLeft: spacing.xs,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
