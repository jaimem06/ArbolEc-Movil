'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const spacing = { xs: 2, sm: 4, base: 8, md: 12, lg: 16, xl: 20, '2xl': 24, '3xl': 32, '4xl': 40, '5xl': 48 };

const load = (os) => loadTypescript('src/components/MapComponent/mapFabLayout.ts', {
  react: require('react'),
  'react-native': { Platform: { OS: os } },
  '@styles/theme': { spacing },
});

// Teléfono, tablet y teléfono en horizontal.
const WIDTHS = [360, 820, 780];

for (const os of ['android', 'ios']) {
  test(`${os}: los FAB comparten borde derecho y no se solapan`, () => {
    const layout = load(os);
    for (const width of WIDTHS) {
      const { size, gap } = layout.getMapFabMetrics(width);
      const slots = Object.values(layout.MAP_FAB_SLOT).map(slot => layout.getMapFabSlotStyle(slot, width));
      assert.equal(new Set(slots.map(s => s.right)).size, 1, `mismo borde derecho (${width}px)`);
      const bottoms = slots.map(s => s.bottom).sort((a, b) => a - b);
      for (let i = 1; i < bottoms.length; i++) {
        assert.equal(bottoms[i] - bottoms[i - 1], size + gap, `separación uniforme (${width}px)`);
      }
    }
  });
}

test('el slot de medir queda justo encima del de ubicación', () => {
  const layout = load('android');
  const { size, gap } = layout.getMapFabMetrics(360);
  const geo = layout.getMapFabSlotStyle(layout.MAP_FAB_SLOT.geolocation, 360);
  const measure = layout.getMapFabSlotStyle(layout.MAP_FAB_SLOT.measure, 360);
  assert.equal(measure.bottom, geo.bottom + size + gap);
});

test('la caja de la brújula está centrada sobre la columna de FAB', () => {
  const layout = load('android');
  for (const width of WIDTHS) {
    const { right, size } = layout.getMapFabMetrics(width);
    const box = layout.getMapFabColumnBoxStyle(layout.MAP_FAB_SLOT.measureCompass, width);
    const fabCenterFromRight = right + size / 2;
    assert.equal(box.right + box.width / 2, fabCenterFromRight, `centro alineado (${width}px)`);
  }
});

test('con márgenes del sistema la columna sube y se aparta del borde, sin perder la separación', () => {
  for (const os of ['android', 'ios']) {
    const layout = load(os);
    // Barra de navegación de tres botones abajo (vertical) y a la derecha (horizontal).
    const portrait = { bottom: 48, left: 0, right: 0 };
    const landscape = { bottom: 0, left: 0, right: 48 };
    const base = layout.getMapFabMetrics(360, { bottom: 0, left: 0, right: 0 });
    const up = layout.getMapFabMetrics(360, portrait);
    assert.equal(up.bottom, base.bottom + 48, `${os}: la leyenda y los FAB salvan la barra inferior`);
    const side = layout.getMapFabMetrics(780, landscape);
    assert.equal(side.right, layout.getMapFabMetrics(780, { bottom: 0, left: 0, right: 0 }).right + 48);
    for (const insets of [portrait, landscape]) {
      const { size, gap } = layout.getMapFabMetrics(360, insets);
      const geo = layout.getMapFabSlotStyle(layout.MAP_FAB_SLOT.geolocation, 360, insets);
      const measure = layout.getMapFabSlotStyle(layout.MAP_FAB_SLOT.measure, 360, insets);
      assert.equal(measure.bottom - geo.bottom, size + gap);
      const box = layout.getMapFabColumnBoxStyle(layout.MAP_FAB_SLOT.measureCompass, 360, insets);
      const { right } = layout.getMapFabMetrics(360, insets);
      assert.equal(box.right + box.width / 2, right + size / 2, 'brújula centrada con margen lateral');
    }
  }
});

test('sin proveedor de márgenes se conserva el comportamiento anterior', () => {
  assert.equal(load('android').getMapFabMetrics(360).bottom, spacing.xl);
  assert.equal(load('ios').getMapFabMetrics(360).bottom, spacing.xl + 34);
  assert.equal(load('android').getMapFabMetrics(360).left, spacing.lg);
});

test('el tamaño de tablet se aplica desde 768px', () => {
  const layout = load('android');
  assert.equal(layout.getMapFabMetrics(767).size, 48);
  assert.equal(layout.getMapFabMetrics(768).size, 56);
  assert.deepEqual(layout.getMapFabSizeStyle(768), { width: 56, height: 56, borderRadius: 28 });
});
