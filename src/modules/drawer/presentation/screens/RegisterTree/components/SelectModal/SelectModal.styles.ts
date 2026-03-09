import { StyleSheet, Dimensions } from 'react-native';
import { colors, spacing, borderRadius, shadows } from '@styles/theme';

const { height: screenHeight } = Dimensions.get('window');

export const getIconSizes = (isTablet: boolean) => ({
  closeIcon: isTablet ? 28 : 22,
  searchIcon: isTablet ? 20 : 18,
  addNewIcon: isTablet ? 20 : 18,
  selectedItemCloseIcon: isTablet ? 18 : 14,
  optionCheckboxIcon: isTablet ? 24 : 20,
});

export const createSelectModalStyles = (isTablet: boolean) => StyleSheet.create({
  overlayContainer: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.80)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  modalContainer: {
    width: isTablet ? '80%' : '90%',
    maxWidth: isTablet ? '75%' : undefined,
    maxHeight: isTablet ? '85%' : screenHeight * 0.85,
    padding: 0,
    backgroundColor: colors.primary.dark,
    borderRadius: borderRadius.xl,
    ...shadows.lg,
    overflow: 'hidden',
  },

  headerContainer: {
    paddingHorizontal: isTablet ? spacing.xl : spacing.lg,
    paddingTop: isTablet ? spacing.xl : spacing.lg,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.primary.dark,
  },
  headerTitle: {
    flex: 1,
    fontSize: isTablet ? 26 : 20,
    fontWeight: '200',
    color: colors.primary.green,
    letterSpacing: 0.5,
  },
  closeButton: {
    padding: spacing.xs,
    backgroundColor: colors.status.error,
    borderRadius: borderRadius.full,
  },

  contentWrapper: {
    paddingHorizontal: isTablet ? spacing.xl : spacing.lg,
    paddingBottom: isTablet ? spacing.xl : spacing.lg,
    width: '100%',
  },

  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.lg,
    paddingVertical: isTablet ? spacing.sm : spacing.xs,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  searchIconContainer: {
    marginRight: spacing.sm,
    opacity: 0.7,
  },
  searchInput: {
    flex: 1,
    paddingVertical: isTablet ? spacing.sm : spacing.sm,
    fontSize: isTablet ? 18 : 14,
    color: colors.text.white,
    fontWeight: '500',
  },

  addNewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: isTablet ? spacing.sm : spacing.sm,
    backgroundColor: 'rgba(160, 230, 126, 0.05)',
    borderRadius: borderRadius.full,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.3)',
    borderStyle: 'solid',
  },
  addNewIconContainer: {
    marginRight: spacing.xs,
  },
  addNewText: {
    fontSize: isTablet ? 16 : 14,
    color: colors.primary.green,
    fontWeight: '600',
    letterSpacing: 0.5,
  },

  emptyContainer: {
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.6,
  },
  emptyText: {
    fontSize: isTablet ? 18 : 14,
    color: colors.text.secondary,
    textAlign: 'center',
  },

  selectedItemsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  selectedItemChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.green,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    ...shadows.sm,
  },
  selectedItemText: {
    fontSize: isTablet ? 16 : 12,
    color: colors.primary.dark,
    fontWeight: '600',
    marginRight: spacing.xs,
  },
  unselectedItemChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  unselectedItemText: {
    fontSize: isTablet ? 16 : 12,
    color: 'rgba(255, 255, 255, 0.7)',
    fontWeight: '500',
  },

  optionsList: {
    maxHeight: screenHeight * (isTablet ? 0.30 : 0.35),
    flexGrow: 0,
  },
  optionsListMultiSelect: {
    maxHeight: screenHeight * 0.30,
    flexGrow: 0,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: isTablet ? spacing.md : spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  optionItemBorder: {
  },
  optionCheckboxContainer: {
    marginRight: spacing.md,
  },
  optionText: {
    fontSize: isTablet ? 18 : 16,
    lineHeight: isTablet ? 27 : 25,
    color: 'rgba(255, 255, 255, 0.9)',
    flex: 1,
    letterSpacing: 0.3,
  },

  confirmButton: {
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary.green,
    borderRadius: borderRadius.full,
    alignItems: 'center',
    ...shadows.md,
  },
  confirmButtonText: {
    fontSize: isTablet ? 18 : 14,
    color: colors.primary.dark,
    fontWeight: '700'
  },

  loadingContainer: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: isTablet ? 16 : 14,
    color: colors.text.secondary,
    marginTop: spacing.md,
  },
});

export default createSelectModalStyles;