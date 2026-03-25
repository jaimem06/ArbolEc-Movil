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
    width: '90%',
    maxHeight: screenHeight * 0.9,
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
    fontWeight: '400',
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
    borderWidth: 1,
    borderColor: colors.primary.green,
  },
  selectedItemText: {
    fontSize: isTablet ? 24 : 16,
    color: colors.primary.dark,
    fontWeight: '500',
  },
  unselectedItemChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary.white,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  unselectedItemText: {
    fontSize: isTablet ? 24 : 16,
    color: colors.primary.medium,
    fontWeight: '500',
  },

  optionsList: {
    maxHeight: screenHeight * (isTablet ? 0.65 : 0.70),
    flexGrow: 0,
  },
  optionsListMultiSelect: {
    maxHeight: screenHeight * 0.65,
    flexGrow: 0,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'stretch', // que el contenido ocupe todo el alto
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm, // menos padding horizontal
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
    backgroundColor: colors.primary.white,
    borderWidth: 2,
    borderColor: colors.primary.green,
    minHeight: 0, // Permite que la altura se ajuste al contenido
    height: 'auto', // permite altura dinámica
    justifyContent: 'center', // centra el texto verticalmente
  },
  twoColumnOptionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  twoColumnOptionItem: {
    width: '48.5%',
  },
  optionItemBorder: {
  },
  optionCheckboxContainer: {
    marginRight: spacing.md,
  },
  optionText: {
    fontSize: isTablet ? 16 : 14,
    lineHeight: isTablet ? 18 : 16,
    color: colors.text.dark,
    flex: 1,
    letterSpacing: 0.3,
    textAlign: 'center', // centra el texto
    textAlignVertical: 'center', // centra verticalmente el texto multilinea
    includeFontPadding: false, // elimina padding extra en Android
  },

  confirmButton: {
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary.medium,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    ...shadows.md,
    borderColor: colors.primary.green,
    borderWidth: 4,
  },
  confirmButtonText: {
    fontSize: isTablet ? 22 : 16,
    color: colors.primary.white,
    fontWeight: '700',
    letterSpacing: 1,},

  loadingContainer: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: isTablet ? 22 : 16,
    color: colors.text.secondary,
    marginTop: spacing.md,
  },
});

export default createSelectModalStyles;