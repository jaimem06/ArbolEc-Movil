import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  RefreshControl,
  SafeAreaView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { spacing, typography, borderRadius } from '@styles/theme';
import { fetchTreeData, TreeDataItem, TreeFilters } from './data/treeListService';
import TreeCard from './components/TreeCard';
import FilterModal from './components/FilterModal';
import ScreenHeader from '@components/ScreenHeader';
import { scale } from '@styles/utils';

interface TreeListScreenProps {
  navigation: any;
  onToggleDrawer: () => void;
}

export default function TreeListScreen({ navigation, onToggleDrawer }: TreeListScreenProps) {
  const [trees, setTrees] = useState<TreeDataItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [filters, setFilters] = useState<TreeFilters>({});
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const ITEMS_PER_PAGE = 20;

  // Load initial data
  const loadTrees = useCallback(async (pageNum: number = 1, currentFilters: TreeFilters = {}) => {
    if (pageNum === 1) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError(null);

    try {
      const response = await fetchTreeData(pageNum, ITEMS_PER_PAGE, currentFilters);
      
      if (pageNum === 1) {
        setTrees(response.resultALL);
      } else {
        setTrees(prev => [...prev, ...response.resultALL]);
      }

      setHasMore(response.resultALL.length === ITEMS_PER_PAGE);
      
    } catch (err: any) {
      setError(err.message || 'Error al cargar los árboles');
      if (pageNum === 1) {
        setTrees([]);
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTrees(1, filters);
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setPage(1);
    setHasMore(true);
    loadTrees(1, filters);
  }, [filters, loadTrees]);

  const handleLoadMore = useCallback(() => {
    if (!loading && !loadingMore && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      loadTrees(nextPage, filters);
    }
  }, [loading, loadingMore, hasMore, page, filters, loadTrees]);

  const handleApplyFilters = useCallback((newFilters: TreeFilters) => {
    setFilters(newFilters);
    setPage(1);
    setHasMore(true);
    setTrees([]);
    loadTrees(1, newFilters);
  }, [loadTrees]);

  const handleClearFilters = useCallback(() => {
    setFilters({});
    setPage(1);
    setHasMore(true);
    setTrees([]);
    loadTrees(1, {});
  }, [loadTrees]);

  const activeFilterCount = Object.keys(filters).length;
  const hasActiveFilters = activeFilterCount > 0;

  const handleEditTree = useCallback((item: TreeDataItem) => {
    navigation.navigate('EditTree', { treeData: item, treeId: item.code });
  }, [navigation]);

  const renderItem = useCallback(({ item }: { item: TreeDataItem }) => (
    <TreeCard item={item} onEdit={handleEditTree} />
  ), [handleEditTree]);

  const filterButton = useMemo(() => (
    <TouchableOpacity
      onPress={() => setFilterModalVisible(true)}
      style={styles.filterBtn}
      activeOpacity={0.7}
    >
      <MaterialIcons
        name="tune"
        size={22}
        color={hasActiveFilters ? '#1E293B' : '#64748B'}
      />
      {hasActiveFilters && (
        <View style={styles.filterBadge}>
          <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
        </View>
      )}
    </TouchableOpacity>
  ), [hasActiveFilters, activeFilterCount]);

  const renderFooter = useCallback(() => {
    if (!loadingMore) return <View style={styles.listFooter} />;
    return (
      <View style={styles.loadingMore}>
        <ActivityIndicator size="small" color="#64748B" />
        <Text style={styles.loadingMoreText}>Cargando más registros...</Text>
      </View>
    );
  }, [loadingMore]);

  const renderEmpty = useCallback(() => {
    if (loading) return null;
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconCircle}>
          <MaterialIcons
            name={hasActiveFilters ? 'search-off' : 'park'}
            size={scale(40)}
            color="#CBD5E1"
          />
        </View>
        <Text style={styles.emptyTitle}>
          {hasActiveFilters ? 'Sin resultados' : 'Lista vacía'}
        </Text>
        <Text style={styles.emptySubtitle}>
          {hasActiveFilters
            ? 'No encontramos árboles que coincidan con tu búsqueda.'
            : 'No hay registros de árboles disponibles en este momento.'}
        </Text>
        {hasActiveFilters && (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={handleClearFilters}
          >
            <Text style={styles.clearBtnText}>Restablecer Filtros</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }, [loading, hasActiveFilters, handleClearFilters]);

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader
        title="Inventario de Árboles"
        onToggleDrawer={onToggleDrawer}
        icon="list-alt"
        rightAction={filterButton}
        backgroundColor="#FFFFFF"
        titleColor="#0F172A"
      />

      {hasActiveFilters && (
        <View style={styles.activeFiltersRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.activeFiltersScroll}>
            <View style={styles.filterPill}>
              <MaterialIcons name="filter-list" size={14} color="#475569" />
              <Text style={styles.filterPillText}>Filtros activos</Text>
            </View>
            <TouchableOpacity style={styles.clearAllLink} onPress={handleClearFilters}>
              <Text style={styles.clearAllLinkText}>Limpiar todo</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      )}

      {error && (
        <View style={styles.errorBanner}>
          <MaterialIcons name="error-outline" size={20} color="#991B1B" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => loadTrees(1, filters)}>
            <Text style={styles.retryText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading && page === 1 ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#1E293B" />
          <Text style={styles.loadingText}>Sincronizando registros...</Text>
        </View>
      ) : (
        <FlatList
          data={trees}
          renderItem={renderItem}
          keyExtractor={(item, index) => `${item.code}-${index}`}
          contentContainerStyle={styles.listContent}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={renderFooter}
          ListEmptyComponent={renderEmpty}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#1E293B"
            />
          }
        />
      )}

      <FilterModal
        visible={filterModalVisible}
        onClose={() => setFilterModalVisible(false)}
        onApply={handleApplyFilters}
        initialFilters={filters}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  filterBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
  },
  filterBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: 'bold',
  },
  activeFiltersRow: {
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingVertical: spacing.sm,
  },
  activeFiltersScroll: {
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  filterPillText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  clearAllLinkText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: 'bold',
    textDecorationLine: 'underline',
  },
  listContent: {
    flexGrow: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: typography.fontSize.sm,
    color: '#64748B',
    fontWeight: '500',
  },
  loadingMore: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  loadingMoreText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '500',
  },
  listFooter: {
    height: spacing.xl,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    padding: spacing.md,
    margin: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: '#FEE2E2',
    gap: spacing.sm,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: '#991B1B',
  },
  retryText: {
    fontSize: 13,
    color: '#991B1B',
    fontWeight: 'bold',
    textDecorationLine: 'underline',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing['4xl'],
    marginTop: scale(60),
  },
  emptyIconCircle: {
    width: scale(80),
    height: scale(80),
    borderRadius: scale(40),
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  emptyTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: spacing.sm,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing['2xl'],
  },
  clearBtn: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: '#1E293B',
    borderRadius: borderRadius.full,
  },
  clearBtnText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  clearAllLink: {
    paddingVertical: 4,
  },
});

