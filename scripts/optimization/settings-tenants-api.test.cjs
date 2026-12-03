'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

async function isolatedFetch(overrides, run) {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const state = {
    token: 'token-for-local-test',
    response: { ok: true, json: async () => ({ tenants: [{ tenantId: 7, tenantName: 'Ejemplo' }] }) },
    ...overrides,
  };
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (state.fetchImpl) return state.fetchImpl(url, options);
    if (state.error) throw state.error;
    return state.response;
  };
  try {
    const api = loadTypescript('src/modules/auth/data/authService.ts', {
      '../../../config/apiConfig': { API_CONFIG: { AUTH: { MY_TENANTS: 'https://example.invalid/never-requested' } } },
      '@utils/storage': { StorageService: {} },
      './secureStorage': { getToken: async () => {
        if (state.tokenError) throw state.tokenError;
        return state.token;
      } },
      'react-native': { Platform: { OS: 'android' } },
    });
    await run(api, calls, state);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test('fetchMyTenants conserva la llamada sin opciones y transmite el token solo al endpoint previsto', async () => {
  await isolatedFetch({}, async (api, calls) => {
    assert.deepEqual(await api.fetchMyTenants(), [{ tenantId: 7, tenantName: 'Ejemplo' }]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://example.invalid/never-requested');
    assert.equal(calls[0].options.headers.Authorization, 'Bearer token-for-local-test');
    assert.equal(calls[0].options.signal, undefined);
  });
});

test('sin token no hace solicitudes: compatibilidad devuelve lista vacía y modo estricto rechaza', async () => {
  await isolatedFetch({ token: null }, async (api, calls) => {
    assert.deepEqual(await api.fetchMyTenants(), []);
    await assert.rejects(api.fetchMyTenants({ throwOnError: true }), /sesión no está disponible/i);
    assert.deepEqual(calls, []);
  });
});

test('HTTP fallido devuelve vacío por defecto y rechaza en modo estricto para no confundirlo con sin asignaciones', async () => {
  await isolatedFetch({ response: { ok: false, json: async () => { throw new Error('No debe leer cuerpo'); } } }, async api => {
    assert.deepEqual(await api.fetchMyTenants(), []);
    await assert.rejects(api.fetchMyTenants({ throwOnError: true }), /actualizar los tenants/i);
  });
});

test('respuesta vacía válida se diferencia de un payload sin arreglo de tenants', async () => {
  await isolatedFetch({ response: { ok: true, json: async () => ({ tenants: [] }) } }, async (api, _calls, state) => {
    assert.deepEqual(await api.fetchMyTenants({ throwOnError: true }), []);
    state.response = { ok: true, json: async () => ({ tenants: { tenantId: 7 } }) };
    assert.deepEqual(await api.fetchMyTenants(), []);
    await assert.rejects(api.fetchMyTenants({ throwOnError: true }), /respuesta de tenants no es válida/i);
  });
});

for (const phase of ['network', 'json', 'storage']) {
  test(`fallo ${phase}: conserva fallback antiguo y propaga el mismo error si throwOnError`, async () => {
    const error = new Error(`simulated ${phase} failure`);
    const overrides = phase === 'network' ? { error }
      : phase === 'storage' ? { tokenError: error }
        : { response: { ok: true, json: async () => { throw error; } } };
    await isolatedFetch(overrides, async api => {
      assert.deepEqual(await api.fetchMyTenants(), []);
      await assert.rejects(api.fetchMyTenants({ throwOnError: true }), actual => actual === error);
    });
  });
}

test('AbortSignal se reenvía por identidad y la cancelación estricta no se disfraza de lista vacía', async () => {
  const controller = new AbortController();
  const canceled = new DOMException('Canceled by test', 'AbortError');
  await isolatedFetch({ fetchImpl: async (_url, options) => {
    assert.equal(options.signal, controller.signal);
    controller.abort();
    throw canceled;
  } }, async (api, calls) => {
    await assert.rejects(api.fetchMyTenants({ signal: controller.signal, throwOnError: true }), actual => actual === canceled);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.signal.aborted, true);
  });
});

test('cancelación conserva también el fallback de clientes antiguos sin throwOnError', async () => {
  const controller = new AbortController();
  controller.abort();
  await isolatedFetch({ error: new DOMException('Canceled', 'AbortError') }, async (api, calls) => {
    assert.deepEqual(await api.fetchMyTenants({ signal: controller.signal }), []);
    assert.equal(calls[0].options.signal, controller.signal);
  });
});
