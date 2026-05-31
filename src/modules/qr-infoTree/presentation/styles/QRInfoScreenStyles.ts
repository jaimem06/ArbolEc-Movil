import { StyleSheet } from 'react-native';
import { colors, typography, spacing, borderRadius, shadows } from '@styles/theme';
import { scale } from '@styles/utils';

export const qrInfoScreenStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: '#FFFFFF',
  },

  backButton: {
    zIndex: 10,
  },

  backButtonContainer: {
    width: scale(36),
    height: scale(36),
    borderRadius: borderRadius.full,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },

  headerTitle: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: '#1E293B',
    fontFamily: typography.fontFamily.primary,
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  headerTitleTablet: {
    fontSize: typography.fontSize.lg,
  },

  scrollContainer: {
    flex: 1,
  },

  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },

  // Hero Header - Compact & Elegant
  heroHeader: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: spacing.xl,
  },

  treeIconContainer: {
    width: scale(60),
    height: scale(60),
    borderRadius: borderRadius.full,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  commonName: {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: spacing.xs,
    fontFamily: typography.fontFamily.primary,
  },

  commonNameTablet: {
    fontSize: typography.fontSize['3xl'],
  },

  scientificName: {
    fontSize: typography.fontSize.sm,
    fontStyle: 'italic',
    color: colors.primary.green,
    textAlign: 'center',
    marginBottom: spacing.lg,
    fontFamily: typography.fontFamily.elegant,
  },

  scientificNameTablet: {
    fontSize: typography.fontSize.base,
  },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },

  healthStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
  },

  healthStatusText: {
    color: '#FFFFFF',
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    marginLeft: spacing.xs,
    fontFamily: typography.fontFamily.primary,
    textTransform: 'uppercase',
  },

  codeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
  },

  codeTagText: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    color: '#64748B',
    marginLeft: spacing.xs,
    fontFamily: typography.fontFamily.primary,
  },

  // Stats Row - Minimalist
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: spacing['3xl'],
    paddingVertical: spacing.md,
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.lg,
  },

  statCard: {
    alignItems: 'center',
    flex: 1,
  },

  statLabel: {
    fontSize: scale(9),
    color: '#94A3B8',
    marginBottom: spacing.xs,
    fontFamily: typography.fontFamily.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  statValue: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: '#334155',
    fontFamily: typography.fontFamily.primary,
  },

  // Content Sections - No Cards, just dividers
  infoSection: {
    marginBottom: spacing['2xl'],
  },

  sectionTitle: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    color: '#94A3B8',
    marginBottom: spacing.lg,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },

  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },

  infoLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  infoLabel: {
    fontSize: typography.fontSize.sm,
    color: '#475569',
    marginLeft: spacing.md,
    fontFamily: typography.fontFamily.primary,
  },

  infoValue: {
    fontSize: typography.fontSize.sm,
    color: '#1E293B',
    fontWeight: typography.fontWeight.semibold,
    fontFamily: typography.fontFamily.primary,
  },

  // Health Section
  healthSection: {
    marginBottom: spacing['3xl'],
  },

  healthTags: {
    flexDirection: 'column',
    gap: spacing.sm,
  },

  healthTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#FEE2E2',
  },

  healthTagText: {
    color: '#991B1B',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    marginLeft: spacing.md,
    fontFamily: typography.fontFamily.primary,
  },

  // Footer Actions
  footer: {
    marginTop: spacing.xl,
    gap: spacing.md,
  },

  mainButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E293B',
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.full,
    ...shadows.sm,
  },

  mainButtonText: {
    color: '#FFFFFF',
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    marginLeft: spacing.sm,
    fontFamily: typography.fontFamily.primary,
  },

  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  secondaryButtonText: {
    color: '#475569',
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    marginLeft: spacing.sm,
    fontFamily: typography.fontFamily.primary,
  },

  // Modal Report (Light Mode)
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },

  modalContainer: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
    padding: spacing.xl,
    maxHeight: '90%',
  },

  modalHeader: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },

  modalTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
    marginTop: spacing.sm,
  },

  formGroup: {
    marginBottom: spacing.xl,
  },

  formLabel: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    color: '#64748B',
    marginBottom: spacing.md,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  pillContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },

  pill: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  pillActive: {
    backgroundColor: '#1E293B',
    borderColor: '#1E293B',
  },

  pillText: {
    fontSize: typography.fontSize.xs,
    color: '#475569',
    fontWeight: typography.fontWeight.medium,
  },

  pillTextActive: {
    color: '#FFFFFF',
    fontWeight: typography.fontWeight.bold,
  },

  input: {
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    color: '#0F172A',
    fontSize: typography.fontSize.base,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  textArea: {
    height: scale(100),
    textAlignVertical: 'top',
  },

  photoPlaceholder: {
    height: scale(100),
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },

  photoPlaceholderText: {
    fontSize: typography.fontSize.xs,
    color: '#64748B',
    marginTop: spacing.sm,
    fontWeight: typography.fontWeight.bold,
  },

  modalFooter: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },

  modalButton: {
    flex: 1,
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },

  modalButtonCancel: {
    backgroundColor: '#F1F5F9',
  },

  modalButtonSubmit: {
    backgroundColor: '#1E293B',
  },

  modalButtonText: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: '#475569',
  },

  modalButtonTextSubmit: {
    color: '#FFFFFF',
  },
});