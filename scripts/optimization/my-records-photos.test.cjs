const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

function hooks() {
  const slots = []; let cursor = 0;
  return {
    reset() { cursor = 0; }, get count() { return cursor; },
    react: {
      memo: fn => fn, Fragment: 'Fragment',
      createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
      useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
      useRef(value) { const i = cursor++; if (!(i in slots)) slots[i] = { current: value }; return slots[i]; },
      useCallback(fn) { cursor++; return fn; }, useMemo(fn) { cursor++; return fn(); }, useEffect() { cursor++; },
    },
  };
}
function find(node, type) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(item => find(item, type));
  return [...(node.type === type ? [node] : []), ...find(node.props?.children, type)];
}
function carouselFixture() {
  const h = hooks();
  const names = ['View', 'Image', 'Text', 'TouchableOpacity', 'Modal', 'FlatList', 'ScrollView'];
  const Component = loadTypescript('src/components/PhotoCarousel/PhotoCarousel.tsx', {
    react: h.react,
    'react-native': { ...Object.fromEntries(names.map(name => [name, name])), Dimensions: { get: () => ({ width: 360, height: 800 }) }, StyleSheet: { create: styles => styles } },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, bottom: 16 }) },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    '@styles/theme': { colors: { background: { input: '#fff' } }, spacing: {}, borderRadius: {} },
  }).default;
  return { h, render: uris => { h.reset(); return Component({ uris, previewHeight: 170 }); } };
}

test('el carrusel reserva una altura visible y recalcula el ancho dentro de la tarjeta', () => {
  const s = carouselFixture();
  let tree = s.render(['file:///tree/a.jpg']);
  const container = find(tree, 'View').find(node => node.props.onLayout);
  assert.equal(Object.assign({}, ...container.props.style).height, 170);
  container.props.onLayout({ nativeEvent: { layout: { width: 286 } } });
  tree = s.render(['file:///tree/a.jpg']);
  const list = find(tree, 'FlatList')[0];
  const photo = list.props.renderItem({ item: 'file:///tree/a.jpg', index: 0 });
  assert.equal(photo.props.style.width, 286);
  assert.equal(list.props.extraData, 286);
});
test('tocar una foto abre la imagen correspondiente, y reducir el álbum no produce URI indefinida', () => {
  const s = carouselFixture();
  const uris = ['file:///tree/a.jpg', 'file:///tree/b.jpg'];
  const list = find(s.render(uris), 'FlatList')[0];
  const photo = list.props.renderItem({ item: uris[1], index: 1 });
  find(photo, 'TouchableOpacity')[0].props.onPress();
  assert.equal(find(s.render(uris), 'Image')[0].props.source.uri, uris[1]);
  assert.equal(find(s.render(['file:///tree/new.jpg']), 'Image')[0].props.source.uri, 'file:///tree/new.jpg');
});
test('un álbum vacío y uno con fotos conservan el orden de los hooks', () => {
  const s = carouselFixture();
  assert.equal(s.render([]), null);
  const emptyCount = s.h.count;
  s.render(['file:///tree/a.jpg']);
  assert.equal(s.h.count, emptyCount);
});

test('el espejo del servidor acepta URI directa, JSON y objetos sin pasar texto como lista', () => {
  const { safeParsePhotoUris: parse } = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/serverTreeService.ts', {
    'drizzle-orm': {}, '../../../../../database/config': {},
    '../../../../../../db/schema/arbol': {}, '../../../../../../db/schema/especie': {},
    '../../../../../../db/schema/familia': {}, '../../../../../../db/schema/sitio': {},
    '@utils/storage': {}, '../../../../../auth/data/authService': {}, '../utils/registrationStatus': {},
  }, ['safeParsePhotoUris']).__test;
  assert.deepEqual(parse('https://example.test/tree.jpg'), ['https://example.test/tree.jpg']);
  assert.deepEqual(parse('"file:///tree/a.jpg"'), ['file:///tree/a.jpg']);
  assert.deepEqual(parse('["file:///tree/a.jpg","file:///tree/b.jpg"]'), ['file:///tree/a.jpg', 'file:///tree/b.jpg']);
  assert.deepEqual(parse('[{"url":"https://example.test/tree.jpg"},null,42,{"uri":"file:///tree/a.jpg"}]'), ['https://example.test/tree.jpg', 'file:///tree/a.jpg']);
  for (const value of [null, '', 'null', '{}', '42']) assert.deepEqual(parse(value), []);
});

for (const mirroredPhotos of [[], ['https://example.test/app2/tree-photos/proxy/trees/new.webp']]) {
test(`Mis Registros muestra fotos ${mirroredPhotos.length ? 'del espejo actualizado sobre la cache antigua' : 'guardadas aunque el detalle no esté listo'}`, async () => {
  const h = hooks();
  const downloads = [];
  const { useMyRecords } = loadTypescript('src/modules/drawer/presentation/hooks/useMyRecords.ts', {
    react: h.react, '@react-navigation/native': { useFocusEffect() {} },
    '../screens/RegisterTree/data/localTreeService': { getLocalTrees: async () => [] },
    '../screens/RegisterTree/data/serverTreeService': { getCurrentUserId: async () => 'staff', getMyServerTrees: async () => [{ id_a: 'tree-1', photoUris: mirroredPhotos }], getTenantTreeCount: async () => 1 },
    '../screens/RegisterTree/data/treeDetailService': {
      getDetailReadinessMap: async () => new Map(), getMirrorUpdatedAtMap: async () => new Map(),
      getDetailPhotosMap: async () => new Map([['tree-1', { photoUris: ['file:///tree/captured.jpg'], principalPhotoIndex: 0 }]]),
      isDetailReady: () => false, resolveServerTreeId: item => item.remoteTreeId || item.id_a, resolveDetailCacheId: item => item.id_a,
      prepareTreeDetail: async (...args) => { downloads.push(args); return { success: true }; },
    },
    '../screens/RegisterTree/data/treeStatusService': { getQueuedTreeStatusChanges: async () => [] },
    '@utils/storage': { StorageService: { getSelectedTenant: async () => ({ tenantId: 7 }) } },
    '../../../../services/SyncProvider': { useSyncContext: () => ({ isSyncing: false }) },
    '../../../../services/SyncManager': {}, '../../../../services/treeExportService': {}, '../../../../sync/SyncEventBus': {},
    '../utils/dateFilterUtils': { isDateFilterInvalid: () => false, compareRecordDatesDesc: () => 0 },
    '../utils/treeCodeSearch': {}, '../utils/myRecordsCount': { getMyRecordsCounts: () => ({}), PENDING_STATUSES: [] },
  });
  let result = useMyRecords();
  await result.loadRecords();
  h.reset(); result = useMyRecords();
  assert.deepEqual(result.syncedRecords[0].photoUris, mirroredPhotos.length ? mirroredPhotos : ['file:///tree/captured.jpg']);
  assert.equal(result.isTreeReady(result.syncedRecords[0]), false);
  assert.equal(await result.handlePrepareTreeDetail({ id_a: 'local-uuid', remoteTreeId: 'tree-1' }), true);
  assert.deepEqual(downloads, [['tree-1', 'local-uuid']]);
});
}
