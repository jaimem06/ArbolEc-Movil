'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const { createSerialQueue } = loadTypescript('src/sync/serialQueue.ts', {});

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

test('no arranca una tarea hasta que termina la anterior', async () => {
  const enqueue = createSerialQueue();
  const events = [];
  const first = deferred();

  const a = enqueue(async () => { events.push('a:start'); await first.promise; events.push('a:end'); return 'a'; });
  const b = enqueue(async () => { events.push('b:start'); return 'b'; });

  await new Promise(r => setImmediate(r));
  assert.deepEqual(events, ['a:start'], 'la segunda espera a la primera');

  first.resolve();
  assert.deepEqual(await Promise.all([a, b]), ['a', 'b']);
  assert.deepEqual(events, ['a:start', 'a:end', 'b:start']);
});

test('un error se propaga a su llamador y no bloquea la cola', async () => {
  const enqueue = createSerialQueue();
  const failing = enqueue(async () => { throw new Error('boom'); });
  const next = enqueue(async () => 'ok');

  await assert.rejects(failing, /boom/);
  assert.equal(await next, 'ok');
});
