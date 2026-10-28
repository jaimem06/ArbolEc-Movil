'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');
const { getTenantActionBlocker, formatSettingsDate, formatSettingsBytes } = loadTypescript(
  'src/modules/drawer/presentation/screens/SettingsScreen/settingsPolicy.ts', {},
);

const allowed = {
  publicMode: false, offline: false, assignmentsVerified: true,
  preparing: false, syncing: false, collaborating: false,
};

test('contexto válido permite acciones del tenant sin mutar su snapshot', () => {
  const context = Object.freeze({ ...allowed });
  assert.equal(getTenantActionBlocker(context), null);
  assert.deepEqual(context, allowed);
});

test('sesión de pruebas bloquea cambios incluso con asignaciones verificadas y conexión', () => {
  const context = Object.freeze({ ...allowed, publicMode: true });
  assert.match(getTenantActionBlocker(context), /sesión de pruebas/i);
});

test('colaboración o cola activa bloquea antes de comprobar red y asignaciones', () => {
  const context = Object.freeze({
    ...allowed, collaborating: true, offline: true, assignmentsVerified: false,
  });
  const message = getTenantActionBlocker(context);
  assert.match(message, /finaliza la sesión colaborativa/i);
  assert.match(message, /registro o lote/i);
  assert.doesNotMatch(message, /necesitas Internet|actualiza la lista/i);
  assert.equal(context.collaborating, true);
});

for (const [flag, expected] of [
  ['preparing', /termine la preparación/i],
  ['syncing', /termine el envío de registros/i],
]) {
  test(`${flag} bloquea mutaciones sin cambiar el contexto ni perder el motivo ante desconexión`, () => {
    const context = Object.freeze({ ...allowed, [flag]: true, offline: true, assignmentsVerified: false });
    const before = { ...context };
    assert.match(getTenantActionBlocker(context), expected);
    assert.deepEqual(context, before);
  });
}

test('sin asignaciones verificadas no se habilitan acciones remotas aunque haya conexión', () => {
  const context = Object.freeze({ ...allowed, assignmentsVerified: false });
  assert.match(getTenantActionBlocker(context), /comprobar tus asignaciones/i);
  assert.equal(context.assignmentsVerified, false);
});

test('offline mantiene el mensaje de acceso a los datos descargados sin autorizar cambios', () => {
  const context = Object.freeze({ ...allowed, offline: true });
  const message = getTenantActionBlocker(context);
  assert.match(message, /necesitas Internet/i);
  assert.match(message, /datos descargados siguen disponibles/i);
});

test('fechas ausentes e inválidas no se presentan como una preparación realizada', () => {
  for (const absent of [undefined, null, '']) assert.equal(formatSettingsDate(absent), 'Sin preparación previa');
  for (const invalid of ['not-a-date', '2026-99-99T99:00:00Z', 'Invalid Date']) {
    const label = formatSettingsDate(invalid);
    assert.equal(label, 'Fecha no disponible');
    assert.doesNotMatch(label, /NaN|Invalid Date|1970/);
  }
});

test('fecha válida usa el formato español del dispositivo sin depender de una zona horaria fija', () => {
  const source = '2026-10-27T15:30:00.000Z';
  const expected = new Date(source).toLocaleString('es-EC', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  assert.equal(formatSettingsDate(source), expected);
  assert.match(formatSettingsDate(source), /2026/);
});

test('tamaños desconocidos, negativos o no finitos nunca se convierten en cero', () => {
  for (const invalid of [undefined, null, NaN, Infinity, -Infinity, -1]) {
    const label = formatSettingsBytes(invalid);
    assert.equal(label, 'No disponible');
    assert.doesNotMatch(label, /NaN|Infinity|0 KB/);
  }
});

test('tamaños medidos conservan unidades y representan explícitamente el cero real', () => {
  assert.equal(formatSettingsBytes(0), '0 KB');
  assert.equal(formatSettingsBytes(1024), '1 KB');
  assert.equal(formatSettingsBytes(8192), '8 KB');
  assert.equal(formatSettingsBytes(1024 ** 2), '1 MB');
  assert.equal(formatSettingsBytes(1024 ** 3), '1.0 GB');
  assert.equal(formatSettingsBytes(1.5 * 1024 ** 3), '1.5 GB');
});
