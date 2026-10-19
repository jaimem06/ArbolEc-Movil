import React, { memo } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { borderRadius, spacing } from '@styles/theme';
import type { TreeFilters, TreeListCounts, TreeSort } from '../data/treeListService';
import {
  LIST_COLORS,
  QUICK_FILTERS,
  SORT_OPTIONS,
  describeActiveFilters,
  formatCount,
  isQuickFilterActive,
} from './treeListUi';

interface TreeListToolbarProps {
  searchText: string;
  onSearchChange: (text: string) => void;
  filters: TreeFilters;
  sort: TreeSort;
  counts: TreeListCounts | null;
  loading: boolean;
  onToggleQuickFilter: (patch: Partial<TreeFilters>) => void;
  onRemoveFilter: (key: keyof TreeFilters) => void;
  onClearAll: () => void;
  onOpenFilters: () => void;
  onOpenSort: () => void;
}

/** Búsqueda, orden, filtros y resumen del inventario, fijos sobre la lista. */
function TreeListToolbar({
  searchText,
  onSearchChange,
  filters,
  sort,
  counts,
  loading,
  onToggleQuickFilter,
  onRemoveFilter,
  onClearAll,
  onOpenFilters,
  onOpenSort,
}: TreeListToolbarProps) {
  const activeChips = describeActiveFilters(filters);
  // Los atajos ya se ven marcados en la barra rápida; aquí solo los filtros del panel avanzado.
  const advancedChips = activeChips.filter(
    (chip) => !QUICK_FILTERS.some((quick) => Object.keys(quick.patch).includes(chip.key) && isQuickFilterActive(filters, quick.patch)),
  );
  const sortLabel = SORT_OPTIONS.find((option) => option.value === sort)?.label ?? '';
  const hasAnyFilter = activeChips.length > 0 || Boolean(searchText.trim());

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <MaterialIcons name="search" size={20} color={LIST_COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={searchText}
            onChangeText={onSearchChange}
            placeholder="Buscar código, especie, nombre común, sitio…"
            placeholderTextColor={LIST_COLORS.textSubtle}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Buscar árboles"
          />
          {searchText ? (
            <TouchableOpacity onPress={() => onSearchChange('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button" accessibilityLabel="Borrar búsqueda">
              <MaterialIcons name="close" size={18} color={LIST_COLORS.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        <TouchableOpacity style={styles.toolButton} onPress={onOpenSort} accessibilityRole="button"
          accessibilityLabel={`Ordenar. Actual: ${sortLabel}`}>
          <MaterialIcons name="sort" size={22} color={sort !== 'recent' ? LIST_COLORS.accent : LIST_COLORS.textStrong} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolButton} onPress={onOpenFilters} accessibilityRole="button"
          accessibilityLabel={`Filtros${activeChips.length ? `, ${activeChips.length} activos` : ''}`}>
          <MaterialIcons name="tune" size={22} color={activeChips.length ? LIST_COLORS.accent : LIST_COLORS.textStrong} />
          {activeChips.length > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{activeChips.length}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}
        keyboardShouldPersistTaps="handled">
        {QUICK_FILTERS.map((quick) => {
          const active = isQuickFilterActive(filters, quick.patch);
          return (
            <TouchableOpacity
              key={quick.key}
              style={[styles.quickChip, active && styles.quickChipActive]}
              onPress={() => onToggleQuickFilter(quick.patch)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <MaterialIcons name={quick.icon} size={14} color={active ? '#0F2A1C' : LIST_COLORS.textMuted} />
              <Text style={[styles.quickText, active && styles.quickTextActive]}>{quick.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {advancedChips.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.activeRow}>
          {advancedChips.map((chip) => (
            <TouchableOpacity key={chip.key} style={styles.activeChip} onPress={() => onRemoveFilter(chip.key)}
              accessibilityRole="button" accessibilityLabel={`Quitar filtro ${chip.label}`}>
              <Text style={styles.activeText} numberOfLines={1}>{chip.label}</Text>
              <MaterialIcons name="close" size={14} color={LIST_COLORS.accent} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.summaryRow}>
        <Text style={styles.summaryText} numberOfLines={1}>
          {counts
            ? `${formatCount(counts.total)} ${counts.total === 1 ? 'árbol' : 'árboles'}${counts.local ? ` · ${formatCount(counts.local)} pendientes` : ''}`
            : loading ? 'Cargando…' : ''}
          {sort !== 'recent' ? `  ·  ${sortLabel}` : ''}
        </Text>
        {hasAnyFilter ? (
          <TouchableOpacity onPress={onClearAll} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.clearText}>Limpiar</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Transparente: el fondo y el redondeado inferior los pone la tarjeta del encabezado
  // (TreeListScreen), así título y barra se ven como una sola pieza.
  container: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.lg,
    backgroundColor: LIST_COLORS.surfaceStrong,
    borderWidth: 1,
    borderColor: LIST_COLORS.divider,
  },
  searchInput: {
    flex: 1,
    color: LIST_COLORS.textStrong,
    fontSize: 14,
    paddingVertical: 0,
  },
  toolButton: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: LIST_COLORS.surfaceStrong,
    borderWidth: 1,
    borderColor: LIST_COLORS.divider,
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: LIST_COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#0F2A1C',
    fontSize: 10,
    fontWeight: '800',
  },
  quickRow: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: borderRadius.full,
    backgroundColor: LIST_COLORS.surface,
    borderWidth: 1,
    borderColor: LIST_COLORS.divider,
  },
  quickChipActive: {
    backgroundColor: LIST_COLORS.accent,
    borderColor: LIST_COLORS.accent,
  },
  quickText: {
    color: LIST_COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  quickTextActive: {
    color: '#0F2A1C',
    fontWeight: '700',
  },
  activeRow: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 220,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.45)',
    backgroundColor: 'rgba(160, 230, 126, 0.08)',
  },
  activeText: {
    flexShrink: 1,
    color: LIST_COLORS.accent,
    fontSize: 12,
    fontWeight: '600',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md + 2,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  summaryText: {
    flex: 1,
    color: LIST_COLORS.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  clearText: {
    color: LIST_COLORS.accent,
    fontSize: 12,
    fontWeight: '700',
  },
});

export default memo(TreeListToolbar);
