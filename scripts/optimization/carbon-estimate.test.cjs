'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const { estimateCarbon, formatKg, CARBON_FRACTION } = loadTypescript('src/utils/carbonEstimate.ts', {});

test('el carbono se deriva de la biomasa válida con el factor IPCC del backend (0,47)', () => {
  assert.equal(CARBON_FRACTION, 0.47);
  assert.deepEqual(estimateCarbon(100), { biomassKg: 100, carbonKg: 47 });
  assert.deepEqual(estimateCarbon('12,5', 1), { biomassKg: 12.5, carbonKg: 5.88 });
  assert.deepEqual(estimateCarbon(0.999), { biomassKg: 1, carbonKg: 0.47 });
});

test('sin biomasa, biomasa inválida o cero no hay estimación', () => {
  for (const value of [null, undefined, '', 'abc', 0, -3]) assert.equal(estimateCarbon(value), null, String(value));
  assert.equal(estimateCarbon(100, false), null, 'biomasaValida = false');
  assert.equal(estimateCarbon(100, 0), null, 'biomasaValida = 0 (afinidad entera)');
  assert.deepEqual(estimateCarbon(100, null), { biomassKg: 100, carbonKg: 47 }, 'sin dato de validez se confía en el servidor');
});

test('formato en kilogramos con una decimal y texto de respaldo', () => {
  assert.equal(formatKg(47), '47 kg');
  assert.equal(formatKg(5.88), '5,9 kg');
  assert.equal(formatKg(null), 'Sin estimar');
  assert.equal(formatKg(0, 'N/A'), 'N/A');
});
