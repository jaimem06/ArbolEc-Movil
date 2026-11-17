import { StyleSheet } from 'react-native'
import {
  colors,
  spacing,
  globalTextStyles,
  borderRadius,
  shadows,
  typography,
} from '@styles/theme'

export const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  listContent: {
    padding: spacing.lg,
  },
  listContentTablet: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
})

export const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: colors.primary.white,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.lg,
    ...shadows.sm,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.03)',
  },
  cardTablet: {
    width: '100%',
    maxWidth: '95%',
    alignSelf: 'center',
    marginBottom: spacing.xl,
    padding: spacing.lg,
  },
  cardHeader: {
    width: '100%',
  },
  cardImageContainer: {
    position: 'relative',
    width: '100%',
    height: 170,
    borderRadius: borderRadius.sm,
    overflow: 'hidden',
    backgroundColor: colors.secondary.lightOverlay,
  },
  cardImageContainerTablet: {
    height: 240,
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  badgeContainer: {
    position: 'absolute',
    top: spacing.base,
    right: spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  badgeSincronizado: {
    backgroundColor: colors.primary.white,
    borderWidth: 1,
    borderColor: colors.status.success,
  },
  badgePendiente: {
    backgroundColor: colors.primary.white,
    borderWidth: 1,
    borderColor: colors.status.warning,
  },
  badgeFotosPendientes: {
    backgroundColor: colors.primary.white,
    borderWidth: 1,
    borderColor: colors.status.info,
  },
  badgeSincronizadoText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.status.successDark,
  },
  badgePendienteText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.status.warningDark,
  },
  badgeFotosPendientesText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.status.infoDark,
  },
  contentContainer: {
    paddingTop: spacing.md,
  },
  contentContainerTablet: {
    paddingTop: spacing.lg,
  },
  eyebrowText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.status.success,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  eyebrowTextTablet: {
    fontSize: 12,
  },
  mainTitleText: {
    fontSize: 18,
    fontStyle: 'italic',
    fontWeight: '700',
    color: colors.primary.dark,
    marginTop: 2,
  },
  mainTitleTextTablet: {
    fontSize: 22,
  },
  minimalDivider: {
    height: 1,
    backgroundColor: 'rgba(0,0,0,0.05)',
    marginVertical: spacing.md,
  },
  minimalDividerTablet: {
    marginVertical: spacing.lg,
  },
  // Cuadrícula de datos generales: celdas del mismo ancho, separadas por una línea sutil.
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
  },
  infoCell: {
    width: '48%',
    minWidth: 0,
    paddingLeft: spacing.sm,
    borderLeftWidth: 2,
    borderLeftColor: 'rgba(0,0,0,0.06)',
  },
  infoCellTablet: {
    width: '23.5%',
  },
  infoLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.text.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  infoLabelTablet: {
    fontSize: 11,
  },
  infoValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  infoValue: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary.dark,
  },
  infoValueTablet: {
    fontSize: 15,
  },
  editReadinessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
  },
  editReadinessText: {
    fontSize: 12,
    color: colors.text.secondary,
  },
  // Banner de salud de envío (resiliencia de sync): reintentos en curso o error terminal que requiere
  // acción. El color de fondo/borde se aplica inline según el estado (ámbar/rojo/azul).
  syncHealthBanner: {
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    borderLeftWidth: 3,
  },
  syncHealthHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  syncHealthTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  syncHealthMessage: {
    fontSize: 12,
    color: colors.text.secondary,
    marginTop: 2,
  },
  syncHealthActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  syncHealthActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
  },
  syncHealthActionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  draftObservationsBox: {
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    backgroundColor: 'rgba(245, 124, 0, 0.08)',
    borderLeftWidth: 3,
    borderLeftColor: colors.status.warningDark,
  },
  draftObservationsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  draftObservationsLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: colors.status.warningDark,
  },
  draftObservationsText: {
    fontSize: 13,
    color: colors.text.dark,
    lineHeight: 18,
  },
  pendingActionChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  pendingActionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    gap: 4,
    maxWidth: '100%',
  },
  pendingActionChipUpdate: {
    backgroundColor: 'rgba(33, 150, 243, 0.12)',
    borderColor: 'rgba(33, 150, 243, 0.28)',
  },
  pendingActionChipDelete: {
    backgroundColor: 'rgba(244, 67, 54, 0.10)',
    borderColor: 'rgba(244, 67, 54, 0.25)',
  },
  pendingActionChipEnable: {
    backgroundColor: 'rgba(76, 175, 80, 0.12)',
    borderColor: 'rgba(76, 175, 80, 0.28)',
  },
  pendingActionChipText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  pendingActionChipTextUpdate: {
    color: colors.status.infoDark,
  },
  pendingActionChipTextDelete: {
    color: colors.status.errorDark,
  },
  pendingActionChipTextEnable: {
    color: colors.status.successDark,
  },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.04)',
  },
  // Fila FIJA de acciones icon-only (sin ScrollView): todas visibles de un vistazo.
  actionsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  actionIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  actionDelete: {
    backgroundColor: 'rgba(244, 67, 54, 0.1)',
  },
  actionDeleteText: {
    color: colors.status.errorDark,
  },
  actionSync: {
    backgroundColor: 'rgba(160, 230, 126, 0.2)',
  },
  actionSyncText: {
    color: colors.status.successDark,
  },
  actionEdit: {
    backgroundColor: 'rgba(33, 150, 243, 0.1)',
  },
  actionEditText: {
    color: colors.status.infoDark,
  },
  actionPhotos: {
    backgroundColor: 'rgba(56, 142, 60, 0.12)',
  },
  actionPhotosText: {
    color: colors.primary.dark,
  },
  actionExpand: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.green + '9A',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  noImageBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: spacing.xs,
  },
  badgeInline: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
})

export const expandedStyles = StyleSheet.create({
  // Aviso de ficha parcial (tarjeta de servidor sin detalle descargado) al abrir "Más info".
  partialNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.status.warning + '1A',
    borderWidth: 1,
    borderColor: colors.status.warning + '66',
  },
  partialNoticeText: {
    flex: 1,
    minWidth: 160,
    fontSize: 12,
    lineHeight: 16,
    color: colors.text.dark,
  },
  expandedContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: colors.primary.white,
    borderTopWidth: 1,
    borderTopColor: colors.primary.light,
    paddingTop: spacing.md,
  },
  expandedContentTablet: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    paddingTop: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    gap: spacing.xs,
    width: '100%',
    backgroundColor: colors.primary.green,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 1,
    borderRadius: borderRadius.sm,
  },
  sectionHeaderTablet: {
    marginBottom: spacing.xs,
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  sectionTitle: {
    fontSize: typography.fontSize.base,
    fontWeight: '700' as const,
    color: colors.text.dark,
    flex: 1,
  },
  sectionTitleTablet: {
    fontSize: typography.fontSize.sm,
    fontWeight: '300' as const,
  },
  localPhoto: {
    width: '100%',
    height: 180,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.primary.light,
    backgroundColor: colors.secondary.lightOverlay,
  },
  localPhotoTablet: {
    height: 260,
  },
  detailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  detailGridTablet: {
    gap: spacing.md,
  },
  detailRow: {
    backgroundColor: colors.secondary.lightOverlay,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 1,
    gap: spacing.xs,
    minHeight: 50,
  },
  detailRowTablet: {
    minHeight: 58,
    paddingVertical: spacing.xs + 1,
  },
  detailLabel: {
    ...globalTextStyles.bodySmall,
    color: colors.text.medium,
    fontWeight: '700' as const,
    textTransform: 'uppercase',
  },
  detailLabelTablet: {
    fontSize: 16,
  },
  detailValue: {
    ...globalTextStyles.bodyMedium,
    color: colors.text.dark,
    fontWeight: '600' as const,
    textAlign: 'left',
  },
  detailValueTablet: {
    fontSize: 22,
    lineHeight: 24,
  },
  divider: {
    height: 1,
    backgroundColor: colors.primary.light,
    marginVertical: spacing.md,
  },
  dividerTablet: {
    marginVertical: spacing.sm,
  },
  footerExpanded: {
    marginTop: spacing.lg,
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  footerExpandedTablet: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  dateText: {
    fontSize: typography.fontSize.xs,
    color: colors.text.medium,
  },
  dateTextTablet: {
    fontSize: typography.fontSize.xs,
  },
  statusBadge: {
    backgroundColor: 'rgba(255, 152, 0, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 152, 0, 0.3)',
  },
  statusBadgeTablet: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: typography.fontSize.xs,
    color: '#E65100',
    fontWeight: '700' as const,
  },
  statusTextTablet: {
    fontSize: typography.fontSize.xs,
  },
})

export const emptyStateStyles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  containerTablet: {
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  mainCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.62)',
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
  },
  mainCardTablet: {
    maxWidth: '100%',
    padding: spacing.xs,
    borderRadius: 20,
  },
  illustrationContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(30, 59, 79, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  illustrationContainerTablet: {
    width: 160,
    height: 160,
    borderRadius: 80,
    marginTop: spacing.lg,
  },
  illustrationInner: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(30, 59, 79, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  illustrationInnerTablet: {
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  title: {
    fontSize: typography.fontSize.xl,
    fontWeight: '700' as const,
    color: colors.primary.dark,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  titleTablet: {
    fontSize: typography.fontSize.lg,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: typography.fontSize.base,
    color: colors.text.medium,
    textAlign: 'center',
    marginBottom: spacing.xl,
    lineHeight: 22,
    maxWidth: 300,
  },
  subtitleTablet: {
    fontSize: typography.fontSize.xs,
    lineHeight: 26,
    maxWidth: '80%',
    marginBottom: spacing.md,
  },
  featuresCard: {
    backgroundColor: 'rgba(30, 59, 79, 0.08)',
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    width: '100%',
    marginBottom: spacing.xl,
  },
  featuresCardTablet: {
    maxWidth: '90%',
    padding: spacing.xl,
    marginBottom: spacing.md,
  },
  featuresTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600' as const,
    color: colors.primary.dark,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  featuresTitleTablet: {
    fontSize: typography.fontSize.sm,
    marginBottom: spacing.lg,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  featureItemTablet: {
    marginBottom: spacing.lg,
    gap: spacing.lg,
  },
  featureIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(160, 230, 126, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  featureIconContainerTablet: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  featureTextContainer: {
    flex: 1,
  },
  featureTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600' as const,
    color: colors.primary.dark,
    marginBottom: 2,
  },
  featureTitleTablet: {
    fontSize: typography.fontSize.sm,
    marginBottom: 4,
  },
  featureDescription: {
    fontSize: typography.fontSize.xs,
    color: colors.text.medium,
  },
  featureDescriptionTablet: {
    fontSize: typography.fontSize.xs,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary.dark,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.md,
    gap: spacing.sm,
    ...shadows.sm,
    marginBottom: spacing.lg,
  },
  createButtonTablet: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing['5xl'],
    borderRadius: borderRadius.lg,
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  createButtonText: {
    color: colors.primary.green,
    fontWeight: '700' as const,
    fontSize: typography.fontSize.base,
  },
  createButtonTextTablet: {
    fontSize: typography.fontSize.sm,
  },
  tipContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    opacity: 0.7,
  },
  tipContainerTablet: {
    gap: spacing.sm,
    paddingBottom: spacing.lg,
  },
  tipText: {
    fontSize: typography.fontSize.xs,
    color: colors.primary.dark,
    fontStyle: 'italic',
  },
  tipTextTablet: {
    fontSize: typography.fontSize.xs,
  },
})

export const headerStyles = StyleSheet.create({
  statsContainer: {
    backgroundColor: colors.primary.white,
    marginHorizontal: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    ...shadows.sm,
  },
  statsContainerTablet: {
    marginHorizontal: spacing.xl,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    maxWidth: '95%',
    alignSelf: 'center',
    width: '100%',
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  syncLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: '500' as const,
    color: colors.primary.dark,
  },
  syncLabelTablet: {
    fontSize: typography.fontSize.base,
  },
  statsRow: {
    flexDirection: 'row',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    backgroundColor: 'rgba(0,0,0,0.1)',
    marginHorizontal: spacing.md,
  },
  statValue: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: '700' as const,
    color: colors.primary.dark,
  },
  statValueTablet: {
    fontSize: typography.fontSize['3xl'],
  },
  statLabel: {
    fontSize: typography.fontSize.xs,
    color: colors.text.medium,
    marginTop: 2,
  },
  statLabelTablet: {
    fontSize: typography.fontSize.xs,
    marginTop: 4,
  },
})

export const tabBarStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.primary.white,
    marginHorizontal: spacing.sm,
    marginTop: spacing.sm,
    borderRadius: borderRadius.md,
    ...shadows.sm,
    overflow: 'hidden',
  },
  containerTablet: {
    marginHorizontal: spacing.xl,
    maxWidth: '95%',
    alignSelf: 'center',
    width: '100%',
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: colors.primary.dark,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.text.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  tabLabelActive: {
    color: colors.primary.dark,
    fontWeight: '700',
  },
  tabLabelTablet: {
    fontSize: 13,
  },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeSynced: {
    backgroundColor: 'rgba(39, 174, 96, 0.15)',
  },
  badgePending: {
    backgroundColor: 'rgba(230, 126, 34, 0.15)',
  },
  badgeDraft: {
    backgroundColor: 'rgba(33, 150, 243, 0.12)',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.text.medium,
  },
  badgeTextSynced: {
    color: '#27ae60',
  },
  badgeTextPending: {
    color: '#e67e22',
  },
  badgeTextDraft: {
    color: colors.status.infoDark,
  },
})

export const codeSearchStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.85)',
    marginHorizontal: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.base,
    minHeight: 52,
    gap: spacing.sm,
    ...shadows.sm,
  },
  containerTablet: {
    marginHorizontal: spacing.xl,
    maxWidth: '95%',
    alignSelf: 'center',
    width: '100%',
  },
  icon: {
    marginRight: 2,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 34,
    paddingVertical: 4,
    color: colors.text.dark,
    fontSize: 13,
    fontWeight: '500',
  },
  clearBtn: {
    padding: 4,
  },
  searchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary.dark,
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    minHeight: 28,
    gap: 4,
    minWidth: 78,
  },
  searchBtnDisabled: {
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  searchBtnText: {
    color: colors.primary.green,
    fontSize: 11,
    fontWeight: '700',
  },
  searchBtnTextDisabled: {
    color: colors.text.medium,
  },
})


export const syncSettingsStyles = StyleSheet.create({
  container: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  containerTablet: {
    marginHorizontal: spacing.xl,
    maxWidth: '95%',
    alignSelf: 'center',
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  textContainer: {
    flex: 1,
    marginRight: spacing.md,
  },
  label: {
    fontSize: typography.fontSize.sm,
    fontWeight: '500' as const,
    color: colors.primary.dark,
  },
  labelTablet: {
    fontSize: typography.fontSize.base,
  },
  description: {
    fontSize: typography.fontSize.xs,
    color: colors.text.medium,
    marginTop: 2,
  },
  descriptionTablet: {
    fontSize: typography.fontSize.sm,
  },
})



export const dateFilterStyles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.85)', marginHorizontal: 8, marginTop: 8, marginBottom: 16, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 12, minHeight: 52, gap: 8 },
  containerTablet: { marginHorizontal: 24, maxWidth: '95%', alignSelf: 'center', width: '100%' },
  icon: { marginRight: 2 },
  label: { fontSize: 11, fontWeight: '600', color: '#666', textTransform: 'uppercase', letterSpacing: 0.3 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 8, borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)', paddingHorizontal: 8, paddingVertical: 4, minHeight: 28, gap: 4 },
  chipActive: { borderColor: '#1e3b4d', backgroundColor: 'rgba(30,59,79,0.06)' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#333' },
  chipPlaceholder: { color: '#666', fontWeight: '400' },
  separator: { fontSize: 14, color: '#666', fontWeight: '300' },
  clearBtn: { marginLeft: 'auto', padding: 4 },
  feedbackRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(230,126,34,0.1)', borderColor: 'rgba(230,126,34,0.35)', borderWidth: 1, borderRadius: 8, marginHorizontal: 8, marginTop: -8, marginBottom: 16, paddingHorizontal: 16, paddingVertical: 8, gap: 4 },
  feedbackRowTablet: { marginHorizontal: 24, maxWidth: '95%', alignSelf: 'center', width: '100%' },
  feedbackText: { flex: 1, color: '#e67e22', fontSize: 12, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center' },
  modalCard: { backgroundColor: '#fff', borderRadius: 12, padding: 24, width: '85%', maxWidth: 340 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#1e3b4d', textAlign: 'center', marginBottom: 24 },
  spinnerRow: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginBottom: 24 },
  spinnerCol: { alignItems: 'center', gap: 8, minWidth: 68 },
  spinnerLabel: { fontSize: 9, fontWeight: '700', color: '#666', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 },
  spinnerValue: { fontSize: 22, fontWeight: '700', color: '#1e3b4d', minWidth: 50, textAlign: 'center' },
  spinnerBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(30,59,79,0.07)', justifyContent: 'center', alignItems: 'center' },
  modalActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  modalBtnSecondary: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' },
  modalBtnPrimary: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: 'center', backgroundColor: '#1e3b4d' },
  modalBtnSecondaryText: { fontSize: 14, fontWeight: '600', color: '#666' },
  modalBtnPrimaryText: { fontSize: 14, fontWeight: '700', color: '#fff' }
});
