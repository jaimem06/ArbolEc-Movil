import React, { useState, useEffect, useCallback } from 'react';
import { useRoute } from '@react-navigation/native';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  RefreshControl,
  ImageBackground,
  Alert,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, spacing, globalTextStyles, globalComponentStyles } from '@styles/theme';
import { fetchTreeData, TreeDataItem, TreeFilters } from './data/treeListService';
import { getTreeById, transformServerToForm } from './data/TreeApiService';
import { getTreePhotos, isPrincipalFlag } from '../RegisterTree/data/registerService';
import { adoptRemoteTreeForEdit } from '../RegisterTree/data/localTreeService';
import { getServerTreeRegistrationById } from '../RegisterTree/data/serverTreeService';
import TreeCard from './components/TreeCard';
import FilterModal from './components/FilterModal';
import ScreenHeader from '@components/ScreenHeader';
import { StorageService } from '@utils/storage';
import { decodeJWT } from '@modules/auth/data/authService';

const backgroundImage = require('@assets/backgrounds/screen_list.png');

interface TreeListScreenProps {
  navigation: any;
  onToggleDrawer: () => void;
}

export default function TreeListScreen({ navigation, onToggleDrawer }: TreeListScreenProps) {
  const route = useRoute<any>();
  const refreshAt = route.params?.refreshAt;
  const [trees, setTrees] = useState<TreeDataItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [filters, setFilters] = useState<TreeFilters>({});
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [isTestMode, setIsTestMode] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [testModeStartDate, setTestModeStartDate] = useState<Date | null>(null);
  const [testModeEndDate, setTestModeEndDate] = useState<Date | null>(null);
  const [preparing, setPreparing] = useState(false);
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

  // Load test mode flag, current user ID and test session date range
  useEffect(() => {
    const loadSessionInfo = async () => {
      const publicMode = await StorageService.getPublicMode();
      setIsTestMode(publicMode);
      if (publicMode) {
        const [token, startIso, endIso] = await Promise.all([
          StorageService.getToken(),
          StorageService.getTestModeStartDate(),
          StorageService.getTestModeEndDate(),
        ]);
        if (token) {
          const decoded = decodeJWT(token);
          setCurrentUserId(decoded?.user?.id ?? null);
        }
        if (startIso) {
          const d = new Date(startIso);
          if (!isNaN(d.getTime())) setTestModeStartDate(d);
        }
        if (endIso) {
          const d = new Date(endIso);
          if (!isNaN(d.getTime())) setTestModeEndDate(d);
        }
      }
    };
    loadSessionInfo();
  }, []);

  // Initial load
  useEffect(() => {
    loadTrees(1, filters);
  }, []);

  // Refrescar al volver con el param refreshAt (p.ej. si otro flujo reabre la lista tras cambios).
  // En el montaje inicial refreshAt es undefined, así que no duplica la carga inicial.
  useEffect(() => {
    if (refreshAt) loadTrees(1, filters);
  }, [refreshAt]);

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

  // Handle edit tree navigation.
  // Adopta el árbol remoto (synced en tb_arbol) como borrador local pending_update y abre el
  // editor completo (RegisterTree), igual que "Por Corregir" pero en modo edición normal:
  // permite editar/enviar el estado de verificación y oculta la fila de "Mis Registros" hasta
  // presionar Registrar. Requiere internet la primera vez para traer detalle + fotos del servidor.
  const handleEditTree = useCallback(async (item: TreeDataItem) => {
    if (preparing) return;
    setPreparing(true);
    try {
      const result = await getTreeById(item.id);

      if (result.success && result.data) {
        const serverForm = transformServerToForm(result.data);

        // /feature solo trae el campo legacy `tree.foto`; las fotos reales viven en /tree-photos.
        // Sin esto el editor abriría sin imágenes aunque el árbol sí las tenga.
        const serverTreeId = result.data.id || item.id;
        let photoUris = serverForm.photoUris || [];
        let principalPhotoIndex = 0;
        try {
          const photos = await getTreePhotos(serverTreeId);
          if (photos.length > 0) {
            photoUris = photos.map((p) => p.url);
            const idx = photos.findIndex((p) => isPrincipalFlag(p.es_principal));
            principalPhotoIndex = idx >= 0 ? idx : 0;
          }
        } catch (photoErr) {
          console.warn('[TreeListScreen] No se pudieron cargar las fotos del árbol:', photoErr);
        }

        const codePayload = {
          codigoTemporal: item.code ?? undefined,
          codigoFinal: item.code ?? undefined,
          codigo: item.code ?? undefined,
        };

        // Estado de revisión autoritativo desde el espejo tb_arbol (3 estados + observaciones de la
        // web): ni /feature ni transformServerToForm lo garantizan. Sin esto, al editar un árbol
        // 'En revisión' desde "Árboles" el investigador no vería el estado read-only ni el checklist,
        // y la adopción no lo clasificaría como corrección. Mismo patrón que MyRecords/Mapa/Corrections.
        const registration = await getServerTreeRegistrationById(serverTreeId);

        const initialData = {
          ...serverForm,
          photoUris,
          principalPhotoIndex,
          codigoFinal: item.code ?? serverForm.codigoFinal,
          ...(registration
            ? {
                estadoRegistro: registration.estadoRegistro,
                observacionesRevision: registration.observacionesRevision,
              }
            : {}),
        };

        const localTreeId = await adoptRemoteTreeForEdit(
          item.id,
          initialData,
          codePayload,
          { mode: 'edit' },
        );

        navigation.navigate('RegisterTree', {
          localTreeId,
          editSyncStatus: 'synced',
          fromCorrection: false,
          initialData,
          preserveCode: true,
        });
        return;
      }

      if (result.error === 'NO_CONNECTION') {
        Alert.alert(
          'Sin conexión',
          'Conéctate a internet para editar este árbol por primera vez. Una vez descargado, podrás reabrirlo sin conexión.',
        );
        return;
      }

      Alert.alert('No disponible', 'No se pudo obtener el detalle del árbol. Intenta nuevamente.');
    } catch (err) {
      console.warn('[TreeListScreen] handleEditTree error:', err);
      Alert.alert('Error', 'Ocurrió un problema al preparar la edición.');
    } finally {
      setPreparing(false);
    }
  }, [navigation, preparing]);

  // Render header
  const renderHeader = () => (
    <ScreenHeader
      title="Árboles"
      onToggleDrawer={onToggleDrawer}
      icon="park"
      rightAction={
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
      }
    >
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
    </ScreenHeader>
  );

  // Render item
  const renderItem = ({ item }: { item: TreeDataItem }) => {
    let canEdit = true;
    if (isTestMode) {
      // Condición 1: el árbol debe haber sido registrado por el usuario actual
      const registeredByCurrentUser = currentUserId !== null && item.registeredByUserId === currentUserId;

      // Condición 2: el árbol debe haber sido registrado dentro del periodo activo de pruebas
      let withinTestPeriod = true;
      if (item.dateLog && (testModeStartDate || testModeEndDate)) {
        const treeDate = new Date(item.dateLog);
        if (!isNaN(treeDate.getTime())) {
          if (testModeStartDate && treeDate < testModeStartDate) withinTestPeriod = false;
          if (testModeEndDate && treeDate > testModeEndDate) withinTestPeriod = false;
        }
      }

      canEdit = registeredByCurrentUser && withinTestPeriod;
    }
    return <TreeCard item={item} onEdit={canEdit ? handleEditTree : undefined} />;
  };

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
    <ImageBackground source={backgroundImage} style={styles.backgroundImage} resizeMode="cover">
      <View style={[globalComponentStyles.container, { backgroundColor: 'transparent' }]}>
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

        {preparing && (
          <View style={styles.preparingOverlay}>
            <ActivityIndicator size="large" color={colors.primary.green} />
            <Text style={styles.preparingText}>Preparando edición…</Text>
          </View>
        )}
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  backgroundImage: {
    flex: 1,
  },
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
    paddingVertical: spacing.sm,
  },
  menuButton: {
    padding: spacing.xs,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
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
  preparingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  preparingText: {
    color: colors.text.white,
    fontSize: 15,
  },
});
