'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const { canConfirmLocation } = loadTypescript(
  'src/modules/drawer/presentation/screens/RegisterTree/data/mapLessLocationPolicy.ts',
);

test('con mapa se puede confirmar siempre: el técnico ve el punto', () => {
  assert.equal(canConfirmLocation({ mapAvailable: true, gpsFixTaken: false, hasSelectedLocation: false }), true);
});
test('sin mapa ni GPS ni ubicación previa no se confirma el centro por defecto', () => {
  assert.equal(canConfirmLocation({ mapAvailable: false, gpsFixTaken: false, hasSelectedLocation: false }), false);
});
test('sin mapa vale una lectura de GPS de esta apertura', () => {
  assert.equal(canConfirmLocation({ mapAvailable: false, gpsFixTaken: true, hasSelectedLocation: false }), true);
});
test('sin mapa vale la ubicación que ya traía el formulario', () => {
  assert.equal(canConfirmLocation({ mapAvailable: false, gpsFixTaken: false, hasSelectedLocation: true }), true);
});
