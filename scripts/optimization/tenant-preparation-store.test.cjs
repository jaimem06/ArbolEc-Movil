'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const zustand = require('zustand');
const { loadTypescript } = require('./load-typescript.cjs');

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

const tenant = (id, name = `Tenant ${id}`) => ({ tenantId: id, tenantName: name, tenantSlug: `t${id}` });

function setup({ previousMeta = null } = {}) {
  const calls = [];
  const alerts = [];
  let pending = deferred();
  const service = {
    getPreparationMeta: async () => previousMeta,
    prepareForField: (t, { onProgress }) => {
      calls.push(t.tenantId);
      onProgress({ stage: 'sync', label: 'Descargando árboles', percentage: 50 });
      return pending.promise;
    },
  };
  const mod = loadTypescript('src/store/slices/tenantPreparationSlice.ts', {
    zustand,
    '@modules/auth/data/tenantPreparationService': { TenantPreparationService: service },
    '@components/Alerts': { showAlert: (opts) => alerts.push(opts) },
  });
  const store = mod.useTenantPreparationStore;
  return {
    store,
    mod,
    calls,
    alerts,
    finish: (value) => { pending.resolve(value); },
    fail: (error) => { pending.reject(error); },
    reset: () => { pending = deferred(); },
  };
}

const flush = () => new Promise(r => setImmediate(r));

test('una sola preparación por tenant aunque se pida dos veces seguidas', async () => {
  const s = setup();
  const a = s.store.getState().startPreparation(tenant(1));
  const b = s.store.getState().startPreparation(tenant(1));
  assert.equal(a, b, 'la segunda llamada reutiliza la tarea en curso');
  await flush();
  assert.deepEqual(s.calls, [1]);
  assert.equal(s.store.getState().status, 'running');
  assert.equal(s.store.getState().progress.percentage, 50);

  s.finish({ tenantId: 1, preparedAt: 'x' });
  await a;
  assert.equal(s.store.getState().status, 'done');
});

test('rechaza preparar otro tenant mientras uno está en curso', async () => {
  const s = setup();
  const running = s.store.getState().startPreparation(tenant(1, 'Loja'));
  await assert.rejects(s.store.getState().startPreparation(tenant(2)), (err) => {
    assert.ok(err instanceof s.mod.TenantPreparationBusyError);
    assert.match(err.message, /Loja/);
    return true;
  });
  s.finish({ tenantId: 1, preparedAt: 'x' });
  await running;

  s.reset();
  const next = s.store.getState().startPreparation(tenant(2));
  await flush();
  assert.deepEqual(s.calls, [1, 2], 'al terminar se libera para otro tenant');
  s.finish({ tenantId: 2, preparedAt: 'y' });
  await next;
});

test('bloquea el registro solo si el tenant nunca se había preparado', async () => {
  const fresh = setup({ previousMeta: null });
  const a = fresh.store.getState().startPreparation(tenant(1));
  await flush();
  assert.equal(fresh.mod.selectBlocksRegistration(fresh.store.getState()), true);
  fresh.finish({ tenantId: 1, preparedAt: 'x' });
  await a;
  assert.equal(fresh.mod.selectBlocksRegistration(fresh.store.getState()), false, 'al terminar se desbloquea');

  const prepared = setup({ previousMeta: { preparedAt: '2026-10-01T00:00:00Z' } });
  const b = prepared.store.getState().startPreparation(tenant(1));
  await flush();
  assert.equal(prepared.store.getState().status, 'running');
  assert.equal(prepared.mod.selectBlocksRegistration(prepared.store.getState()), false, 'ya preparado: solo se advierte');
  prepared.finish({ tenantId: 1, preparedAt: 'y' });
  await b;
});

test('un error queda en el estado, se avisa con un modal y libera la cola', async () => {
  const s = setup();
  const run = s.store.getState().startPreparation(tenant(1), { errorTitle: 'Actualización incompleta' });
  await flush();
  s.fail(new Error('Sin red'));
  await assert.rejects(run, /Sin red/);

  const state = s.store.getState();
  assert.equal(state.status, 'error');
  assert.equal(state.error, 'Sin red');
  assert.equal(s.alerts.length, 1);
  assert.equal(s.alerts[0].title, 'Actualización incompleta');
  assert.equal(s.mod.selectBlocksRegistration(state), false);

  state.dismissResult();
  assert.equal(s.store.getState().status, 'idle');
});

test('dismissResult no borra una preparación en curso', async () => {
  const s = setup();
  const run = s.store.getState().startPreparation(tenant(1));
  await flush();
  s.store.getState().dismissResult();
  assert.equal(s.store.getState().status, 'running');
  s.finish({ tenantId: 1, preparedAt: 'x' });
  await run;
});
