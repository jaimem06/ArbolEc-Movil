'use strict';
/**
 * Los pasos del registro (título, ícono, color) viven en data/registerSteps.ts y los consumen el
 * Stepper (RegisterTreeScreen), la revisión (StepReview) y la revisión pipeline. Si una pantalla
 * vuelve a definir sus propios íconos o títulos, el usuario deja de reconocer en la revisión el paso
 * al que debe volver a corregir.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTypescript } = require('./load-typescript.cjs');

const BASE = path.resolve(__dirname, '../../src/modules/drawer/presentation/screens/RegisterTree');
const read = (file) => fs.readFileSync(path.join(BASE, file), 'utf8');

const { REGISTER_STEPS, REGISTER_STEP_BY_ID } = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/registerSteps.ts', {});
const { REQUIRED_FIELDS } = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/requiredFields.ts', {
  '../types': {}, './registerService': { MIN_TREE_PHOTOS: 5 },
});

test('los seis pasos tienen id, título, ícono y color únicos, en el orden del formulario', () => {
  assert.deepEqual(REGISTER_STEPS.map((s) => s.id), ['location', 'info', 'measure', 'phyto', 'risk', 'review']);
  for (const key of ['label', 'icon', 'color']) {
    assert.equal(new Set(REGISTER_STEPS.map((s) => s[key])).size, REGISTER_STEPS.length, `${key} repetido`);
  }
  assert.equal(REGISTER_STEP_BY_ID.measure.icon, 'ruler-square-compass');
});

test('el índice de cada paso coincide con el campo step de los obligatorios', () => {
  const steps = new Set(REQUIRED_FIELDS.map((field) => field.step));
  for (const step of steps) assert.ok(REGISTER_STEPS[step] && REGISTER_STEPS[step].id !== 'review', `paso ${step} sin definición`);
});

test('el Stepper toma los pasos de registerSteps y no redefine íconos', () => {
  const screen = read('RegisterTreeScreen.tsx');
  assert.match(screen, /REGISTER_STEPS\.map\(/);
  assert.doesNotMatch(screen, /name="(map-marker|information-outline|ruler-square-compass|bug|alert-outline|clipboard-check-outline)"/);
});

test('la revisión muestra cada paso con el mismo título e ícono que el Stepper', () => {
  const review = read('steps/StepReview.tsx');
  for (const id of ['location', 'info', 'measure', 'phyto', 'risk']) {
    assert.match(review, new RegExp(`title: REGISTER_STEP_BY_ID\\.${id}\\.label`), `${id}: título`);
    assert.match(review, new RegExp(`icon: REGISTER_STEP_BY_ID\\.${id}\\.icon`), `${id}: ícono`);
  }
  assert.match(review, /<MaterialCommunityIcons name=\{section\.icon\}/);
  const pipeline = read('steps/PipelineReviewStep.tsx');
  assert.match(pipeline, /REGISTER_STEPS\[section\.step\]\.icon/);
});

test('el contenido del paso se renderiza diferido y los manejadores de navegación no dependen del form', () => {
  const screen = read('RegisterTreeScreen.tsx');
  assert.match(screen, /const contentStep = useDeferredValue\(step\)/);
  assert.match(screen, /stepItems\[contentStep\]\?\.id/);
  // Los manejadores leen step/form desde refs: su identidad no cambia con cada tecla.
  const handlers = screen.slice(screen.indexOf('const canLeaveCurrentStep'), screen.indexOf('useFocusEffect('));
  assert.doesNotMatch(handlers, /\}, \[[^\]]*\bform\b[^\]]*\]\)/, 'un manejador de navegación depende de form');
  assert.doesNotMatch(handlers, /\}, \[[^\]]*\bstep\b[^\]]*\]\)/, 'un manejador de navegación depende de step');
});
