import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, globalComponentStyles } from '@styles/theme';
import { fetchTreeData, TreeDataItem, TreeFilters } from '../../data/treeListService';
import TreeCard from '../components/TreeCard';
import FilterModal from '../components/FilterModal';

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
  const [totalTrees, setTotalTrees] = useState<number | null>(null);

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

      // Check if there are more items to load
      setHasMore(response.resultALL.length === ITEMS_PER_PAGE);
      
      // Set total if available
      if (response.total !== undefined) {
        setTotalTrees(response.total);
      }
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

  // Initial load
  useEffect(() => {
    loadTrees(1, filters);
  }, []);

  // Handle refresh
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setPage(1);
    setHasMore(true);
    loadTrees(1, filters);
  }, [filters, loadTrees]);

  // Handle load more
  const handleLoadMore = useCallback(() => {
    if (!loading && !loadingMore && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      loadTrees(nextPage, filters);
    }
  }, [loading, loadingMore, hasMore, page, filters, loadTrees]);

  // Handle apply filters
  const handleApplyFilters = useCallback((newFilters: TreeFilters) => {
    setFilters(newFilters);
    setPage(1);
    setHasMore(true);
    setTrees([]);
    loadTrees(1, newFilters);
  }, [loadTrees]);

  // Handle clear filters
  const handleClearFilters = useCallback(() => {
    setFilters({});
    setPage(1);
    setHasMore(true);
    setTrees([]);
    loadTrees(1, {});
  }, [loadTrees]);

  const hasActiveFilters = Object.keys(filters).length > 0;

  // Render header
  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onToggleDrawer} style={styles.menuButton}>
            <MaterialIcons name="menu" size={24} color={colors.text.primary} />
          </TouchableOpacity>

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Árboles</Text>
            {totalTrees !== null && (
              <Text style={styles.headerSubtitle}>{totalTrees} registros</Text>
            )}
          </View>

          <TouchableOpacity
            onPress={() => setFilterModalVisible(true)}
            style={styles.filterButton}
          >
            <MaterialIcons
              name="filter-list"
              size={24}
              color={hasActiveFilters ? colors.primary.green : colors.text.primary}
            />
            {hasActiveFilters && <View style={styles.filterBadge} />}
          </TouchableOpacity>
        </View>

        {hasActiveFilters && (
          <View style={styles.activeFiltersContainer}>
            <View style={styles.activeFiltersContent}>
              <MaterialIcons name="info" size={16} color={colors.primary.green} />
              <Text style={styles.activeFiltersText}>
                Filtros activos ({Object.keys(filters).length})
              </Text>
            </View>
            <TouchableOpacity onPress={handleClearFilters}>
              <Text style={styles.clearFiltersText}>Limpiar</Text>
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    </View>
  );

  // Render item
  const renderItem = ({ item }: { item: TreeDataItem }) => (
    <TreeCard item={item} />
  );

  // Render footer (loading more indicator)
  const renderFooter = () => {
    if (!loadingMore) return null;
    return (
      <View style={styles.loadingMore}>
        <ActivityIndicator size="small" color={colors.primary.green} />
        <Text style={styles.loadingMoreText}>Cargando más árboles...</Text>
      </View>
    );
  };

  // Render empty state
  const renderEmpty = () => {
    if (loading) return null;

    return (
      <View style={styles.emptyContainer}>
        <MaterialIcons
          name={hasActiveFilters ? 'filter-list-off' : 'park'}
          size={64}
          color={colors.text.secondary}
        />
        <Text style={styles.emptyTitle}>
          {hasActiveFilters ? 'No se encontraron árboles' : 'No hay árboles disponibles'}
        </Text>
        <Text style={styles.emptySubtitle}>
          {hasActiveFilters
            ? 'Intenta ajustar los filtros de búsqueda'
            : 'Los datos se cargarán cuando estén disponibles'}
        </Text>
        {hasActiveFilters && (
          <TouchableOpacity
            style={styles.clearFiltersButton}
            onPress={handleClearFilters}
          >
            <Text style={styles.clearFiltersButtonText}>Limpiar Filtros</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={globalComponentStyles.container}>
      {renderHeader()}

      {error && (
        <View style={styles.errorContainer}>
          <MaterialIcons name="error-outline" size={24} color="#E74C3C" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => loadTrees(1, filters)}
          >
            <Text style={styles.retryButtonText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading && page === 1 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary.green} />
          <Text style={styles.loadingText}>Cargando árboles...</Text>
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
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary.green]}
              tintColor={colors.primary.green}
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
    </View>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: colors.primary.dark,
  },
  safeArea: {
    backgroundColor: colors.primary.dark,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  menuButton: {
    padding: spacing.xs,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text.primary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.text.secondary,
    marginTop: 2,
  },
  filterButton: {
    padding: spacing.xs,
    position: 'relative',
  },
  filterBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary.green,
  },
  activeFiltersContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(160, 230, 126, 0.15)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(160, 230, 126, 0.3)',
  },
  activeFiltersContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  activeFiltersText: {
    fontSize: 13,
    color: colors.primary.green,
    fontWeight: '500',
  },
  clearFiltersText: {
    fontSize: 13,
    color: colors.primary.green,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  listContent: {
    paddingVertical: spacing.sm,
    flexGrow: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.md,
  },
  loadingText: {
    fontSize: 14,
    color: colors.text.secondary,
  },
  loadingMore: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  loadingMoreText: {
    fontSize: 13,
    color: colors.text.secondary,
  },
  errorContainer: {
    margin: spacing.lg,
    padding: spacing.lg,
    backgroundColor: '#FFEBEE',
    borderRadius: 8,
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorText: {
    fontSize: 14,
    color: '#C62828',
    textAlign: 'center',
  },
  retryButton: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: '#E74C3C',
    borderRadius: 8,
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text.primary,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  clearFiltersButton: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.primary.green,
    borderRadius: 8,
  },
  clearFiltersButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
