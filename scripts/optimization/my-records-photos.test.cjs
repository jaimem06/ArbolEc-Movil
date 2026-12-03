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
  const names = ['View', 'Text', 'TouchableOpacity', 'Modal', 'FlatList', 'ScrollView'];
  const Component = loadTypescript('src/components/PhotoCarousel/PhotoCarousel.tsx', {
    react: h.react,
    '@components/RemotePhoto/RemotePhoto': 'RemotePhoto',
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
  // El visor pide la variante `_md`; RemotePhoto resuelve la URL (una ruta local queda igual).
  const viewer = find(s.render(uris), 'RemotePhoto')[0];
  assert.equal(viewer.props.uri, uris[1]);
  assert.equal(viewer.props.variant, 'md');
  assert.equal(find(s.render(['file:///tree/new.jpg']), 'RemotePhoto')[0].props.uri, 'file:///tree/new.jpg');
  // Las vistas previas también usan la variante reducida, nunca la foto completa.
  const slide = find(s.render(uris), 'FlatList')[0].props.renderItem({ item: uris[0], index: 0 });
  assert.equal(find(slide, 'RemotePhoto')[0].props.variant, 'md');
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
    '../../../../../../db/schema/caracteristica': {}, '../../../../../../db/schema/categorias': {},
    '../../../../../../db/schema/extras': {}, '../utils/mirrorRecordFields': {},
    '@utils/storage': {}, '../../../../../auth/data/authService': {}, '../utils/registrationStatus': {},
  }, ['safeParsePhotoUris']).__test;
  assert.deepEqual(parse('https://example.test/tree.jpg'), ['https://example.test/tree.jpg']);
  assert.deepEqual(parse('"file:///tree/a.jpg"'), ['file:///tree/a.jpg']);
  assert.deepEqual(parse('["file:///tree/a.jpg","file:///tree/b.jpg"]'), ['file:///tree/a.jpg', 'file:///tree/b.jpg']);
  assert.deepEqual(parse('[{"url":"https://example.test/tree.jpg"},null,42,{"uri":"file:///tree/a.jpg"}]'), ['https://example.test/tree.jpg', 'file:///tree/a.jpg']);
  for (const value of [null, '', 'null', '{}', '42']) assert.deepEqual(parse(value), []);
});

const recordFields = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/utils/mapFormToRecordFields.ts', {});

function myRecordsFixture({ mirroredPhotos = [], serverTree = {}, detailFields = new Map(), prepare, disabledTrees = [] } = {}) {
  const h = hooks();
  const downloads = [];
  const serverCalls = [];
  const { useMyRecords } = loadTypescript('src/modules/drawer/presentation/hooks/useMyRecords.ts', {
    react: h.react, '@react-navigation/native': { useFocusEffect() {} },
    '../screens/RegisterTree/data/localTreeService': { getLocalTrees: async () => [] },
    '../screens/RegisterTree/data/serverTreeService': {
      getCurrentUserId: async () => 'staff',
      getMyServerTrees: async (userId, tenantId, options) => {
        serverCalls.push(options);
        return options?.enabled === false ? disabledTrees : [{ id_a: 'tree-1', photoUris: mirroredPhotos, ...serverTree }];
      },
      getTenantTreeCount: async () => 1,
    },
    '../screens/RegisterTree/data/treeDetailService': {
      getDetailReadinessMap: async () => new Map(), getMirrorUpdatedAtMap: async () => new Map(),
      getDetailPhotosMap: async () => new Map([['tree-1', { photoUris: ['file:///tree/captured.jpg'], principalPhotoIndex: 0 }]]),
      getDetailFieldsMap: async () => detailFields,
      isDetailReady: () => false, resolveServerTreeId: item => item.remoteTreeId || item.id_a, resolveDetailCacheId: item => item.id_a,
      prepareTreeDetail: async (...args) => { downloads.push(args); return prepare ? prepare() : { success: true }; },
    },
    '../screens/RegisterTree/utils/mapFormToRecordFields': recordFields,
    '../screens/RegisterTree/data/treeStatusService': { getQueuedTreeStatusChanges: async () => [] },
    '@utils/storage': { StorageService: { getSelectedTenant: async () => ({ tenantId: 7 }) } },
    '../../../../services/SyncProvider': { useSyncContext: () => ({ isSyncing: false }) },
    '../../../../services/SyncManager': {}, '../../../../services/treeExportService': {}, '../../../../sync/SyncEventBus': {},
    '../utils/dateFilterUtils': { isDateFilterInvalid: () => false, compareRecordDatesDesc: () => 0 },
    '../utils/treeCodeSearch': {}, '../utils/myRecordsCount': { getMyRecordsCounts: () => ({}), PENDING_STATUSES: [] },
  });
  return {
    h, downloads, serverCalls,
    async load() {
      let result = useMyRecords();
      await result.loadRecords();
      h.reset();
      return useMyRecords();
    },
    render() { h.reset(); return useMyRecords(); },
  };
}

for (const mirroredPhotos of [[], ['https://example.test/app2/tree-photos/proxy/trees/new.webp']]) {
test(`Mis Registros muestra fotos ${mirroredPhotos.length ? 'del espejo actualizado sobre la cache antigua' : 'guardadas aunque el detalle no esté listo'}`, async () => {
  const s = myRecordsFixture({ mirroredPhotos });
  const result = await s.load();
  assert.deepEqual(result.syncedRecords[0].photoUris, mirroredPhotos.length ? mirroredPhotos : ['file:///tree/captured.jpg']);
  assert.equal(result.isTreeReady(result.syncedRecords[0]), false);
  assert.equal(await result.handlePrepareTreeDetail({ id_a: 'local-uuid', remoteTreeId: 'tree-1' }), true);
  assert.deepEqual(s.downloads, [['tree-1', 'local-uuid']]);
});
}

test('la ficha descargada completa "Más info" sin pisar lo que el espejo ya trae', async () => {
  const s = myRecordsFixture({
    serverTree: { prioridadAtencion: 'Alta', nombreComun: null, lat: null },
    detailFields: new Map([['tree-1', { prioridadAtencion: 'Baja', nombreComun: 'Guaba', lat: '-3.99', fitoRaiz: 'Bueno', riesgoCaida: 'Alto' }]]),
  });
  const [card] = (await s.load()).syncedRecords;
  assert.equal(card.hasDetail, true);
  assert.equal(card.prioridadAtencion, 'Alta', 'el espejo sincronizado manda cuando tiene valor');
  assert.equal(card.nombreComun, 'Guaba');
  assert.equal(card.lat, '-3.99');
  assert.equal(card.fitoRaiz, 'Bueno');
  assert.equal(card.riesgoCaida, 'Alto');
  const [plain] = (await myRecordsFixture().load()).syncedRecords;
  assert.equal(plain.hasDetail, false, 'sin ficha: la tarjeta pide la descarga al expandirse');
});

test('la descarga silenciosa al expandir no alerta sin conexión, pero sí ante un error real', async () => {
  let error = 'NO_CONNECTION';
  const s = myRecordsFixture({ prepare: () => ({ success: false, error, message: 'falló' }) });
  let result = await s.load();
  assert.equal(await result.handlePrepareTreeDetail({ id_a: 'tree-1' }, { silent: true }), false);
  assert.equal(s.render().errorAlert, null, 'sin conexión: la tarjeta ya muestra el aviso de ficha parcial');
  error = 'DETAIL_UNAVAILABLE';
  result = s.render();
  assert.equal(await result.handlePrepareTreeDetail({ id_a: 'tree-1' }, { silent: true }), false);
  assert.match(s.render().errorAlert, /falló/);
  result = s.render();
  result.setErrorAlert(null);
  error = 'NO_CONNECTION';
  result = s.render();
  assert.equal(await result.handlePrepareTreeDetail({ id_a: 'tree-1' }), false);
  assert.match(s.render().errorAlert, /Conéctate a internet/, 'descarga manual: sí avisa');
});

test('la pestaña Deshabilitados lista los eliminados lógicos del espejo y los cuenta', async () => {
  const disabled = { id_a: 'tree-9', id: 9, photoUris: [], habilitado: false, reasonDeleted: 'Talado', syncStatus: 'synced', recordSource: 'server' };
  const s = myRecordsFixture({ disabledTrees: [disabled] });
  const result = await s.load();
  assert.deepEqual(s.serverCalls, [undefined, { enabled: false }], 'una consulta de activos y otra de deshabilitados');
  assert.deepEqual(result.activeRecords.map(r => r.id_a), ['tree-1'], 'la pestaña Sincronizados no los mezcla');
  assert.equal(result.counts.disabled, 1);
  result.setActiveTab('disabled');
  assert.deepEqual(s.render().activeRecords.map(r => r.id_a), ['tree-9']);
});
