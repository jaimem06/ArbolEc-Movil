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
    paddingBottom: Platform.OS === 'ios' ? spacing.xl + 34 : spacing.xl,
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
  containerTablet: {
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    paddingHorizontal: spacing.xl,
    maxHeight: '80%',
  },

  // Handle de arrastre
  dragHandle: {
    width: 40,
    height: 4,
    backgroundColor: 'rgba(160, 230, 126, 0.4)',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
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
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
    color: colors.primary.green,
    fontFamily: typography.fontFamily.primary,
    lineHeight: 28,
  },
  commonNameTablet: {
    fontSize: typography.fontSize['3xl'],
    lineHeight: 36,
  },
  
  scientificName: {
    fontSize: typography.fontSize.lg,
    color: colors.text.tertiary,
    marginTop: spacing.xs,
    fontFamily: typography.fontFamily.elegant,
  },
  scientificNameTablet: {
    fontSize: typography.fontSize.xl,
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
  statCardTablet: {
    padding: spacing.lg,
    borderRadius: borderRadius.xl,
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
  statValueTablet: {
    fontSize: typography.fontSize.xl,
  },

  // Secciones
  sectionTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: colors.primary.green,
    marginBottom: spacing.md,
    fontFamily: typography.fontFamily.primary,
  },
  sectionTitleTablet: {
    fontSize: typography.fontSize.xl,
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
  },
  
  healthTagYellow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.status.warning,
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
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

  healthTagSuperscript: {
    color: 'white',
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
    position: 'absolute',
    margin: spacing.xs,
    top: -2,
    right: -8,
    backgroundColor: colors.status.warning,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    textAlign: 'center',
    lineHeight: 16,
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
  codeTextTablet: {
    fontSize: typography.fontSize.lg,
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
  actionButtonTablet: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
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
  loadingTextTablet: {
    fontSize: typography.fontSize.xl,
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
  errorTextTablet: {
    fontSize: typography.fontSize.xl,
  },

  // Estilos legacy mantenidos para compatibilidad
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: spacing.xl,
  },
  statBox: {
    backgroundColor: colors.primary.medium,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    width: '32%',
    marginHorizontal: spacing.xs,
  },
  statValueGreen: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: colors.primary.green,
    textAlign: 'center',
    fontFamily: typography.fontFamily.primary,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(160, 230, 126, 0.2)',
    paddingBottom: spacing.sm,
  },
  healthContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    marginVertical: spacing.md,
  },
  healthBadge: {
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.sm, 
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    minWidth: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  healthBadgeText: {
    color: colors.primary.green,
    fontSize: typography.fontSize.xs, 
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
  viewMoreButton: {
    backgroundColor: colors.primary.green,
    borderRadius: borderRadius.base,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  viewMoreButtonText: {
    color: colors.primary.dark,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    fontFamily: typography.fontFamily.primary,
  },
});