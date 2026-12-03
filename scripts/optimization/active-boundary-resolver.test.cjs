'use strict';
/**
 * El polígono del tenant activo se usa para validar coordenadas al salir del paso de ubicación.
 * Leerlo y parsearlo en cada toque del Stepper bloqueaba el hilo de JavaScript; el resolver lo
 * cachea por tenant y solo vuelve a leerlo si cambia el tenant o se invalida al enfocar la pantalla.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const polygon = { type: 'Polygon', coordinates: [[[-79.2, -4.0], [-79.1, -4.0], [-79.1, -3.9], [-79.2, -3.9], [-79.2, -4.0]]] };

function setup(overrides = {}) {
  const calls = { config: 0, api: 0, tenantId: 0 };
  const state = { tenantId: 7, boundary: polygon, apiBoundary: null, ...overrides };
  const { createActiveBoundaryResolver } = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/activeBoundaryResolver.ts', {
    '@utils/tenantMapConfig': {
      getCurrentTenantMapConfig: async () => { calls.config++; return { tenantId: state.tenantId, boundaryGeoJson: state.boundary }; },
      syncTenantBoundaryFromApi: async () => { calls.api++; return state.apiBoundary; },
    },
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => { calls.tenantId++; return state.tenantId; } } },
  });
  return { resolver: createActiveBoundaryResolver(), calls, state };
}

test('lee y parsea el polígono una sola vez por tenant aunque se valide muchas veces', async () => {
  const { resolver, calls } = setup();
  for (let i = 0; i < 5; i++) {
    const result = await resolver.resolve();
    assert.equal(result.ok, true);
    assert.equal(result.boundaryGeoJson, polygon);
  }
  assert.equal(calls.config, 1);
  assert.equal(calls.tenantId, 5, 'solo el id del tenant se consulta en cada validación');
});

test('validaciones concurrentes comparten una sola carga', async () => {
  const { resolver, calls } = setup();
  const results = await Promise.all([resolver.resolve(), resolver.resolve(), resolver.resolve()]);
  assert.ok(results.every((r) => r.ok));
  assert.equal(calls.config, 1);
});

test('cambiar de tenant o invalidar vuelve a cargar el polígono', async () => {
  const { resolver, calls, state } = setup();
  await resolver.resolve();
  state.tenantId = 9;
  const other = await resolver.resolve();
  assert.equal(other.ok && other.tenantId, 9);
  assert.equal(calls.config, 2);
  resolver.invalidate();
  await resolver.resolve();
  assert.equal(calls.config, 3);
});

test('sin polígono local pide el del servidor y, si tampoco hay, explica por qué no valida', async () => {
  const withApi = setup({ boundary: null, apiBoundary: polygon });
  const fromApi = await withApi.resolver.resolve();
  assert.equal(fromApi.ok, true);
  assert.equal(withApi.calls.api, 1);
  await withApi.resolver.resolve();
  assert.equal(withApi.calls.api, 1, 'el polígono del servidor también queda cacheado');

  const without = setup({ boundary: null, apiBoundary: null });
  const failed = await without.resolver.resolve();
  assert.equal(failed.ok, false);
  assert.match(failed.message, /boundary_geojson/);
  await without.resolver.resolve();
  assert.equal(without.calls.config, 2, 'un fallo no se cachea: se reintenta en la siguiente validación');

  const noTenant = setup({ tenantId: null });
  const missing = await noTenant.resolver.resolve();
  assert.equal(missing.ok, false);
  assert.match(missing.message, /tenant activo/);
});
