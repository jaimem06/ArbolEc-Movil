'use strict';
const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const flush = () => new Promise(resolve => setImmediate(resolve));
const tenant = { tenantId: 7, tenantSlug: 'loja', tenantName: 'Loja', cantonName: null, isPrimary: false };

// Adaptador mínimo de ciclo de hooks: conserva slots y referencias entre renders y permite
// controlar foco/blur. Las decisiones y acciones son las del hook TypeScript real.
function hookRuntime() {
  const slots = [];
  let cursor = 0, focusCallback, cleanup = null;
  const slot = (kind, create) => {
    const index = cursor++;
    if (!slots[index]) slots[index] = { kind, ...create() };
    assert.equal(slots[index].kind, kind, 'El orden de hooks debe permanecer estable');
    return slots[index];
  };
  const react = {
    useState(initial) {
      const entry = slot('state', () => ({ value: typeof initial === 'function' ? initial() : initial }));
      if (!entry.set) entry.set = update => { entry.value = typeof update === 'function' ? update(entry.value) : update; };
      return [entry.value, entry.set];
    },
    useRef(initial) { return slot('ref', () => ({ ref: { current: initial } })).ref; },
    useCallback(fn, dependencies) {
      const entry = slot('callback', () => ({ fn, dependencies }));
      if (entry.dependencies.length !== dependencies.length || dependencies.some((value, i) => !Object.is(value, entry.dependencies[i]))) {
        entry.fn = fn;
        entry.dependencies = dependencies;
      }
      return entry.fn;
    },
  };
  return {
    react,
    useFocusEffect: callback => { focusCallback = callback; },
    render: hook => { cursor = 0; return hook(); },
    focus: () => { assert.equal(cleanup, null); cleanup = focusCallback(); },
    blur: () => { cleanup?.(); cleanup = null; },
  };
}

function setup(overrides = {}) {
  const runtime = hookRuntime();
  const task = deferred();
  const calls = { remote: [], local: 0, saved: [], prepares: [], alerts: [], overview: [], subscriptions: 0, leases: 0, releases: 0 };
  const state = { online: true, remote: [tenant], local: [tenant], ...overrides };
  const prepListeners = new Set();
  const prep = { status: 'idle', tenantId: null, progress: null, dismissResult() {} };
  function updatePrep(values) {
    const previous = { ...prep };
    Object.assign(prep, values);
    prepListeners.forEach(listener => listener(prep, previous));
  }
  prep.startPreparation = target => {
    calls.prepares.push(target.tenantId);
    updatePrep({ status: 'running', tenantId: target.tenantId, progress: { stage: 'sync', percentage: 50 } });
    return task.promise.then(result => { updatePrep({ status: 'done', progress: null }); return result; }, error => {
      updatePrep({ status: 'error', progress: null }); throw error;
    });
  };
  const preparationStore = selector => selector(prep);
  preparationStore.getState = () => prep;
  preparationStore.subscribe = callback => { prepListeners.add(callback); return () => prepListeners.delete(callback); };
  const collab = { sessionActive: false, networkRole: 'none', treeQueue: [] };
  const collabStore = selector => selector(collab);
  collabStore.getState = () => collab;
  const nativeSubscription = () => { calls.subscriptions++; return { remove() { calls.remove(); } }; };
  calls.remove = () => { calls.subscriptions--; };
  // Bus de eventos del pull (servidor → teléfono): el controlador debe suscribirse y desuscribirse.
  const pullListeners = new Map();
  const syncEventBus = {
    emit(event, payload) { pullListeners.get(event)?.forEach(fn => fn(payload)); },
    subscribe(event, fn) {
      if (!pullListeners.has(event)) pullListeners.set(event, new Set());
      pullListeners.get(event).add(fn);
      calls.subscriptions++;
      return () => { pullListeners.get(event).delete(fn); calls.subscriptions--; };
    },
  };
  const policy = loadTypescript('src/modules/drawer/presentation/screens/SettingsScreen/settingsPolicy.ts', {});
  const { useSettingsController, LIVE_OVERVIEW_INTERVAL_MS } = loadTypescript('src/modules/drawer/presentation/screens/SettingsScreen/useSettingsController.ts', {
    react: runtime.react,
    'react-native': { AppState: { addEventListener: nativeSubscription }, Linking: { openSettings: async () => {} } },
    '@react-navigation/native': { useFocusEffect: runtime.useFocusEffect },
    '@react-native-community/netinfo': { addEventListener: () => { calls.subscriptions++; return () => { calls.subscriptions--; }; } },
    'expo-location': { getForegroundPermissionsAsync: async () => ({ granted: true, canAskAgain: true }) },
    'expo-image-picker': { getCameraPermissionsAsync: async () => ({ granted: true, canAskAgain: true }) },
    'expo-file-system': { Paths: { availableDiskSpace: 32 * 1024 * 1024 } },
    '@components/Alerts': { showAlert: options => { calls.alerts.push(options); }, showConfirm: async () => true },
    '@utils/storage': { StorageService: {
      getSelectedTenantContext: async () => ({ tenantId: 7, mismatch: false }),
      getSelectedTenant: async () => tenant,
      getPublicMode: async () => false,
      clearMapDataCaches: async () => {},
    } },
    '@utils/networkService': { hasInternetConnection: async () => state.online },
    '@utils/tenantMapConfig': { ensureTenantBoundaryCached: async () => {} },
    '@modules/auth/data/authService': {
      fetchMyTenants: async options => { calls.remote.push(options); if (state.remoteError) throw state.remoteError; return state.remote; },
      activateTenant: async () => ({ token: 'test-only' }), setPrimaryTenant: async () => true,
    },
    '@modules/auth/data/tenantLocalRepository': {
      TenantLocalRepository: {
        listSelectorTenants: async () => { calls.local++; return state.local; },
        saveCurrentUserAssignments: async tenants => { calls.saved.push(tenants); },
      },
      mapLocalSelectorOptionToTenant: value => ({ ...value }),
    },
    '@modules/auth/data/tenantPreparationService': { TenantPreparationService: { saveActiveTenant: async () => {} } },
    '@store/index': {
      useTenantPreparationStore: preparationStore,
      useTenantPermissionsStore: { getState: () => ({ refresh: async () => {} }) },
      TenantPreparationBusyError: class TenantPreparationBusyError extends Error {},
    },
    '@store/slices/collabSlice': { useCollabStore: collabStore },
    '@services/SyncManager': { SyncManager: { get isBusy() { return state.syncing === true; }, subscribe: () => () => {} } },
    '@services/SyncProvider': { useSyncContext: () => ({ autoSync: false, isSyncing: false, toggleAutoSync: async () => {} }) },
    '@services/tenantContextLock': { tryAcquireTenantChange: () => {
      if (state.leaseBusy) return null;
      calls.leases++;
      return () => { calls.releases++; };
    } },
    '@sync/SyncCoordinator': { SyncCoordinator: { get isRunning() { return state.pullRunning === true; } } },
    '@sync/SyncEventBus': { SyncEventBus: syncEventBus },
    '../../../data/settingsOverviewService': { getSettingsOfflineOverview: async id => {
      calls.overview.push(id);
      // Simula el inventario creciendo por lotes: cada lectura devuelve más árboles.
      return { tenantId: id, localReady: true, counts: { inventoryTrees: 1000 * calls.overview.length } };
    } },
    './settingsPolicy': policy,
  });
  let current;
  const render = () => { current = runtime.render(useSettingsController); return current; };
  render();
  return {
    state, task, calls, prep, collab, syncEventBus, LIVE_OVERVIEW_INTERVAL_MS,
    render,
    async focus() { runtime.focus(); await current.refresh(); await flush(); return render(); },
    blur: runtime.blur,
    close: runtime.blur,
    async settle() { await current.refresh(); await flush(); return render(); },
  };
}

for (const outcome of ['success', 'error']) {
  test(`la preparación termina con ${outcome} en otra pantalla y no deja operation bloqueada al volver`, async () => {
    const s = setup();
    try {
      let controller = await s.focus();
      assert.equal(controller.verifiedAssignments, true);
      const running = controller.prepare(tenant);
      await flush();
      controller = s.render();
      assert.deepEqual(controller.operation, { type: 'prepare', tenantId: 7 });
      assert.deepEqual(s.calls.prepares, [7]);
      s.blur();
      if (outcome === 'success') s.task.resolve({ tenantId: 7 });
      else s.task.reject(new Error('simulated preparation failure'));
      await running;
      controller = await s.focus();
      assert.equal(controller.operation, null);
      assert.equal(controller.preparing, false);
      assert.equal(controller.loading, false);
    } finally { s.close(); }
    assert.equal(s.calls.subscriptions, 0);
  });
}

test('dos toques en preparar antes del primer await solo delegan una preparación al store', async () => {
  const s = setup();
  try {
    const controller = await s.focus();
    const a = controller.prepare(tenant);
    const b = controller.prepare(tenant);
    await flush();
    assert.deepEqual(s.calls.prepares, [7]);
    s.task.resolve({ tenantId: 7 });
    await Promise.all([a, b]);
    await s.settle();
    assert.equal(s.render().operation, null);
  } finally { s.close(); }
});

test('si la red cae después de verificar asignaciones, el preflight avisa antes de llamar al store', async () => {
  const s = setup();
  try {
    const controller = await s.focus();
    assert.equal(controller.offline, false);
    s.state.online = false; // Aún no llegó un evento de NetInfo: evita depender de ese refresco.
    await controller.prepare(tenant);
    assert.deepEqual(s.calls.prepares, []);
    assert.equal(s.calls.alerts.length, 1);
    assert.match(s.calls.alerts[0].message, /no hay conexión a Internet/i);
    await s.settle();
    assert.equal(s.render().operation, null);
  } finally { s.close(); }
});

test('offline muestra asignaciones locales y el resumen sin pedir fetchMyTenants', async () => {
  const s = setup({ online: false });
  try {
    const controller = await s.focus();
    assert.deepEqual(controller.tenants, [tenant]);
    assert.equal(controller.activeTenantId, 7);
    assert.equal(controller.offline, true);
    assert.equal(controller.verifiedAssignments, false);
    assert.equal(controller.overview.tenantId, 7);
    assert.ok(s.calls.local > 0);
    assert.deepEqual(s.calls.remote, []);
    assert.deepEqual(s.calls.saved, []);
  } finally { s.close(); }
});

test('un fallo del servidor conserva la lista local sin darla por autorización remota verificada', async () => {
  const s = setup({ remoteError: new Error('simulated server failure') });
  try {
    const controller = await s.focus();
    assert.deepEqual(controller.tenants, [tenant]);
    assert.equal(controller.activeTenant.tenantId, 7);
    assert.equal(controller.verifiedAssignments, false);
    assert.match(controller.message, /no se pudo actualizar la lista con el servidor/i);
    assert.equal(s.calls.remote.length, 1);
    assert.equal(s.calls.remote[0].throwOnError, true);
    assert.ok(s.calls.remote[0].signal instanceof AbortSignal);
    assert.deepEqual(s.calls.saved, []);
  } finally { s.close(); }
});

test('con una descarga en curso al entrar, los conteos se releen solos sin recargar la pantalla', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  const s = setup({ pullRunning: true });
  try {
    let controller = await s.focus();
    const readsAtFocus = s.calls.overview.length;
    assert.equal(controller.overview.counts.inventoryTrees, 1000 * readsAtFocus);
    // Pasan tres intervalos: tres relecturas silenciosas (sin spinner) con el conteo actualizado.
    for (let tick = 1; tick <= 3; tick++) {
      mock.timers.tick(s.LIVE_OVERVIEW_INTERVAL_MS);
      await flush();
      controller = s.render();
      assert.equal(s.calls.overview.length, readsAtFocus + tick);
      assert.equal(controller.overviewLoading, false);
      assert.equal(controller.overview.counts.inventoryTrees, 1000 * (readsAtFocus + tick));
    }
    // Termina la descarga: una relectura final y el temporizador se detiene.
    s.state.pullRunning = false;
    s.syncEventBus.emit('sync:complete', { synced: ['trees'] });
    await flush();
    const readsAtComplete = s.calls.overview.length;
    assert.equal(readsAtComplete, readsAtFocus + 4);
    mock.timers.tick(s.LIVE_OVERVIEW_INTERVAL_MS * 3);
    await flush();
    assert.equal(s.calls.overview.length, readsAtComplete);
  } finally { s.close(); mock.timers.reset(); }
  assert.equal(s.calls.subscriptions, 0);
});

test('sync:start durante la pantalla enciende la relectura en vivo y salir de la pantalla la apaga', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  const s = setup();
  try {
    await s.focus();
    const readsAtFocus = s.calls.overview.length;
    mock.timers.tick(s.LIVE_OVERVIEW_INTERVAL_MS * 2);
    await flush();
    assert.equal(s.calls.overview.length, readsAtFocus, 'sin descarga no se relee periódicamente');
    s.syncEventBus.emit('sync:start', { total: 3 });
    mock.timers.tick(s.LIVE_OVERVIEW_INTERVAL_MS);
    await flush();
    assert.equal(s.calls.overview.length, readsAtFocus + 1);
    s.syncEventBus.emit('sync:item-done', { resource: 'trees', count: 4081 });
    await flush();
    assert.equal(s.calls.overview.length, readsAtFocus + 2);
    s.blur();
    mock.timers.tick(s.LIVE_OVERVIEW_INTERVAL_MS * 3);
    await flush();
    assert.equal(s.calls.overview.length, readsAtFocus + 2, 'fuera de la pantalla no se relee');
  } finally { s.close(); mock.timers.reset(); }
  assert.equal(s.calls.subscriptions, 0);
});

test('la preparación del tenant en curso también mantiene los conteos en vivo', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  const s = setup();
  try {
    const controller = await s.focus();
    const readsAtFocus = s.calls.overview.length;
    const running = controller.prepare(tenant);
    await flush();
    mock.timers.tick(s.LIVE_OVERVIEW_INTERVAL_MS * 2);
    await flush();
    assert.equal(s.calls.overview.length, readsAtFocus + 2);
    s.task.resolve({ tenantId: 7 });
    await running;
    await s.settle();
    const readsAtDone = s.calls.overview.length;
    mock.timers.tick(s.LIVE_OVERVIEW_INTERVAL_MS * 2);
    await flush();
    assert.equal(s.calls.overview.length, readsAtDone);
  } finally { s.close(); mock.timers.reset(); }
  assert.equal(s.calls.subscriptions, 0);
});
