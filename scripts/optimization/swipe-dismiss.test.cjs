'use strict';
/** Calibración de "deslizar hacia abajo para cerrar" (src/utils/swipeToDismiss.ts) en varios tamaños. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const swipe = loadTypescript('src/utils/swipeToDismiss.ts', {});
const drag = (dy, { dx = 0, vy = 0, touches = 1 } = {}) => ({ dx, dy, vy, numberActiveTouches: touches });

// Alturas típicas del panel (dp): teléfono pequeño, teléfono grande, tablet (tope del 92 % de la ventana).
const SHEETS = { pequeño: 360, grande: 640, tablet: 1100 };

test('la distancia para cerrar escala con el panel y queda acotada', () => {
  assert.equal(swipe.closeDistance(SHEETS.pequeño), 79.2, '22 % del panel');
  assert.equal(swipe.closeDistance(SHEETS.grande), 140.8);
  assert.equal(swipe.closeDistance(SHEETS.tablet), 160, 'en tablet no hay que arrastrar media pantalla');
  assert.equal(swipe.closeDistance(200), 72, 'un panel bajo exige un mínimo para no cerrarse por accidente');
  assert.equal(swipe.closeDistance(0), 72, 'sin medir todavía: el mínimo');
});

test('cierra al pasar el umbral o con un lanzamiento rápido, en todos los tamaños', () => {
  for (const [name, height] of Object.entries(SHEETS)) {
    const threshold = swipe.closeDistance(height);
    assert.equal(swipe.shouldDismiss({ dy: threshold - 1, vy: 0.1 }, height), false, `${name}: arrastre lento y corto vuelve`);
    assert.equal(swipe.shouldDismiss({ dy: threshold, vy: 0 }, height), true, `${name}: llegar al umbral cierra`);
    assert.equal(swipe.shouldDismiss({ dy: 30, vy: 0.8 }, height), true, `${name}: un lanzamiento corto y rápido cierra`);
    assert.equal(swipe.shouldDismiss({ dy: 10, vy: 2 }, height), false, `${name}: un temblor rápido de 10 dp no cierra`);
    assert.equal(swipe.shouldDismiss({ dy: -40, vy: -1 }, height), false, `${name}: hacia arriba nunca cierra`);
  }
});

test('el gesto se toma solo con un dedo, hacia abajo y en vertical', () => {
  assert.equal(swipe.isVerticalDownDrag(drag(4)), false, 'un toque con un leve movimiento sigue siendo toque (botón X)');
  assert.equal(swipe.isVerticalDownDrag(drag(12)), true);
  assert.equal(swipe.isVerticalDownDrag(drag(12, { dx: 14 })), false, 'diagonal o lateral no');
  assert.equal(swipe.isVerticalDownDrag(drag(-20)), false, 'hacia arriba no');
  assert.equal(swipe.isVerticalDownDrag(drag(30, { touches: 2 })), false, 'con dos dedos no');
});

test('el panel sigue al dedo hacia abajo y resiste hacia arriba', () => {
  assert.equal(swipe.dragOffset(85), 85);
  assert.equal(swipe.dragOffset(-40), -10, 'hacia arriba se estira un cuarto');
  assert.equal(swipe.dragOffset(-400), -24, 'con tope');
});

test('la salida dura según la velocidad del dedo, con límites', () => {
  assert.equal(swipe.dismissDuration(300, 3), 120, 'un lanzamiento rápido sale ya');
  assert.equal(swipe.dismissDuration(500, 0), 260, 'soltar despacio no se arrastra eternamente');
  assert.ok(swipe.dismissDuration(240, 1.2) === 200);
  assert.equal(swipe.dismissDuration(-50, 1), 120, 'nunca negativa');
});
