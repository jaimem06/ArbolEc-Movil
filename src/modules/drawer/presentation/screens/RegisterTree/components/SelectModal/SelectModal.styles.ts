import { StyleSheet, Dimensions } from 'react-native'
import { colors, spacing, borderRadius, shadows } from '@styles/theme'

const { height: screenHeight } = Dimensions.get('window')

export const getIconSizes = (isTablet: boolean) => ({
  closeIcon: isTablet ? 28 : 22,
  searchIcon: isTablet ? 20 : 18,
  addNewIcon: isTablet ? 20 : 18,
  selectedItemCloseIcon: isTablet ? 18 : 14,
  optionCheckboxIcon: isTablet ? 24 : 20,
})

export const createSelectModalStyles = (
  isTablet: boolean,
  modalMaxHeight = screenHeight * (isTablet ? 0.72 : 0.88),
  optionListHeight = isTablet ? 56 : 44,
) =>
  StyleSheet.create({
    overlayContainer: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
      justifyContent: 'flex-end',
    },
    keyboardAvoidContainer: {
      width: '100%',
    },
    modalContainer: {
      width: '100%',
      maxHeight: modalMaxHeight,
      backgroundColor: colors.primary.dark,
      borderTopLeftRadius: borderRadius.xl,
      borderTopRightRadius: borderRadius.xl,
      overflow: 'hidden',
    },
    handleBar: {
      width: 68,
      height: 5,
      backgroundColor: colors.primary.green,
      borderRadius: 2,
      alignSelf: 'center',
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
    },

    headerContainer: {
      paddingHorizontal: isTablet ? spacing.xl : spacing.lg,
      paddingTop: isTablet ? spacing.md : spacing.sm,
      paddingBottom: isTablet ? spacing.lg : spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: 1,
      borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    },
    headerTitleGroup: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      marginRight: spacing.md,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    headerTitle: {
      flexShrink: 1,
      fontSize: isTablet ? 26 : 20,
      fontWeight: '400',
      color: colors.primary.green,
      letterSpacing: 0.5,
    },
    headerIconButton: {
      width: isTablet ? 42 : 36,
      height: isTablet ? 42 : 36,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background.transparent,
      borderWidth: 0,
    },
    closeButton: {
      width: isTablet ? 44 : 36,
      height: isTablet ? 44 : 36,
      backgroundColor: colors.status.error,
      borderRadius: borderRadius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    topSearchWrapper: {
      paddingHorizontal: isTablet ? spacing.xl : spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
      backgroundColor: colors.primary.dark,
      borderBottomWidth: 1,
      borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    },

    contentWrapper: {
      minHeight: 0,
      paddingHorizontal: isTablet ? spacing.xl : spacing.lg,
      paddingTop: isTablet ? spacing.lg : spacing.md,
      paddingBottom: spacing.xs,
      width: '100%',
    },

    bottomControls: {
      paddingHorizontal: isTablet ? spacing.xl : spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
      gap: spacing.sm,
      backgroundColor: colors.primary.dark,
      borderTopWidth: 1,
      borderTopColor: 'rgba(255, 255, 255, 0.08)',
    },
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
      borderRadius: borderRadius.full,
      paddingHorizontal: spacing.lg,
      paddingVertical: isTablet ? spacing.xs : 0,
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
    searchCloseButton: {
      padding: spacing.xs,
      marginLeft: spacing.xs,
      borderRadius: borderRadius.full,
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    inlineAddNewButton: {
      marginTop: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: isTablet ? spacing.sm : spacing.xs,
      paddingHorizontal: spacing.md,
      backgroundColor: 'rgba(160, 230, 126, 0.08)',
      borderRadius: borderRadius.base,
      borderWidth: 1,
      borderColor: 'rgba(160, 230, 126, 0.32)',
    },
    inlineAddNewButtonDisabled: {
      opacity: 0.65,
    },
    inlineAddNewText: {
      flexShrink: 1,
      fontSize: isTablet ? 16 : 14,
      color: colors.primary.green,
      fontWeight: '700',
      textAlign: 'center',
    },
    alreadyExistsText: {
      marginTop: 8,
      fontSize: isTablet ? 14 : 12,
      color: '#e67e00',
      fontWeight: '600',
      textAlign: 'center',
    },

    addNewButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: isTablet ? spacing.sm : spacing.xs,
      paddingHorizontal: spacing.md,
      backgroundColor: 'rgba(160, 230, 126, 0.05)',
      borderRadius: borderRadius.full,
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
      textAlign: 'center',
    },

    emptyContainer: {
      flex: 1,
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
      paddingBottom: spacing.xs,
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
      height: optionListHeight,
      flexGrow: 0,
    },
    optionsListMultiSelect: {
      height: optionListHeight,
      flexGrow: 0,
    },
    optionsListContent: {
      paddingBottom: isTablet ? spacing.xl : spacing.lg,
    },
    optionsGrid: {
      height: optionListHeight,
      flexGrow: 0,
    },
    gridRow: {
      gap: spacing.xs,
      justifyContent: 'space-between',
    },
    taxonomyGridRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      justifyContent: 'space-between',
    },
    // Grid finito con icono (Copa, Rectitud, Madurez, Floración, Fructificación, Espacio):
    // flujo natural que se envuelve y se dimensiona al ancho real del dispositivo.
    iconGridWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-start',
      columnGap: spacing.sm,
      rowGap: spacing.sm,
      paddingBottom: isTablet ? spacing.xl : spacing.lg,
    },
    // Celda del grid con wrap: ancho relativo (se pasa inline), sin flex:1 (en wrap no reparte
    // por fila). Apila icono sobre texto centrado.
    iconGridCell: {
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minWidth: 0,
      paddingHorizontal: spacing.xs,
    },
    sectionHeader: {
      paddingTop: spacing.xs,
      paddingBottom: spacing.xs,
      backgroundColor: colors.primary.dark,
    },
    sectionHeaderText: {
      fontSize: isTablet ? 14 : 12,
      color: colors.primary.green,
      fontWeight: '700',
    },
    optionSeparator: {
      height: spacing.md,
    },
    optionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: isTablet ? spacing.md : spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: borderRadius.base,
      backgroundColor: colors.primary.white,
      borderWidth: 1,
      borderColor: 'rgba(160, 230, 126, 0.35)',
      minHeight: isTablet ? 48 : 40,
    },
    optionItemRecommended: {
      backgroundColor: 'rgba(160, 230, 126, 0.18)',
      borderColor: colors.primary.green,
    },
    optionItemUsual: {
      borderColor: 'rgba(160, 230, 126, 0.78)',
    },
    optionItemUnusual: {
      opacity: 0.48,
      backgroundColor: 'rgba(255, 255, 255, 0.72)',
      borderColor: 'rgba(255, 255, 255, 0.16)',
    },
    optionItemGrid: {
      flex: 1,
      maxWidth: '49%',
      minWidth: 0,
    },
    taxonomyOptionItem: {
      flex: 1,
      maxWidth: '32%',
      minWidth: 0,
      // Columna: label arriba, badge "Nuevo" y acciones (editar/eliminar) apilados debajo, para
      // que en celulares (celda angosta de 3 columnas) no se amontonen en una sola fila.
      flexDirection: 'column',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.xs,
      justifyContent: 'center',
    },
    taxonomyOptionPlaceholder: {
      flex: 1,
      maxWidth: '32%',
      minWidth: 0,
    },
    // Celda de grid3 con icono: icono arriba y texto centrado debajo.
    iconOptionItem: {
      flexDirection: 'column',
      justifyContent: 'center',
      paddingVertical: isTablet ? spacing.md : spacing.sm,
      minHeight: isTablet ? 100 : 84,
    },
    iconOptionIconWrap: {
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: isTablet ? spacing.sm : spacing.xs,
    },
    iconOptionIconMuted: {
      opacity: 0.68,
    },
    optionItemSelected: {
      opacity: 1,
      backgroundColor: colors.primary.white,
      borderColor: colors.primary.green,
      borderWidth: 3,
    },
    twoColumnOptionsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
    },
    twoColumnOptionItem: {
      width: '48.5%',
    },
    optionItemBorder: {},
    optionCheckboxContainer: {
      marginRight: spacing.md,
    },
    optionText: {
      fontSize: isTablet ? 16 : 14,
      lineHeight: isTablet ? 20 : 18,
      color: colors.text.dark,
      flex: 1,
      letterSpacing: 0,
      textAlign: 'left',
      textAlignVertical: 'center',
      includeFontPadding: false,
    },
    optionTextUnusual: {
      color: colors.text.white,
      fontWeight: '700',
    },
    optionTextSelected: {
      color: colors.text.dark,
      fontWeight: '700',
    },
    // Fila superior de la celda de taxonomía: etiqueta + botón de 3 puntos juntos.
    taxonomyHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      gap: spacing.xs,
    },
    taxonomyOptionText: {
      fontSize: isTablet ? 16 : 13,
      lineHeight: isTablet ? 20 : 17,
      textAlign: 'center',
      // Comparte la fila con el botón de 3 puntos: ocupa el espacio disponible (flex:1).
      flex: 1,
    },

    confirmWrapper: {
      paddingTop: spacing.xs,
    },
    confirmButton: {
      paddingVertical: isTablet ? spacing.sm : spacing.xs,
      backgroundColor: colors.primary.medium,
      borderRadius: borderRadius.lg,
      alignItems: 'center',
      ...shadows.md,
      borderColor: colors.primary.green,
      borderWidth: 2,
    },
    confirmButtonText: {
      fontSize: isTablet ? 18 : 14,
      color: colors.primary.white,
      fontWeight: '700',
      letterSpacing: 0,
    },

    loadingContainer: {
      padding: spacing.xl,
      alignItems: 'center',
    },
    loadingText: {
      fontSize: isTablet ? 22 : 16,
      color: colors.text.secondary,
      marginTop: spacing.md,
    },

    pendingBadge: {
      backgroundColor: 'rgba(230, 126, 0, 0.18)',
      borderRadius: 4,
      borderWidth: 1,
      borderColor: 'rgba(230, 126, 0, 0.55)',
      paddingHorizontal: 5,
      paddingVertical: 1,
      marginTop: 2,
      alignSelf: 'center',
    },
    pendingBadgeText: {
      fontSize: 10,
      color: '#e67e00',
      fontWeight: '600',
    },
    // Botón de 3 puntos (kebab) en cada opción pendiente.
    pendingMenuButton: {
      width: isTablet ? 34 : 28,
      height: isTablet ? 34 : 28,
      borderRadius: borderRadius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.04)',
      borderWidth: 1,
      borderColor: 'rgba(0, 0, 0, 0.10)',
    },
    // Menú de acciones (3 puntos → Editar/Eliminar/Cancelar).
    actionMenuBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    actionMenuCard: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: colors.primary.white,
      borderRadius: borderRadius.lg,
      paddingVertical: spacing.sm,
      ...shadows.lg,
    },
    actionMenuTitle: {
      fontSize: isTablet ? 16 : 14,
      fontWeight: '700',
      color: colors.text.dark,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.xs,
    },
    actionMenuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: isTablet ? spacing.md : spacing.sm + 2,
      paddingHorizontal: spacing.lg,
    },
    actionMenuItemText: {
      fontSize: isTablet ? 18 : 15,
      fontWeight: '600',
      color: colors.text.dark,
    },
    actionMenuItemTextDanger: {
      color: colors.status.error,
    },
    actionMenuCancelItem: {
      justifyContent: 'center',
      borderTopWidth: 1,
      borderTopColor: 'rgba(0, 0, 0, 0.08)',
      marginTop: spacing.xs,
    },
    actionMenuCancelText: {
      color: colors.text.medium,
    },
    editPanelTitle: {
      color: colors.text.white,
      fontSize: isTablet ? 20 : 16,
      fontWeight: '700',
      marginBottom: spacing.md,
    },
  })

export default createSelectModalStyles
