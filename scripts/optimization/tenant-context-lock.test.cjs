'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const newLock = () => loadTypescript('src/services/tenantContextLock.ts', {});
const tick = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('el cambio de tenant excluye accesos nuevos y cambios reentrantes hasta liberar', () => {
  const lock = newLock();
  const release = lock.tryAcquireTenantChange();
  assert.equal(typeof release, 'function');
  assert.equal(lock.isTenantChangeActive(), true);
  assert.equal(lock.tryAcquireTenantChange(), null);
  assert.equal(lock.tryAcquireTenantDataAccess(), null);
  release();
  release();
  assert.equal(lock.isTenantChangeActive(), false);
  const dataRelease = lock.tryAcquireTenantDataAccess();
  assert.equal(typeof dataRelease, 'function');
  dataRelease();
});

test('push y pull pueden coexistir, y un release duplicado no libera el acceso de otro', () => {
  const lock = newLock();
  const push = lock.tryAcquireTenantDataAccess();
  const pull = lock.tryAcquireTenantDataAccess();
  assert.equal(lock.tryAcquireTenantChange(), null);
  push();
  push();
  assert.equal(lock.isTenantDataAccessActive(), true);
  assert.equal(lock.tryAcquireTenantChange(), null);
  pull();
  assert.equal(lock.isTenantDataAccessActive(), false);
  const change = lock.tryAcquireTenantChange();
  assert.equal(typeof change, 'function');
  change();
});

test('solo un cambio admitido incrementa la revisión del contexto', () => {
  const lock = newLock();
  assert.equal(lock.getTenantContextRevision(), 0);
  const data = lock.tryAcquireTenantDataAccess();
  assert.equal(lock.tryAcquireTenantChange(), null);
  assert.equal(lock.getTenantContextRevision(), 0);
  data();
  const change = lock.tryAcquireTenantChange();
  assert.equal(lock.getTenantContextRevision(), 1);
  assert.equal(lock.tryAcquireTenantChange(), null);
  change();
  assert.equal(lock.getTenantContextRevision(), 1);
});

function syncFixture(lock = newLock()) {
  const state = { calls: 0, sent: [], online: true, network: null, statusQueue: null };
  const { SyncManager: manager } = loadTypescript('src/services/SyncManager.ts', {
    './tenantContextLock': lock,
    '@react-native-async-storage/async-storage': { getItem: async () => 'false', setItem: async () => {} },
    '../modules/drawer/presentation/screens/RegisterTree/data/localTreeService': {
      syncLocalTree: async id => { state.sent.push(id); },
      getPendingLocalTreeIdsByTenant: async () => [1],
      getPendingOtherTenantCount: async () => 0,
    },
    '../modules/drawer/presentation/screens/RegisterTree/data/treeStatusService': {
      processTreeStatusChangeQueue: async () => { if (state.statusQueue) await state.statusQueue; },
    },
    './treeSyncRetryService': { recordSyncSuccess: async () => {}, recordSyncFailure: async () => {}, resetForManualRetry: async () => {} },
    '@utils/networkService': { hasInternetConnection: async () => { state.calls++; return state.network ? state.network() : state.online; } },
    '../modules/auth/data/authService': { getTenantIdFromToken: async () => 7 },
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => 7 } },
  });
  return { manager, state, lock };
}

test('la auto-sync y el reintento manual no comienzan mientras activateTenant espera la red', async () => {
  const s = syncFixture();
  const release = s.lock.tryAcquireTenantChange();
  const events = [];
  s.manager.subscribe(event => events.push(event));
  assert.equal(await s.manager.syncPendingTrees(), 0);
  assert.equal((await s.manager.retryTreeNow(1)).ok, false);
  assert.equal(await s.manager.runFullSyncCycle(), 0);
  assert.equal(s.state.calls, 0);
  assert.deepEqual(s.state.sent, []);
  assert.equal(events[0].info, 'tenantContextChanging');
  release();
  assert.equal(await s.manager.syncPendingTrees(), 1);
  assert.deepEqual(s.state.sent, [1]);
});

test('el cambio de tenant no puede comenzar mientras un envío comprueba la conexión', async () => {
  const s = syncFixture();
  const gate = deferred();
  s.state.network = () => gate.promise;
  const sending = s.manager.syncPendingTrees();
  assert.equal(s.manager.isBusy, true);
  assert.equal(s.manager.isSyncing, false);
  assert.equal(s.lock.tryAcquireTenantChange(), null);
  gate.resolve(true);
  await sending;
  assert.equal(s.manager.isBusy, false);
  assert.equal(s.lock.isTenantDataAccessActive(), false);
});

test('offline y errores en un envío/reintento liberan el contexto', async () => {
  const s = syncFixture();
  s.state.online = false;
  assert.equal(await s.manager.syncPendingTrees(), 0);
  assert.equal(s.lock.isTenantDataAccessActive(), false);
  s.state.network = () => { throw new Error('network failure'); };
  await assert.rejects(s.manager.syncPendingTrees(), /network failure/);
  await assert.rejects(s.manager.retryTreeNow(1), /network failure/);
  assert.equal(s.manager.isBusy, false);
  const change = s.lock.tryAcquireTenantChange();
  assert.equal(typeof change, 'function');
  change();
});

test('el ciclo completo protege también su paso previo de cambios de estado', async () => {
  const s = syncFixture();
  const gate = deferred();
  s.state.statusQueue = gate.promise;
  const cycle = s.manager.runFullSyncCycle();
  assert.equal(s.lock.tryAcquireTenantChange(), null);
  gate.resolve();
  assert.equal(await cycle, 0);
  assert.equal(s.lock.isTenantDataAccessActive(), false);
});

function coordinatorFixture(lock = newLock()) {
  const state = { networkCalls: 0, manifestCalls: 0, online: true, network: null, versionError: false };
  const mocks = {
    '@services/tenantContextLock': lock,
    './serialQueue': loadTypescript('src/sync/serialQueue.ts', {}),
    './LocalVersionStore': { LocalVersionStore: { getAll: async () => { if (state.versionError) throw new Error('storage failure'); return {}; } } },
    './SyncEventBus': { SyncEventBus: { emit() {} } },
    './SyncableRepository': { fetchSyncManifest: async () => { state.manifestCalls++; return { resources: {} }; } },
    '@react-native-community/netinfo': { fetch: async () => {
      state.networkCalls++;
      if (state.network) await state.network();
      return { isConnected: state.online, isInternetReachable: state.online };
    } },
  };
  for (const name of ['Species', 'Family', 'Pseudonym', 'Site', 'SiteTenant', 'SiteSection', 'Category', 'CategoryType', 'ZoneType', 'SiteType', 'TenantTree']) {
    mocks[`./repositories/${name}Repository`] = { [`${name}Repository`]: class { resourceName = name; } };
  }
  const { SyncCoordinator: coordinator } = loadTypescript('src/sync/SyncCoordinator.ts', mocks);
  return { coordinator, lock, state };
}

test('el pull adquiere la reserva al ejecutarse y mantiene la cola serial', async () => {
  const s = coordinatorFixture();
  const gate = deferred();
  s.state.network = () => gate.promise;
  const first = s.coordinator.sync([]);
  const second = s.coordinator.sync([]);
  assert.equal(s.lock.isTenantDataAccessActive(), false, 'encolar no reserva indefinidamente');
  await tick();
  assert.equal(s.state.networkCalls, 1);
  assert.equal(s.lock.tryAcquireTenantChange(), null);
  gate.resolve();
  assert.deepEqual(await Promise.all([first, second]), [[], []]);
  assert.equal(s.state.networkCalls, 2);
  assert.equal(s.lock.isTenantDataAccessActive(), false);
});

test('un pull encolado antes de una activación no se aplica silenciosamente al nuevo tenant', async () => {
  const s = coordinatorFixture();
  const queued = s.coordinator.sync([]);
  const change = s.lock.tryAcquireTenantChange();
  assert.equal(typeof change, 'function');
  change();
  await assert.rejects(queued, error => error instanceof s.lock.TenantContextBusyError && /tenant cambió/.test(error.message));
  assert.equal(s.state.networkCalls, 0);
  assert.deepEqual(await s.coordinator.sync([]), []);
});

test('un pull pedido durante la activación rechaza incluso si se libera antes de ejecutar', async () => {
  const s = coordinatorFixture();
  const change = s.lock.tryAcquireTenantChange();
  const queued = s.coordinator.sync([]);
  change();
  await assert.rejects(queued, s.lock.TenantContextBusyError);
  assert.equal(s.state.manifestCalls, 0);
  assert.equal(s.lock.isTenantDataAccessActive(), false);
});

test('los errores del pull liberan el contexto y no contaminan el siguiente turno', async () => {
  const s = coordinatorFixture();
  s.state.versionError = true;
  await assert.rejects(s.coordinator.sync([]), /storage failure/);
  assert.equal(s.lock.isTenantDataAccessActive(), false);
  s.state.versionError = false;
  s.state.online = false;
  await assert.rejects(s.coordinator.sync([], { throwOnUnavailable: true }), /No hay conexión/);
  assert.equal(s.lock.isTenantDataAccessActive(), false);
  s.state.online = true;
  assert.deepEqual(await s.coordinator.sync([]), []);
});
