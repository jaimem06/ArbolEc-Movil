import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRoute } from '@react-navigation/native';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  ImageBackground,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { borderRadius, colors, globalComponentStyles, shadows, spacing } from '@styles/theme';
import ScreenHeader from '@components/ScreenHeader';
import LoadingOverlay from '@components/Loader/LoadingOverlay';
import { StorageService } from '@utils/storage';
import { decodeJWT } from '@modules/auth/data/authService';
import { useTenantPermissionsStore, useTenantPreparationStore } from '@store/index';
import {
  fetchTreeData,
  type TreeDataItem,
  type TreeFilters,
  type TreeListCounts,
  type TreeSort,
} from './data/treeListService';
import TreeCard from './components/TreeCard';
import FilterModal from './components/FilterModal';
import SortModal from './components/SortModal';
import TreeListToolbar from './components/TreeListToolbar';
import { LIST_COLORS } from './components/treeListUi';
import { getTreeDetailCache, prepareTreeDetail } from '../RegisterTree/data/treeDetailService';
import { adoptRemoteTreeForEdit } from '../RegisterTree/data/localTreeService';
import { getServerTreeRegistrationById } from '../RegisterTree/data/serverTreeService';
import { ensureTreeMirrorUpToDate } from './data/inconvenienceMirrorRepair';

interface TreeListScreenProps {
  navigation: any;
  onToggleDrawer: () => void;
}

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 300;
/** Tiempo mínimo del loader al aplicar un filtro, búsqueda u orden: la consulta local suele tardar
 *  menos que el cierre del panel y el usuario no veía que la lista se estaba recalculando. */
const MIN_LOADER_MS = 450;
/** Desde qué desplazamiento se ofrece volver arriba. */
const SCROLL_TOP_THRESHOLD = 900;

interface TestSession {
  userId: string | null;
  start: Date | null;
  end: Date | null;
}

const parseDate = (iso: string | null): Date | null => {
  if (!iso) return null;
  const date = new Date(iso);
  return isNaN(date.getTime()) ? null : date;
};

export default function TreeListScreen({ navigation, onToggleDrawer }: TreeListScreenProps) {
  const route = useRoute<any>();
  const refreshAt = route.params?.refreshAt;
  // Llegada desde la ficha pública ("Ver detalle completo"): se busca el código y se despliega la tarjeta.
  const focusTreeId: string | undefined = route.params?.focusTreeId;
  const focusCode: string | null | undefined = route.params?.focusCode;

  const [trees, setTrees] = useState<TreeDataItem[]>([]);
  const [counts, setCounts] = useState<TreeListCounts | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState<TreeFilters>({});
  const [sort, setSort] = useState<TreeSort>('recent');
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [isPreparingEdit, setIsPreparingEdit] = useState(false);
  // Modo prueba: solo se editan árboles del usuario registrados dentro del periodo de la sesión.
  const [testSession, setTestSession] = useState<TestSession | null>(null);
  const canUpdate = useTenantPermissionsStore((s) => s.canUpdate);
  // La lista incluye árboles de otros tenants del cantón (solo lectura): editar exige el tenant activo.
  const [activeTenantId, setActiveTenantId] = useState<number | null>(null);
  useEffect(() => {
    void useTenantPermissionsStore.getState().refresh();
    StorageService.getSelectedTenantId().then(setActiveTenantId).catch(() => {});
  }, []);

  const listRef = useRef<FlatList<TreeDataItem>>(null);
  // Descarta respuestas de una consulta anterior (búsqueda que cambió mientras cargaba).
  const requestIdRef = useRef(0);
  // Actualización del inventario local con el servidor (descarga completa si cambió el contrato). Mientras
  // corre, la lista avisa y el panel de filtros pospone el conteo: un conteo a medias daría cifras parciales.
  const [inventoryRefreshing, setInventoryRefreshing] = useState(false);
  const [inventoryRevision, setInventoryRevision] = useState(0);

  useEffect(() => {
    if (!focusTreeId) return;
    // Sin debounce: la búsqueda por código debe aplicarse antes de la primera carga.
    const code = focusCode?.trim() ?? '';
    setFilters({});
    setSearchText(code);
    setDebouncedSearch(code);
  }, [focusTreeId, focusCode]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchText.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  const effectiveFilters = useMemo<TreeFilters>(
    () => (debouncedSearch ? { ...filters, search: debouncedSearch } : filters),
    [filters, debouncedSearch],
  );

  const loadPage = useCallback(async (pageNum: number, mode: 'initial' | 'refresh' | 'more') => {
    const requestId = ++requestIdRef.current;
    const startedAt = Date.now();
    if (mode === 'initial') setLoading(true);
    if (mode === 'more') setLoadingMore(true);
    setError(null);
    try {
      const response = await fetchTreeData(pageNum, PAGE_SIZE, effectiveFilters, sort);
      if (mode === 'initial') {
        const remaining = MIN_LOADER_MS - (Date.now() - startedAt);
        if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
      }
      if (requestId !== requestIdRef.current) return;
      setTrees((previous) => (pageNum === 1 ? response.resultALL : [...previous, ...response.resultALL]));
      setCounts(response.counts);
      setPage(pageNum);
      setHasMore(pageNum * PAGE_SIZE < response.total);
    } catch (err: any) {
      if (requestId !== requestIdRef.current) return;
      setError(err?.message || 'Error al cargar los árboles');
      if (pageNum === 1) setTrees([]);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    }
  }, [effectiveFilters, sort]);

  // Cualquier cambio de búsqueda, filtros u orden vuelve a la primera página.
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    void loadPage(1, 'initial');
  }, [loadPage]);

  // Al entrar: sincroniza el inventario con el servidor (omite si nada cambió o sin red) y, si bajó
  // datos, vuelve a cargar la lista y avisa al panel de filtros para que recalcule.
  const loadPageRef = useRef(loadPage);
  loadPageRef.current = loadPage;
  useEffect(() => {
    let active = true;
    setInventoryRefreshing(true);
    ensureTreeMirrorUpToDate()
      .then((repaired) => {
        if (!active || !repaired) return;
        setInventoryRevision((revision) => revision + 1);
        void loadPageRef.current(1, 'refresh');
      })
      .finally(() => { if (active) setInventoryRefreshing(false); });
    return () => { active = false; };
  }, []);

  // Al volver de editar (param refreshAt) o cuando termina una preparación del tenant.
  // El primer render ya lo cubre la carga inicial.
  const preparationStatus = useTenantPreparationStore((s) => s.status);
  const skipFirstRefreshRef = useRef(true);
  useEffect(() => {
    if (skipFirstRefreshRef.current) {
      skipFirstRefreshRef.current = false;
      return;
    }
    if (refreshAt || preparationStatus === 'done') void loadPage(1, 'refresh');
  }, [refreshAt, preparationStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    (async () => {
      if (!(await StorageService.getPublicMode())) return;
      const [token, startIso, endIso] = await Promise.all([
        StorageService.getToken(),
        StorageService.getTestModeStartDate(),
        StorageService.getTestModeEndDate(),
      ]);
      setTestSession({
        userId: token ? decodeJWT(token)?.user?.id ?? null : null,
        start: parseDate(startIso),
        end: parseDate(endIso),
      });
    })();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadPage(1, 'refresh');
  }, [loadPage]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || refreshing || !hasMore) return;
    void loadPage(page + 1, 'more');
  }, [loading, loadingMore, refreshing, hasMore, page, loadPage]);

  const handleToggleQuickFilter = useCallback((patch: Partial<TreeFilters>) => {
    setFilters((current) => {
      const keys = Object.keys(patch) as (keyof TreeFilters)[];
      const active = keys.every((key) => current[key] === patch[key]);
      const next = { ...current };
      if (active) keys.forEach((key) => delete next[key]);
      else Object.assign(next, patch);
      return next;
    });
  }, []);

  const handleRemoveFilter = useCallback((key: keyof TreeFilters) => {
    setFilters((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }, []);

  const handleClearAll = useCallback(() => {
    setFilters({});
    setSearchText('');
    setDebouncedSearch('');
  }, []);

  const handleApplyFilters = useCallback((applied: TreeFilters) => {
    const { search: _ignored, ...rest } = applied;
    setFilters(rest);
  }, []);

  const handleEditTree = useCallback(async (item: TreeDataItem) => {
    if (item.isLocal) {
      if (item.localId == null) {
        Alert.alert('Error', 'El registro local no tiene un identificador válido.');
        return;
      }
      navigation.navigate('RegisterTree', { localTreeId: item.localId });
      return;
    }

    const treeId = item.id;
    setIsPreparingEdit(true);
    try {
      let cache = await getTreeDetailCache(treeId);
      if (!cache || !cache.detailComplete) {
        const result = await prepareTreeDetail(treeId);
        if (!result.success) {
          Alert.alert(
            'Sin conexión',
            result.message ||
              'Conéctate a internet para editar este árbol por primera vez. Una vez descargado, podrás reabrirlo sin conexión.',
          );
          return;
        }
        cache = await getTreeDetailCache(treeId);
        if (!cache || !cache.detailComplete) {
          Alert.alert('No disponible', 'No se pudo obtener el detalle del árbol. Intenta nuevamente.');
          return;
        }
      }

      // Estado de revisión autoritativo desde el espejo tb_arbol (3 estados + observaciones de la
      // web): ni /feature ni transformServerToForm lo garantizan. Sin esto, al editar un árbol
      // 'En revisión' desde "Árboles" el investigador no vería el estado read-only ni el checklist de
      // aceptación. Mismo patrón que Por Corregir.
      const registration = await getServerTreeRegistrationById(treeId);
      const initialData = {
        ...cache.detalleForm,
        codigoTemporal: item.code,
        codigoFinal: item.code,
        ...(registration
          ? { estadoRegistro: registration.estadoRegistro, observacionesRevision: registration.observacionesRevision }
          : {}),
      };
      const codePayload = {
        codigoTemporal: item.code,
        codigoFinal: item.code,
        codigo: item.code,
        googleCode: cache.detalleForm.googleCode,
        googleCodeSuffix: cache.detalleForm.googleCodeSuffix,
        codeMode: cache.detalleForm.codeMode,
      };
      const localTreeId = await adoptRemoteTreeForEdit(
        treeId,
        // @ts-ignore — initialData no calza exacto con RegisterTreeForm (pre-existente del base)
        initialData,
        codePayload,
        // Edición normal desde "Árboles": no es una corrección.
        { mode: 'edit' },
      );
      navigation.navigate('RegisterTree', {
        localTreeId,
        initialData,
        preserveCode: true,
        editSyncStatus: 'synced',
      });
    } catch (err) {
      console.error('[TreeList] Error preparando edición:', err);
      Alert.alert('Error', 'Ocurrió un error inesperado al preparar la edición.');
    } finally {
      setIsPreparingEdit(false);
    }
  }, [navigation]);

  const canEdit = useCallback((item: TreeDataItem): boolean => {
    // Sin `canUpdate` en el tenant activo la API rechaza la edición (403 updateNotAllowed): se oculta
    // Editar para los árboles del servidor. Los borradores locales siguen editándose en el teléfono.
    if (!item.isLocal && !canUpdate) return false;
    // Árbol de otro tenant del cantón: solo lectura (la API exige permiso en el tenant del árbol).
    if (!item.isLocal && activeTenantId != null && item.tenantId != null && item.tenantId !== activeTenantId) return false;
    if (!testSession) return true;
    if (!testSession.userId || item.registeredByUserId !== testSession.userId) return false;
    const treeDate = item.dateLog ? new Date(item.dateLog) : null;
    if (!treeDate || isNaN(treeDate.getTime())) return true;
    if (testSession.start && treeDate < testSession.start) return false;
    if (testSession.end && treeDate > testSession.end) return false;
    return true;
  }, [testSession, canUpdate, activeTenantId]);

  const renderItem = useCallback(
    ({ item }: { item: TreeDataItem }) => (
      <TreeCard item={item} onEdit={canEdit(item) ? handleEditTree : undefined} autoExpand={item.id === focusTreeId} />
    ),
    [canEdit, handleEditTree, focusTreeId],
  );

  const keyExtractor = useCallback((item: TreeDataItem) => `${item.source}:${item.id}`, []);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const shouldShow = event.nativeEvent.contentOffset.y > SCROLL_TOP_THRESHOLD;
    setShowScrollTop((current) => (current === shouldShow ? current : shouldShow));
  }, []);

  const hasActiveFilters = Object.keys(effectiveFilters).length > 0;

  const renderEmpty = () => {
    if (loading || error) return null;
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIcon}>
          <MaterialIcons name={hasActiveFilters ? 'search-off' : 'park'} size={40} color={LIST_COLORS.accent} />
        </View>
        <Text style={styles.emptyTitle}>
          {hasActiveFilters ? 'Ningún árbol coincide' : 'Aún no hay árboles en este tenant'}
        </Text>
        <Text style={styles.emptySubtitle}>
          {hasActiveFilters
            ? 'Prueba con otra búsqueda o quita algunos filtros.'
            : 'Prepara el tenant para campo en Configuración o registra el primer árbol.'}
        </Text>
        {hasActiveFilters ? (
          <TouchableOpacity style={styles.emptyButton} onPress={handleClearAll}>
            <Text style={styles.emptyButtonText}>Limpiar búsqueda y filtros</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  const renderFooter = () => {
    if (loadingMore) {
      return (
        <View style={styles.footer}>
          <ActivityIndicator size="small" color={LIST_COLORS.accent} />
          <Text style={styles.footerText}>Cargando más árboles…</Text>
        </View>
      );
    }
    if (!hasMore && trees.length > PAGE_SIZE) {
      return <Text style={[styles.footerText, styles.footerEnd]}>Has llegado al final del inventario</Text>;
    }
    return null;
  };

  return (
    <ImageBackground
      source={require('@assets/backgrounds/screen_list.webp')}
      style={styles.backgroundImage}
      resizeMode="cover"
    >
      <View style={[globalComponentStyles.container, styles.transparent]}>
        {/* Título, búsqueda y filtros forman una sola tarjeta del color del encabezado. */}
        <View style={styles.headerCard}>
          <ScreenHeader title="Inventario de Árboles" onToggleDrawer={onToggleDrawer} icon="park" />

          <TreeListToolbar
            searchText={searchText}
            onSearchChange={setSearchText}
            filters={filters}
            sort={sort}
            counts={counts}
            loading={loading}
            onToggleQuickFilter={handleToggleQuickFilter}
            onRemoveFilter={handleRemoveFilter}
            onClearAll={handleClearAll}
            onOpenFilters={() => setFilterModalVisible(true)}
            onOpenSort={() => setSortModalVisible(true)}
          />
        </View>

        {inventoryRefreshing ? (
          <View style={styles.inventoryBanner}>
            <ActivityIndicator size="small" color={LIST_COLORS.accent} />
            <Text style={styles.inventoryBannerText}>Actualizando inventario del cantón…</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorContainer}>
            <MaterialIcons name="error-outline" size={28} color={colors.status.error} />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={() => loadPage(1, 'initial')}>
              <Text style={styles.retryButtonText}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.listArea}>
        <FlatList
          ref={listRef}
          data={loading && page === 1 ? [] : trees}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContent}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.6}
          ListFooterComponent={renderFooter}
          ListEmptyComponent={renderEmpty}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={100}
          initialNumToRender={6}
          maxToRenderPerBatch={8}
          updateCellsBatchingPeriod={40}
          windowSize={9}
          removeClippedSubviews={Platform.OS === 'android'}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary.dark]}
              tintColor={LIST_COLORS.accent}
            />
          }
        />
        {/* Mismo loader global que Registrar árbol; cubre solo la lista para que la búsqueda siga disponible. */}
        <LoadingOverlay visible={loading} veil="none" />
        </View>

        {showScrollTop ? (
          <TouchableOpacity
            style={styles.scrollTopButton}
            onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
            accessibilityRole="button"
            accessibilityLabel="Volver al inicio de la lista"
          >
            <MaterialIcons name="keyboard-arrow-up" size={26} color="#0F2A1C" />
          </TouchableOpacity>
        ) : null}

        <FilterModal
          visible={filterModalVisible}
          onClose={() => setFilterModalVisible(false)}
          onApply={handleApplyFilters}
          initialFilters={effectiveFilters}
          inventoryRefreshing={inventoryRefreshing}
          inventoryRevision={inventoryRevision}
        />
        <SortModal
          visible={sortModalVisible}
          value={sort}
          onSelect={setSort}
          onClose={() => setSortModalVisible(false)}
        />

        <Modal visible={isPreparingEdit} transparent animationType="fade" statusBarTranslucent>
          <View style={styles.busyOverlay}>
            <View style={styles.busyCard}>
              <ActivityIndicator color={LIST_COLORS.accent} />
              <Text style={styles.busyText}>Preparando edición…</Text>
            </View>
          </View>
        </Modal>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  backgroundImage: {
    flex: 1,
  },
  transparent: {
    backgroundColor: 'transparent',
  },
  // Sin overflow: 'hidden' (en iOS recortaría la sombra); los hijos son transparentes o del mismo
  // color, así que no se salen de las esquinas.
  headerCard: {
    backgroundColor: colors.primary.dark,
    borderBottomLeftRadius: borderRadius['2xl'],
    borderBottomRightRadius: borderRadius['2xl'],
    zIndex: 2,
    ...shadows.lg,
  },
  listContent: {
    paddingTop: spacing.lg,
    paddingBottom: spacing['5xl'],
    flexGrow: 1,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  footerText: {
    color: LIST_COLORS.textMuted,
    fontSize: 12,
  },
  footerEnd: {
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  inventoryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.base,
    borderRadius: borderRadius.lg,
    backgroundColor: 'rgba(160, 230, 126, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(160, 230, 126, 0.3)',
  },
  inventoryBannerText: {
    flex: 1,
    color: LIST_COLORS.textStrong,
    fontSize: 12,
    fontWeight: '600',
  },
  errorContainer: {
    margin: spacing.md,
    padding: spacing.lg,
    backgroundColor: 'rgba(244, 67, 54, 0.12)',
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(244, 67, 54, 0.3)',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorText: {
    fontSize: 14,
    color: colors.status.errorLight,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    backgroundColor: colors.status.error,
    borderRadius: borderRadius.base,
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing['5xl'],
    gap: spacing.sm,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(160, 230, 126, 0.1)',
    marginBottom: spacing.sm,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: LIST_COLORS.textStrong,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: LIST_COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 320,
  },
  emptyButton: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: LIST_COLORS.accent,
    borderRadius: borderRadius.lg,
  },
  emptyButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F2A1C',
  },
  scrollTopButton: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.xl,
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: LIST_COLORS.accent,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  busyOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  busyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.lg,
    backgroundColor: '#13283A',
  },
  busyText: {
    color: LIST_COLORS.textStrong,
    fontSize: 14,
    fontWeight: '600',
  },
  listArea: {
    flex: 1,
  },
});
