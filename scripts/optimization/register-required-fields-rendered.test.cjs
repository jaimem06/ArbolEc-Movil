'use strict';
/**
 * Cada campo obligatorio del registro (data/requiredFields.ts) tiene que poder llenarse en algún
 * paso del formulario. En noviembre de 2026 "Inclinación de fuste" (grados y compensación) era
 * obligatoria pero ningún paso la mostraba (los inputs se perdieron en un refactor de junio): el
 * modal de "campos faltantes" la pedía siempre y no se podía registrar ningún árbol.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTypescript } = require('./load-typescript.cjs');

const BASE = path.resolve(__dirname, '../../src/modules/drawer/presentation/screens/RegisterTree');

const readTree = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return readTree(full);
  return /\.(tsx|ts)$/.test(entry.name) ? [fs.readFileSync(full, 'utf8')] : [];
});

const formSource = () => [...readTree(path.join(BASE, 'steps')), ...readTree(path.join(BASE, 'components'))].join('\n');

const { REQUIRED_FIELDS } = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/requiredFields.ts', {
  '../types': {}, './registerService': { MIN_TREE_PHOTOS: 5 },
});

const rendersField = (source, keyPath) => {
  if (keyPath.includes('.')) {
    const [, sub] = keyPath.split('.');
    return source.includes(`'${keyPath}'`) || source.includes(`formField: '${sub}'`);
  }
  return source.includes(`'${keyPath}'`) || source.includes(`\`${keyPath}\``) || new RegExp(`form\\.${keyPath}\\b`).test(source);
};

test('todos los campos obligatorios del registro tienen un control en los pasos del formulario', () => {
  const source = formSource();
  const missing = REQUIRED_FIELDS.filter((field) => !rendersField(source, field.keyPath)).map((field) => `${field.keyPath} (${field.label}, paso ${field.step})`);
  assert.deepEqual(missing, [], `obligatorios sin control en pantalla: ${missing.join('; ')}`);
});

test('la inclinación de fuste (grados y compensación) se captura en Mediciones, celular y tablet', () => {
  const step = fs.readFileSync(path.join(BASE, 'steps/StepAdvanceMeasurement.tsx'), 'utf8');
  for (const key of ['inclArbol', 'compInclArbol']) {
    assert.equal((step.match(new RegExp(`handleFieldLayout\\('${key}'\\)`, 'g')) || []).length, 2, `${key}: un input por disposición`);
    assert.equal((step.match(new RegExp(`setF\\('${key}', normalizeDecimalText\\(t\\)\\)`, 'g')) || []).length, 2, `${key}: decimal normalizado`);
  }
  assert.ok(REQUIRED_FIELDS.some((field) => field.keyPath === 'inclArbol' && field.step === 2));
  assert.ok(REQUIRED_FIELDS.some((field) => field.keyPath === 'compInclArbol' && field.step === 2));
});

test('los validadores numéricos aceptan 0 en la inclinación y rechazan texto', () => {
  const { isFieldMissing } = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/requiredFields.ts', {
    '../types': {}, './registerService': { MIN_TREE_PHOTOS: 5 },
  });
  const incl = REQUIRED_FIELDS.find((field) => field.keyPath === 'inclArbol');
  const comp = REQUIRED_FIELDS.find((field) => field.keyPath === 'compInclArbol');
  assert.equal(isFieldMissing({ inclArbol: '0' }, incl), false, 'un árbol recto tiene 0°');
  assert.equal(isFieldMissing({ inclArbol: '12,5' }, incl), false, 'coma decimal');
  assert.equal(isFieldMissing({ inclArbol: '' }, incl), true);
  assert.equal(isFieldMissing({ inclArbol: 'abc' }, incl), true);
  assert.equal(isFieldMissing({ compInclArbol: '0.4' }, comp), false);
  assert.equal(isFieldMissing({ compInclArbol: '-1' }, comp), true);
});

test('inventario colaborativo: cada obligatorio viaja en la sección del rol dueño de su paso (ROLE_FIELDS)', () => {
  const { ROLE_FIELDS, ROLE_STEP_MAP } = loadTypescript('src/modules/collab/collabConstants.ts', {});
  const ownerOf = (step) => Object.keys(ROLE_STEP_MAP).find((role) => ROLE_STEP_MAP[role].includes(step));
  const missing = REQUIRED_FIELDS
    .filter((field) => !ROLE_FIELDS[ownerOf(field.step)].includes(field.keyPath))
    .map((field) => `${field.keyPath} (${ownerOf(field.step)})`);
  // Sin esto, el colaborador llena el campo pero el líder recibe el árbol incompleto y el lote lo
  // guarda como borrador (isQueueItemReady usa getMissingRequiredFields sobre el formulario recibido).
  assert.deepEqual(missing, [], `obligatorios que no se sincronizan al líder: ${missing.join('; ')}`);
  assert.ok(ROLE_FIELDS.dasometrico.includes('inclArbol') && ROLE_FIELDS.dasometrico.includes('compInclArbol'));
});
