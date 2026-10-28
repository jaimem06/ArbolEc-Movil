'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function setup(overrides = {}) {
  const sent = [], successes = [], failures = [], resets = [], events = [];
  const state = { online: true, tenant: 7, selected: 7, pending: [11, 12], others: 0, ...overrides };
  const { SyncManager: manager } = loadTypescript('src/services/SyncManager.ts', {
    './tenantContextLock': loadTypescript('src/services/tenantContextLock.ts', {}),
    '@react-native-async-storage/async-storage': { getItem: async () => 'true' },
    '../modules/drawer/presentation/screens/RegisterTree/data/localTreeService': {
      syncLocalTree: async (id) => { sent.push(id); await state.send?.(id); },
      getPendingLocalTreeIdsByTenant: async (tenant) => {
        assert.equal(tenant, state.tenant);
        if (state.pendingError) throw state.pendingError;
        return state.pending;
      },
      getPendingOtherTenantCount: async () => state.others,
    },
    '../modules/drawer/presentation/screens/RegisterTree/data/treeStatusService': {
      processTreeStatusChangeQueue: async () => {},
    },
    './treeSyncRetryService': {
      recordSyncSuccess: async (id) => { successes.push(id); },
      recordSyncFailure: async (id) => { failures.push(id); },
      resetForManualRetry: async (id) => { resets.push(id); },
    },
    '@utils/networkService': { hasInternetConnection: async () => state.network ? state.network() : state.online },
    '../modules/auth/data/authService': { getTenantIdFromToken: async () => state.tenant },
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => state.selected } },
  });
  manager.subscribe((event) => events.push(event));
  return { manager, state, sent, successes, failures, resets, events };
}

test('dos ciclos simultáneos durante la comprobación de red envían cada árbol una sola vez', async () => {
  const gate = deferred();
  let networkCalls = 0;
  const s = setup({ network: () => { networkCalls++; return gate.promise; } });
  const first = s.manager.syncPendingTrees();
  assert.equal(s.manager.isSyncing, false); // Conserva la fase visible de syncStart.
  assert.equal(await s.manager.syncPendingTrees(), 0);
  assert.equal(networkCalls, 1);
  gate.resolve(true);
  assert.equal(await first, 2);
  assert.deepEqual(s.sent, [11, 12]);
  assert.deepEqual(s.successes, [11, 12]);
  assert.deepEqual(s.events.map(e => e.type), [
    'syncStart', 'syncItemStart', 'syncItemEnd', 'syncItemStart', 'syncItemEnd', 'syncEnd',
  ]);
  assert.deepEqual(s.events.at(-1), { type: 'syncEnd', syncedCount: 2, totalPending: 2 });
  assert.equal(s.manager.isSyncing, false);
  assert.equal(s.manager.syncingId, null);
});

test('el reintento manual no se solapa con la preparación de un ciclo automático', async () => {
  const gate = deferred();
  const s = setup({ network: () => gate.promise });
  const first = s.manager.syncPendingTrees();
  const retry = await s.manager.retryTreeNow(11);
  assert.equal(retry.ok, false);
  assert.match(retry.error, /en curso/);
  assert.deepEqual(s.resets, []);
  gate.resolve(true);
  await first;
  assert.deepEqual(s.sent, [11, 12]);
});

test('un reintento manual bloquea otros reintentos y ciclos incluso antes de syncStart', async () => {
  const gate = deferred();
  const s = setup({ network: () => gate.promise });
  const retry = s.manager.retryTreeNow(42);
  assert.equal(await s.manager.syncPendingTrees(), 0);
  assert.equal((await s.manager.retryTreeNow(42)).ok, false);
  gate.resolve(true);
  assert.deepEqual(await retry, { ok: true });
  assert.deepEqual(s.sent, [42]);
  assert.deepEqual(s.resets, [42]);
  s.state.network = null;
  assert.equal(await s.manager.syncPendingTrees(), 2);
});

for (const scenario of ['offline', 'empty', 'tenantRequired', 'tenantMismatch', 'networkError', 'databaseError']) {
  test(`libera el turno después de ${scenario} y permite sincronizar posteriormente`, async () => {
    const s = setup();
    if (scenario === 'offline') s.state.online = false;
    if (scenario === 'empty') s.state.pending = [];
    if (scenario === 'tenantRequired') s.state.tenant = null;
    if (scenario === 'tenantMismatch') s.state.selected = 9;
    if (scenario === 'networkError') s.state.network = () => { throw new Error('network failure'); };
    if (scenario === 'databaseError') s.state.pendingError = new Error('database failure');
    if (scenario.endsWith('Error')) await assert.rejects(s.manager.syncPendingTrees(), /failure/);
    else assert.equal(await s.manager.syncPendingTrees(), 0);
    assert.deepEqual(s.sent, []);
    assert.equal(s.events.some(e => e.type === 'syncStart'), false);
    if (scenario === 'tenantRequired') assert.equal(s.events[0].error, 'tenantRequired');
    if (scenario === 'tenantMismatch') assert.equal(s.events[0].info, 'tenantContextMismatch');
    Object.assign(s.state, { online: true, pending: [11, 12], tenant: 7, selected: 7, network: null, pendingError: null });
    assert.equal(await s.manager.syncPendingTrees(), 2);
  });
}

test('un árbol fallido conserva la política de reintentos y permite enviar el siguiente', async () => {
  const s = setup({ others: 3, send: async id => { if (id === 11) throw new Error('server unavailable'); } });
  assert.equal(await s.manager.syncPendingTrees(), 1);
  assert.deepEqual(s.failures, [11]);
  assert.deepEqual(s.successes, [12]);
  assert.equal(s.events[0].info, 'pendingOtherTenants');
  assert.equal(s.events[0].pendingOtherTenants, 3);
  assert.deepEqual(s.events.at(-1), { type: 'syncEnd', syncedCount: 1, totalPending: 2 });
});

test('un reintento sin red o fallido también libera el turno', async () => {
  const s = setup({ online: false });
  assert.equal((await s.manager.retryTreeNow(11)).ok, false);
  assert.equal(s.events[0].error, 'offline');
  s.state.online = true;
  s.state.send = async () => { throw new Error('server unavailable'); };
  assert.equal((await s.manager.retryTreeNow(11)).ok, false);
  assert.deepEqual(s.failures, [11]);
  s.state.send = null;
  assert.equal((await s.manager.retryTreeNow(11)).ok, true);
});
