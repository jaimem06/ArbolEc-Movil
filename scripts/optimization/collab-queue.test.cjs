'use strict';
/**
 * Modo cola ("En cadena") del colaborativo: casos límite que en campo dependen del tiempo (dobles
 * toques, guardados concurrentes). Usan el `collabSession.ts` real sobre la red simulada del arnés.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  settle, wait, teardown, startTeam, peerIdOf, fill, GEO_FIELDS, DASO_FIELDS, FITO_FIELDS,
} = require('./collab-harness.cjs');

async function pipelineTeam() {
  const team = await startTeam();
  const { master, all } = team;
  const error = master.session.assignRoles({
    dasometrico: peerIdOf(master, 'Daso'),
    fitosanitario: peerIdOf(master, 'Fito'),
  }, true);
  assert.equal(error, null);
  await settle(all);
  return team;
}

let seq = 0;
async function pushTree(master, extra = {}) {
  fill(master, { ...GEO_FIELDS, ...extra });
  seq++;
  for (let i = 1; i <= 5; i++) master.addPhoto(`Q${seq}_${i}.jpg`, Buffer.from(`foto ${seq}-${i}`).toString('base64'));
  const item = await master.session.pushTreeToQueue(master.form());
  master.session.applyRemoteChange(() => master.session.collabForm$.set(master.session.createEmptyCollabForm()));
  return item;
}

const onMaster = (master, queueId) => master.state().treeQueue.find((i) => i.queueId === queueId);

test('cola: un doble toque en "Completar mi sección" no completa también el árbol siguiente', async () => {
  const team = await pipelineTeam();
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    const first = await pushTree(master, { nombreComun: 'Uno' });
    const second = await pushTree(master, { nombreComun: 'Dos' });
    await settle(all);
    assert.equal(daso.state().activeQueueId, first.queueId);

    fill(daso, DASO_FIELDS);
    const [a, b] = await Promise.all([daso.session.completeMySection(), daso.session.completeMySection()]);
    await settle(all);

    assert.equal(onMaster(master, first.queueId).completedSections.dasometrico, true);
    assert.equal(onMaster(master, second.queueId).completedSections.dasometrico, false, 'el segundo árbol sigue pendiente');
    assert.equal(daso.state().activeQueueId, second.queueId, 'queda abierto el siguiente, sin completar');
    assert.equal(a?.next?.queueId, second.queueId);
    assert.equal(b?.next?.queueId, second.queueId, 'el segundo toque devuelve el mismo resultado');
  } finally {
    teardown(all);
  }
});

test('cola: una foto que agrega un rol no la borra otro rol que edita a la vez un campo suyo', async () => {
  const team = await pipelineTeam();
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    const item = await pushTree(master);
    await settle(all);
    assert.equal(fito.state().activeQueueId, item.queueId);

    // Daso agrega una foto y Fito escribe en su sección antes de recibirla: su envío lleva la lista vieja.
    daso.addPhoto('DASO_EXTRA.jpg', 'RVhUUkE=');
    fito.edit('fitosanitario.raiz', 'Podrida');
    await Promise.all([daso.session.flushPendingSync(), fito.session.flushPendingSync()]);
    await settle(all);

    for (const device of [master, daso, fito]) {
      const names = device.state().treeQueue.find((i) => i.queueId === item.queueId).form.photoUris.map((uri) => uri.split('/').pop());
      assert.ok(names.includes('DASO_EXTRA.jpg'), `${device.name}: la foto nueva sigue en el árbol`);
      assert.equal(names.length, 6, device.name);
    }
    assert.equal(master.state().treeQueue[0].form.fitosanitario.raiz, 'Podrida');
  } finally {
    teardown(all);
  }
});

test('cola: una foto agregada sin red llega al líder como datos al reconectar', async () => {
  const team = await pipelineTeam();
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    const item = await pushTree(master);
    await settle(all);
    daso.manager.client.destroy();
    await settle(all);
    assert.equal(daso.state().isConnected, false);

    // Sin red el envío se descarta: la foto no debe quedar como "ya compartida".
    daso.addPhoto('SIN_RED.jpg', 'U0lOUkVE');
    await daso.session.flushPendingSync();
    await wait(1300);
    await settle(all, 60);
    assert.equal(daso.state().isConnected, true);

    const photos = onMaster(master, item.queueId).form.photoUris;
    const extra = photos.find((uri) => uri.endsWith('/SIN_RED.jpg'));
    assert.ok(extra, 'la foto llega al líder');
    assert.equal(master.fs.files.get(extra), 'U0lOUkVE', 'y existe en el teléfono del líder (no es la ruta del otro)');
    assert.ok(photos.every((uri) => master.fs.files.has(uri)), 'ninguna foto apunta a un archivo que el líder no tiene');
  } finally {
    teardown(all);
  }
});

test('cola: un envío que se pierde con la conexión se repite al reconectar', async () => {
  const team = await pipelineTeam();
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    const item = await pushTree(master);
    await settle(all);
    assert.equal(daso.state().activeQueueId, item.queueId);

    // El mensaje sale del teléfono, pero la conexión cae antes de que llegue al líder.
    fill(daso, DASO_FIELDS);
    daso.edit('diametro', '77');
    await daso.session.flushPendingSync();
    daso.manager.client.destroy();
    await settle(all);
    assert.equal(onMaster(master, item.queueId).form.diametro, '', 'el líder no recibió el envío');

    // Sin red termina la sección (el árbol deja de estar abierto) y luego vuelve la conexión.
    await daso.session.completeMySection();
    await wait(1300);
    await settle(all, 60);
    assert.equal(daso.state().isConnected, true);
    const synced = onMaster(master, item.queueId);
    assert.equal(synced.form.diametro, '77', 'lo perdido en el corte llega al conciliar');
    assert.equal(synced.completedSections.dasometrico, true);
  } finally {
    teardown(all);
  }
});

test('cola: dos "Guardar lote" simultáneos guardan cada árbol una sola vez', async () => {
  const team = await pipelineTeam();
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    const a = await pushTree(master, { nombreComun: 'A' });
    await pushTree(master, { nombreComun: 'B' });
    await settle(all);
    fill(daso, DASO_FIELDS);
    await daso.session.completeMySection();
    fill(fito, FITO_FIELDS);
    await fito.session.completeMySection();
    await settle(all);
    assert.equal(onMaster(master, a.queueId).stage, 'completed');

    const saved = [];
    // Guardar en SQLite es asíncrono: el segundo toque llega mientras el primero sigue guardando.
    const saveTree = async (form) => {
      saved.push(form.nombreComun);
      await new Promise((resolve) => setImmediate(resolve));
    };
    const [r1, r2] = await Promise.all([master.session.runBatchSave(saveTree), master.session.runBatchSave(saveTree)]);
    await settle(all);

    assert.deepEqual(saved.sort(), ['A', 'B'], 'ningún árbol se guarda dos veces');
    assert.deepEqual(r1, r2, 'el segundo toque devuelve el resultado del primero');
    for (const device of all) assert.equal(device.state().treeQueue.length, 0, `${device.name}: cola vacía`);
  } finally {
    teardown(all);
  }
});
