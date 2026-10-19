import { StyleSheet, Platform, Dimensions } from 'react-native';
import { colors, typography, spacing, borderRadius } from '@styles/theme';

const { height } = Dimensions.get('window');

export const treeDetailBottomSheetStyles = StyleSheet.create({
  // Overlay principal
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },

  backdrop: {
    flex: 1,
  },

  // Contenedor del modal
  container: {
    backgroundColor: colors.background.dark,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    paddingHorizontal: spacing.lg,
    // paddingBottom lo pone el componente: spacing.xl + margen inferior del sistema (insets).
    maxHeight: '85%',
    minHeight: height * 0.4,
    elevation: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
      },
      android: {
        elevation: 20,
      },
    }),
  },

  // Handle de arrastre
  // ANCHO COMPLETO: con width:40 la zona de arrastre real era una franja de 40pt y el sheet
  // "no se cerraba" salvo que el dedo cayera justo en el indicador.
  dragHandle: {
    width: '100%',
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },

  dragIndicator: {
    width: 64,
    height: 5,
    backgroundColor: 'rgba(160, 230, 126, 0.4)',
    borderRadius: 3,
    alignSelf: 'center',
  },

  // Botón X de cierre: alternativa accesible al gesto de arrastre.
  closeButton: {
    position: 'absolute',
    top: 10,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    zIndex: 10,
  },

  // Contenido del scroll
  scrollContent: {
    paddingBottom: spacing.lg,
  },

  // Header
  header: {
    marginBottom: spacing.xl,
  },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },

  treeIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(160, 230, 126, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },

  titleContent: {
    flex: 1,
  },

  commonName: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: colors.primary.green,
    fontFamily: typography.fontFamily.primary,
    lineHeight: 28,
  },

  scientificName: {
    fontSize: typography.fontSize.base,
    color: colors.text.tertiary,
    marginTop: spacing.xs,
    fontFamily: typography.fontFamily.elegant,
  },

  // Fila con el chip de salud (izq) y el botón de descarga/edición (der)
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },

  // Badge de estado de salud
  healthStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    gap: spacing.xs,
  },

  healthStatusText: {
    color: 'white',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },

  // Grupo de botones del header (Descargar + Editar), junto al badge de salud.
  editControlGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },

  // Botón de descarga/edición en el header (nube → spinner → lápiz)
  editControlButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minWidth: 44,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: colors.status.info,
  },

  // Estado "listo para editar": verde (acción de editar)
  editControlButtonReady: {
    backgroundColor: colors.primary.green,
  },

  // Eliminar: rojo. Solo visible para árboles de prueba de la sesión.
  editControlButtonDelete: {
    backgroundColor: colors.status.error,
  },

  // Eliminar full-width al pie del panel (acción destructiva separada del header).
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.status.error,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
    marginHorizontal: spacing.md,
  },
  deleteButtonText: {
    color: 'white',
    fontSize: typography.fontSize.base,
    fontWeight: '700',
  },

  // Modo prueba: aviso de solo-lectura para árboles reales fuera de la sesión.
  readOnlyHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  readOnlyHintText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    fontWeight: '600',
  },

  // Editar atenuado mientras no hay datos completos descargados.
  editControlButtonDisabled: {
    opacity: 0.5,
  },

  editControlText: {
    color: 'white',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },

  // Contenedor de estadísticas
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },

  statCard: {
    flex: 1,
    backgroundColor: colors.primary.medium,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.2)',
  },

  statLabel: {
    fontSize: typography.fontSize.xs,
    color: colors.primary.green,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },

  statValue: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: colors.primary.green,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },

  // Secciones
  sectionTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: colors.primary.green,
    marginBottom: spacing.md,
    fontFamily: typography.fontFamily.primary,
  },

  // Sección de información
  infoSection: {
    marginBottom: spacing.xl,
  },

  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(160, 230, 126, 0.1)',
    gap: spacing.sm,
  },

  infoLabel: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.medium,
    color: colors.primary.green,
    fontFamily: typography.fontFamily.primary,
    minWidth: 80,
  },

  infoValue: {
    fontSize: typography.fontSize.base,
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.primary,
    flex: 1,
    textAlign: 'right',
  },

  // Item de corrección por aplicar: ícono de advertencia + texto multilínea alineado a la izquierda.
  correctionItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(160, 230, 126, 0.1)',
    gap: spacing.sm,
  },

  correctionText: {
    fontSize: typography.fontSize.base,
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.primary,
    flex: 1,
    // Tipográfico, no fijo: un lineHeight de 20 recortaba texto multilínea en tablets/fuentes grandes.
    lineHeight: typography.fontSize.base * 1.4,
  },

  // Sección de salud
  healthSection: {
    marginBottom: spacing.xl,
  },

  healthTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.base,
  },

  healthTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.status.info,
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
    position: 'relative',
  },

  healthTagWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.status.warning,
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },

  healthTagText: {
    color: 'white',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    fontFamily: typography.fontFamily.primary,
  },

  healthTagBadge: {
    backgroundColor: colors.status.warning,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.xs,
  },

  healthTagSuperscript: {
    color: 'white',
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
    textAlign: 'center',
  },

  // Footer
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: 'rgba(160, 230, 126, 0.2)',
  },

  codeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },

  codeText: {
    fontSize: typography.fontSize.base,
    color: colors.text.secondary,
    fontWeight: typography.fontWeight.medium,
    fontFamily: typography.fontFamily.primary,
  },

  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
  },

  copyFeedbackText: {
    fontSize: typography.fontSize.sm,
    color: colors.status.success,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },

  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.light,
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },

  // Reporte ciudadano: acción principal del panel en el mapa público.
  reportButton: {
    backgroundColor: colors.status.warningDark,
  },

  actionButtonText: {
    color: colors.text.primary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },

  // Estados de carga y error
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },

  loadingText: {
    fontSize: typography.fontSize.lg,
    color: colors.primary.green,
    textAlign: 'center',
    marginTop: spacing.lg,
    fontFamily: typography.fontFamily.primary,
  },

  errorContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },

  errorText: {
    fontSize: typography.fontSize.lg,
    color: colors.primary.green,
    textAlign: 'center',
    marginTop: spacing.lg,
    fontFamily: typography.fontFamily.primary,
  },
});