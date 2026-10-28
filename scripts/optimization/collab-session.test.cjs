'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  settle, wait, teardown, startTeam, peerIdOf, fill, GEO_FIELDS, DASO_FIELDS, FITO_FIELDS,
} = require('./collab-harness.cjs');

/** Equipo de 3 con roles asignados: Líder = geo, Daso = dasométrico, Fito = fitosanitario. */
async function assignedTeam({ pipeline = false } = {}) {
  const team = await startTeam();
  const { master, all } = team;
  const error = master.session.assignRoles({
    dasometrico: peerIdOf(master, 'Daso'),
    fitosanitario: peerIdOf(master, 'Fito'),
  }, pipeline);
  assert.equal(error, null);
  await settle(all);
  return team;
}

const noWirePhotos = (form) => (form.photoUris || []).every((uri) => !String(uri).startsWith('data:'));

test('unirse: nombres únicos por sesión y el JOIN_ACK solo llega al que se une', async () => {
  const team = await startTeam([{ name: 'Ana', deviceId: 'a' }]);
  const { master, all } = team;
  const [ana] = team.workers;
  try {
    ana.edit('diametro', 'escribiendo');
    // Un segundo teléfono con la misma cuenta.
    const { createDevice } = require('./collab-harness.cjs');
    const ana2 = createDevice(team.network, { name: 'Ana', deviceId: 'b' });
    all.push(ana2);
    await ana2.session.joinSession({ ip: '10.0.0.1', port: master.manager.getActivePort() });
    await settle(all);

    assert.equal(ana2.state().myName, 'Ana (2)');
    assert.deepEqual(master.state().peers.map((p) => p.name), ['Ana', 'Ana (2)']);
    assert.equal(ana.form().diametro, 'escribiendo', 'el JOIN_ACK de otro no pisa el formulario de Ana');
    assert.deepEqual(ana.state().peers.map((p) => p.name), ['Ana', 'Ana (2)'], 'PEER_LIST actualizado');
    const acks = master.sent.filter((m) => m.type === 'JOIN_ACK');
    assert.equal(acks.length, 0, 'el JOIN_ACK no se difunde con sendMessage');
  } finally {
    teardown(all);
  }
});

test('roles: validación de la asignación del líder', async () => {
  const team = await startTeam();
  const { master, all } = team;
  try {
    assert.match(master.session.assignRoles({ dasometrico: null, fitosanitario: null }, false), /Asigna los roles/);
    assert.match(
      master.session.assignRoles({ dasometrico: peerIdOf(master, 'Daso'), fitosanitario: peerIdOf(master, 'Daso') }, false),
      /Sin rol: Fito/,
    );
    assert.match(master.session.assignRoles({ dasometrico: 'fantasma', fitosanitario: 'master' }, false), /ya no está/);
    assert.equal(master.state().rolesAssigned, false);
  } finally {
    teardown(all);
  }
});

test('sincronización: cada rol escribe solo su sección, se reenvía al resto y no se pisan', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    assert.equal(daso.state().specializedRole, 'dasometrico');
    assert.equal(fito.state().specializedRole, 'fitosanitario');
    assert.equal(daso.state().roleLocks['step-2'].lockedBy, 'Daso');

    daso.edit('diametro', '30');
    daso.edit('fitosanitario.copa', 'Buena');
    daso.edit('lat', '-1');           // no es suyo: no debe viajar
    fito.edit('fitosanitario.raiz', 'Mala');
    master.edit('lat', '-3.99');
    await Promise.all(all.map((d) => d.session.flushPendingSync()));
    await settle(all);

    for (const device of all) {
      assert.equal(device.form().diametro, '30', `${device.name}: diámetro del dasométrico`);
      assert.equal(device.form().fitosanitario.copa, 'Buena', `${device.name}: copa`);
      assert.equal(device.form().fitosanitario.raiz, 'Mala', `${device.name}: raíz del fitosanitario`);
    }
    assert.equal(master.form().lat, '-3.99', 'el líder no acepta la latitud del dasométrico');
    assert.equal(fito.form().lat, '-3.99');
    assert.equal(daso.form().lat, '-3.99', 'el dueño de la latitud (líder) prevalece');
    const dasoUpdates = daso.sent.filter((m) => m.type === 'STATE_UPDATE');
    assert.ok(dasoUpdates.every((m) => m.data.lat === undefined), 'el dasométrico nunca envía campos ajenos');

    // Sin eco: recibir un cambio no lo reenvía.
    const before = fito.sent.filter((m) => m.type === 'STATE_UPDATE').length;
    await settle(all);
    assert.equal(fito.sent.filter((m) => m.type === 'STATE_UPDATE').length, before);
  } finally {
    teardown(all);
  }
});

test('sincronización: la espera corta envía sola y agrupa los cambios rápidos', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    const count = () => daso.sent.filter((m) => m.type === 'STATE_UPDATE').length;
    const initial = count();
    ['1', '12', '123'].forEach((value) => daso.edit('diametro', value));
    await wait(600);
    await settle(all);
    assert.equal(count() - initial, 1, 'tres teclas rápidas = un envío');
    assert.equal(master.form().diametro, '123');
  } finally {
    teardown(all);
  }
});

test('fotos: viajan una vez como datos, se guardan en caché y luego viajan como ruta', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    const uri = master.addPhoto('IMG_1.jpg', 'Rk9UTzE=');
    await master.session.flushPendingSync();
    await settle(all);

    const received = daso.form().photoUris;
    assert.equal(received.length, 1);
    assert.equal(received[0], `${daso.fs.api.cacheDirectory}IMG_1.jpg`);
    assert.equal(daso.fs.files.get(received[0]), 'Rk9UTzE=');
    assert.ok(noWirePhotos(daso.form()));

    // Editar otro campo no reenvía las fotos: una lista vieja pisaría una foto recién agregada por otro.
    master.edit('sitio', 'Otro sitio');
    await master.session.flushPendingSync();
    await settle(all);
    const updates = () => master.sent.filter((m) => m.type === 'STATE_UPDATE');
    assert.equal(updates().at(-1).data.sitio, 'Otro sitio');
    assert.equal(updates().at(-1).data.photoUris, undefined, 'sin cambios en las fotos no viaja la lista');

    master.addPhoto('IMG_2.jpg', 'Rk9UTzI=');
    await master.session.flushPendingSync();
    await settle(all);
    const last = updates().at(-1);
    assert.equal(last.data.photoUris[0], uri, 'la segunda vez viaja la ruta, no los datos');
    assert.ok(last.data.photoUris[1].startsWith('data:image/jpg;name=IMG_2.jpg;'), 'la foto nueva viaja como datos');
    assert.deepEqual(daso.form().photoUris, [...received, `${daso.fs.api.cacheDirectory}IMG_2.jpg`], 'la ruta del líder se resuelve a la copia local');
  } finally {
    teardown(all);
  }
});

test('fotos: el que se une tarde recibe las fotos como datos', async () => {
  const team = await startTeam([{ name: 'Daso', deviceId: 'dev-daso' }]);
  const { master, all, network } = team;
  try {
    master.addPhoto('IMG_9.jpg', 'TEFURQ==');
    const { createDevice } = require('./collab-harness.cjs');
    const late = createDevice(network, { name: 'Tardío', deviceId: 'dev-late' });
    all.push(late);
    await late.session.joinSession({ ip: '10.0.0.1', port: master.manager.getActivePort() });
    await settle(all);
    assert.deepEqual(late.form().photoUris, [`${late.fs.api.cacheDirectory}IMG_9.jpg`]);
    assert.equal(late.fs.files.get(late.form().photoUris[0]), 'TEFURQ==');
  } finally {
    teardown(all);
  }
});

let photoSeq = 0;
async function pushCompleteGeoTree(master, extra = {}) {
  fill(master, { ...GEO_FIELDS, ...extra });
  photoSeq++;
  for (let i = 1; i <= 5; i++) master.addPhoto(`G${photoSeq}_${i}.jpg`, Buffer.from(`foto ${photoSeq}-${i}`).toString('base64'));
  const item = await master.session.pushTreeToQueue(master.form());
  master.session.applyRemoteChange(() => master.session.collabForm$.set(master.session.createEmptyCollabForm()));
  return item;
}

test('pipeline: encolar, completar secciones, relay entre trabajadores y lote completo', async () => {
  const team = await assignedTeam({ pipeline: true });
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    const item = await pushCompleteGeoTree(master);
    await settle(all);
    assert.equal(daso.state().activeQueueId, item.queueId, 'el dasométrico abre el árbol nuevo solo');
    assert.equal(fito.state().activeQueueId, item.queueId);
    assert.equal(daso.form().especie, 'Inga edulis');
    assert.equal(daso.form().photoUris.length, 5);
    assert.ok(noWirePhotos(daso.form()));

    // Termina sin esperar el debounce: antes se perdían estos últimos cambios.
    fill(daso, DASO_FIELDS);
    await daso.session.completeMySection();
    await settle(all);

    const onMaster = master.state().treeQueue.find((i) => i.queueId === item.queueId);
    assert.equal(onMaster.form.diametro, '30');
    assert.equal(onMaster.completedSections.dasometrico, true);
    const onFito = fito.state().treeQueue.find((i) => i.queueId === item.queueId);
    assert.equal(onFito.completedSections.dasometrico, true, 'relay de QUEUE_SECTION_DONE entre trabajadores');
    assert.equal(onFito.form.diametro, '30', 'relay de QUEUE_UPDATE entre trabajadores');

    fill(fito, FITO_FIELDS);
    await fito.session.completeMySection();
    await settle(all);

    const ready = master.state().treeQueue.find((i) => i.queueId === item.queueId);
    assert.equal(ready.stage, 'completed');
    assert.equal(ready.form.fitosanitario.copa, 'Buena', 'la copa del dasométrico sobrevive (mezcla profunda)');
    assert.equal(ready.form.fitosanitario.raiz, 'Buena');
    assert.ok(noWirePhotos(ready.form), 'la cola del líder nunca guarda fotos en base64');
    assert.equal(master.session.isQueueItemReady(ready), true);

    // El líder ya empezó otro árbol: el lote no debe borrarlo.
    master.edit('sitio', 'Siguiente árbol en curso');
    const saved = [];
    const result = await master.session.runBatchSave(async (form, options) => { saved.push({ form, options }); });
    await settle(all);

    assert.deepEqual({ ...result, savedIds: result.savedIds.length }, { saved: 1, drafts: 0, failed: 0, savedIds: 1 });
    assert.equal(saved[0].options.isDraft, false);
    assert.ok(noWirePhotos(saved[0].form));
    assert.equal(master.form().sitio, 'Siguiente árbol en curso');
    for (const device of all) assert.equal(device.state().treeQueue.length, 0, `${device.name}: cola vacía`);
    assert.ok(daso.alerts.some((a) => a.title === 'Lote guardado'));
  } finally {
    teardown(all);
  }
});

test('pipeline: cambiar de árbol antes de que venza la espera no mezcla los datos', async () => {
  const team = await assignedTeam({ pipeline: true });
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    const first = await pushCompleteGeoTree(master, { nombreComun: 'Primero' });
    const second = await pushCompleteGeoTree(master, { nombreComun: 'Segundo' });
    await settle(all);
    assert.equal(daso.state().activeQueueId, first.queueId);

    daso.edit('diametro', '11');
    await daso.session.selectQueueItem(second.queueId);
    daso.edit('diametro', '22');
    await daso.session.flushPendingSync();
    await settle(all);

    const byId = (id) => master.state().treeQueue.find((i) => i.queueId === id);
    assert.equal(byId(first.queueId).form.diametro, '11');
    assert.equal(byId(second.queueId).form.diametro, '22');
    assert.equal(daso.form().nombreComun, 'Segundo');
    assert.ok(!byId(first.queueId).activeEditors.includes('Daso'), 'al cambiar de árbol se libera el anterior');
    assert.ok(byId(second.queueId).activeEditors.includes('Daso'));
  } finally {
    teardown(all);
  }
});

test('pipeline: un integrante con dos roles completa ambos con un solo toque', async () => {
  const team = await startTeam([{ name: 'Solo', deviceId: 'dev-solo' }]);
  const { master, all } = team;
  const [solo] = team.workers;
  try {
    const id = peerIdOf(master, 'Solo');
    assert.equal(master.session.assignRoles({ dasometrico: id, fitosanitario: id }, true), null);
    await settle(all);
    const item = await pushCompleteGeoTree(master);
    await settle(all);
    fill(solo, { ...DASO_FIELDS, ...FITO_FIELDS });
    await solo.session.completeMySection();
    await settle(all);
    const onMaster = master.state().treeQueue.find((i) => i.queueId === item.queueId);
    assert.equal(onMaster.stage, 'completed');
  } finally {
    teardown(all);
  }
});

test('lote: un fallo no duplica lo guardado y lo incompleto va como borrador', async () => {
  const team = await assignedTeam({ pipeline: true });
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    const a = await pushCompleteGeoTree(master, { nombreComun: 'A' });
    const b = await pushCompleteGeoTree(master, { nombreComun: 'B' });
    await settle(all);
    // A completo; B sin secciones de los trabajadores.
    fill(daso, DASO_FIELDS);
    await daso.session.completeMySection();
    fill(fito, FITO_FIELDS);
    await fito.session.completeMySection();
    await settle(all);
    assert.equal(master.state().treeQueue.find((i) => i.queueId === a.queueId).stage, 'completed');

    const calls = [];
    const first = await master.session.runBatchSave(async (form, options) => {
      calls.push(form.nombreComun);
      if (form.nombreComun === 'B') throw new Error('disco lleno');
    });
    await settle(all);
    assert.deepEqual({ saved: first.saved, drafts: first.drafts, failed: first.failed }, { saved: 1, drafts: 0, failed: 1 });
    assert.deepEqual(master.state().treeQueue.map((i) => i.queueId), [b.queueId], 'solo queda el que falló');
    assert.deepEqual(daso.state().treeQueue.map((i) => i.queueId), [b.queueId]);

    const retry = [];
    const second = await master.session.runBatchSave(async (form, options) => { retry.push({ name: form.nombreComun, options }); });
    assert.deepEqual(retry.map((r) => r.name), ['B'], 'el reintento no vuelve a guardar A');
    assert.equal(retry[0].options.isDraft, true, 'B estaba incompleto: borrador');
    assert.equal(second.drafts, 1);
  } finally {
    teardown(all);
  }
});

test('lote: un árbol con todas las secciones pero obligatorios vacíos se guarda como borrador', async () => {
  const team = await assignedTeam({ pipeline: true });
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    await pushCompleteGeoTree(master);
    await settle(all);
    await daso.session.completeMySection();   // sin llenar nada
    await fito.session.completeMySection();
    await settle(all);
    const saved = [];
    await master.session.runBatchSave(async (form, options) => saved.push(options));
    assert.equal(saved[0].isDraft, true);
  } finally {
    teardown(all);
  }
});

test('observaciones: editar y borrar se propagan y lo borrado no reaparece', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    const entry = daso.session.addCollabObservation('Corteza con hongos');
    await settle(all);
    for (const device of all) {
      assert.equal(device.utils.visibleObservations(device.state().observations)[0]?.text, 'Corteza con hongos', device.name);
    }

    daso.session.editCollabObservation(entry.id, 'Corteza con hongos en la base');
    await settle(all);
    assert.equal(master.utils.visibleObservations(master.state().observations)[0].text, 'Corteza con hongos en la base');

    daso.session.deleteCollabObservation(entry.id);
    await settle(all);
    // Fito escribe y reenvía su bitácora (que aún contiene la versión anterior si no hubiera tombstones).
    fito.session.addCollabObservation('Raíces expuestas');
    await settle(all);
    for (const device of all) {
      assert.deepEqual(device.utils.visibleObservations(device.state().observations).map((o) => o.text), ['Raíces expuestas'], device.name);
    }
    assert.equal(fito.session.canModifyObservation(entry), false, 'un colaborador no edita lo ajeno');
    assert.equal(master.session.canModifyObservation(entry), true, 'el líder modera');
  } finally {
    teardown(all);
  }
});

test('observaciones: en pipeline cada una va solo a su árbol al guardar el lote', async () => {
  const team = await assignedTeam({ pipeline: true });
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    master.session.addCollabObservation('Nota del árbol en curso');
    const a = await pushCompleteGeoTree(master, { nombreComun: 'A' });
    const b = await pushCompleteGeoTree(master, { nombreComun: 'B' });
    await settle(all);
    await daso.session.selectQueueItem(b.queueId);
    daso.session.addCollabObservation('Solo para B');
    master.session.addCollabObservation('General');
    await settle(all);
    // `General` se escribió sin árbol abierto en el líder: queda para el borrador siguiente.
    const saved = {};
    await master.session.runBatchSave(async (form) => { saved[form.nombreComun] = form.comentario; });
    assert.equal(saved.A, 'Nota del árbol en curso');
    assert.equal(saved.B, 'Solo para B');
  } finally {
    teardown(all);
  }
});

test('reconexión: el trabajador conserva lo que escribió sin red y el otro no se ve afectado', async () => {
  const team = await assignedTeam();
  const { master, all, network } = team;
  const [daso, fito] = team.workers;
  try {
    master.edit('sitio', 'Parque');
    fito.edit('fitosanitario.raiz', 'Regular');
    await Promise.all(all.map((d) => d.session.flushPendingSync()));
    await settle(all);

    network.cutAll();
    await settle(all);
    assert.equal(daso.state().isConnected, false, 'la desconexión se refleja en la UI');
    daso.edit('diametro', '25');          // sin red
    await daso.session.flushPendingSync();

    await wait(1300);                     // primer reintento (1 s)
    await settle(all, 60);
    assert.equal(daso.state().isConnected, true);
    assert.equal(daso.state().myName, 'Daso');
    assert.equal(master.form().diametro, '25', 'el cambio hecho sin red llega al reconectar');
    assert.equal(daso.form().diametro, '25', 'el JOIN_ACK no pisa la sección propia');
    assert.equal(daso.form().sitio, 'Parque');
    assert.equal(fito.form().fitosanitario.raiz, 'Regular');
    assert.equal(master.state().peers.filter((p) => p.name === 'Daso').length, 1, 'sin duplicar al integrante');
    assert.equal(master.state().peers.find((p) => p.name === 'Daso').specializedRole, 'dasometrico');
  } finally {
    teardown(all);
  }
});

test('fin de sesión: tras guardar los trabajadores reinician y no quedan reconectando', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    daso.edit('diametro', '30');
    await daso.session.flushPendingSync();
    daso.session.addCollabObservation('Nota');
    await settle(all);
    master.session.finishSessionAfterSave();
    await settle(all);
    for (const worker of [daso, fito]) {
      assert.equal(worker.state().networkRole, 'none');
      assert.equal(worker.manager.getRole(), 'none', 'sin bucle de reconexión');
      assert.equal(worker.form().diametro, '', 'formulario reiniciado');
      assert.equal(worker.state().observations.length, 0);
      assert.ok(worker.alerts.some((a) => a.title === 'Registro finalizado'));
    }
  } finally {
    teardown(all);
  }
});

test('fin de sesión: si el líder cierra sin guardar, los trabajadores conservan sus datos', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    daso.edit('diametro', '42');
    await master.session.leaveSession();
    await settle(all);
    assert.equal(daso.state().networkRole, 'none');
    assert.equal(daso.form().diametro, '42');
    assert.ok(daso.alerts.some((a) => a.title === 'Sesión finalizada'));
  } finally {
    teardown(all);
  }
});

test('siguiente árbol: el líder vacía los formularios del equipo y mantiene la sesión', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    daso.edit('diametro', '30');
    await daso.session.flushPendingSync();
    await settle(all);
    master.session.startNextTree();
    await settle(all);
    assert.equal(daso.form().diametro, '');
    assert.equal(daso.state().sessionActive, true);
    assert.equal(daso.state().specializedRole, 'dasometrico');
  } finally {
    teardown(all);
  }
});

test('quitar a un integrante desconectado obliga a reasignar sus pantallas', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    daso.manager.stopSession();
    daso.state().resetSession();
    await settle(all);
    const peer = master.state().peers.find((p) => p.name === 'Daso');
    assert.equal(peer.isConnected, false);
    assert.equal(master.session.removePeerFromSession(peer.id), true);
    assert.equal(master.state().rolesAssigned, false);
    assert.equal(master.state().roleLocks['step-2'], undefined);
  } finally {
    teardown(all);
  }
});

test('QR: solo acepta IPv4 y puerto válidos', () => {
  const { createNetwork, createDevice } = require('./collab-harness.cjs');
  const device = createDevice(createNetwork(), { name: 'X' });
  const { parseSessionQr } = device.session;
  assert.deepEqual(parseSessionQr('{"ip":"192.168.43.1","port":8888,"leader":"Ana"}'), { ip: '192.168.43.1', port: 8888, leader: 'Ana' });
  assert.equal(parseSessionQr('{"ip":"192.168.43.1"}'), null);
  assert.equal(parseSessionQr('{"ip":"999.1.1.1","port":8888}'), null);
  assert.equal(parseSessionQr('https://arbolec.unl.edu.ec/tree/123'), null);
  assert.equal(parseSessionQr('{"ip":"10.0.0.1","port":70000}'), null);
});

test('pipeline: abrir un árbol de la cola no borra el árbol nuevo que el líder estaba llenando', async () => {
  const team = await assignedTeam({ pipeline: true });
  const { master, all } = team;
  try {
    const queued = await pushCompleteGeoTree(master, { nombreComun: 'En cola' });
    master.edit('nombreComun', 'Borrador del líder');
    master.edit('sitio', 'Sitio en curso');

    await master.session.selectQueueItem(queued.queueId);
    assert.equal(master.form().nombreComun, 'En cola');
    await master.session.releaseActiveQueueItem();
    assert.equal(master.form().nombreComun, 'Borrador del líder', 'se restaura el borrador');
    assert.equal(master.form().sitio, 'Sitio en curso');

    // También al guardar el lote con ese árbol abierto.
    await master.session.selectQueueItem(queued.queueId);
    await master.session.runBatchSave(async () => {});
    assert.equal(master.form().nombreComun, 'Borrador del líder');
  } finally {
    teardown(all);
  }
});

test('mensajes: se aplican en orden aunque el primero traiga una foto que tarda en escribirse', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    master.addPhoto('LENTA.jpg', 'X'.repeat(200000));
    master.edit('sitio', 'A');
    await master.session.flushPendingSync();
    master.edit('sitio', 'B');
    await master.session.flushPendingSync();
    await settle(all, 60);
    assert.equal(daso.form().sitio, 'B');
    assert.equal(daso.form().photoUris.length, 1);
  } finally {
    teardown(all);
  }
});

test('compatibilidad: un dispositivo antiguo sin deviceId se reconoce por su nombre al reconectar', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  try {
    const before = master.state().peers.map((p) => p.name);
    // Simula un RECONNECT de la app anterior (sin deviceId) con el mismo nombre.
    await master.session.whenIncomingProcessed();
    master.manager.onMessageReceived({ type: 'RECONNECT', senderName: 'Daso', senderId: '10.0.0.99:1' });
    await settle(all);
    assert.deepEqual(master.state().peers.map((p) => p.name), before, 'no se duplica');
    assert.equal(master.state().peers.find((p) => p.name === 'Daso').id, '10.0.0.99:1');
    assert.equal(master.state().peers.find((p) => p.name === 'Daso').specializedRole, 'dasometrico');
  } finally {
    teardown(all);
  }
});

test('robustez: mensajes malformados no rompen la sesión ni frenan los siguientes', async () => {
  const team = await assignedTeam({ pipeline: true });
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    const item = await pushCompleteGeoTree(master);
    await settle(all);
    const deliver = (msg) => daso.manager.onMessageReceived(msg);
    const garbage = [
      { type: 'STATE_UPDATE', data: null, senderName: 'Líder' },
      { type: 'STATE_UPDATE', data: 'texto', senderName: 'Líder' },
      { type: 'STATE_UPDATE', data: { lat: '-1' } },                       // sin remitente
      { type: 'QUEUE_UPDATE', data: { queueId: item.queueId } },           // sin delta
      { type: 'QUEUE_UPDATE', data: { formDelta: { diametro: '9' } }, senderName: 'Fito' },
      { type: 'QUEUE_SECTION_DONE', data: { queueId: item.queueId, role: 'hacker' } },
      { type: 'QUEUE_PUSH', data: { item: { form: {} } } },               // sin queueId
      { type: 'QUEUE_PUSH', data: { item: { queueId: 3, form: {} } } },   // queueId no textual
      { type: 'QUEUE_PUSH', data: { item: { queueId: 'x', form: { photoUris: 'no-es-lista' }, completedSections: { georreferencial: true, dasometrico: false, fitosanitario: false }, stage: 'queued' } } },
      { type: 'OBS_SYNC', data: { observations: [null, 1, 'x', { id: 5 }, { id: 'ok', text: 'válida', timestamp: 1, author: 'L' }] } },
      { type: 'ROLE_ASSIGNMENT', data: { peers: 'no' } },
      { type: 'PEER_LIST', data: { peers: null } },
      { type: 'BATCH_SAVE', data: { savedQueueIds: 'no' } },
      { type: 'JOIN_ACK', data: { treeQueue: [null, 5, { queueId: 3 }], removedQueueIds: 'x', roundId: 7, observations: 'no', roleLocks: 'x' } },
      { type: 'DESCONOCIDO', data: {} },
      null,
      {},
    ];
    garbage.forEach(deliver);
    await settle(all);
    assert.equal(daso.state().sessionActive, true);
    assert.equal(daso.state().specializedRole, 'dasometrico');
    assert.equal(daso.state().rolesAssigned, true, 'unos candados inválidos no borran los roles');
    assert.ok(daso.state().roleLocks['step-2']);
    assert.ok(daso.state().treeQueue.some((i) => i.queueId === item.queueId), 'la cola sigue intacta');
    assert.ok(daso.state().treeQueue.every((i) => typeof i.queueId === 'string'), 'sin árboles basura');
    assert.notEqual(daso.form().lat, '-1');
    assert.deepEqual(daso.utils.visibleObservations(daso.state().observations).map((o) => o.text), ['válida']);
    const odd = daso.state().treeQueue.find((i) => i.queueId === 'x');
    assert.deepEqual(odd.form.photoUris, [], 'una lista de fotos inválida queda vacía');

    // Después de la basura, un mensaje válido se sigue procesando.
    master.session.addCollabObservation('después');
    await settle(all);
    assert.ok(daso.state().observations.some((o) => o.text === 'después'));
  } finally {
    teardown(all);
  }
});

// ---- Reconexión: lo que pasó mientras un teléfono no tenía red --------------------------------------

/** Corta solo la conexión de un trabajador (p. ej. abrió la cámara); reintenta en ~1 s. */
const cutWorker = (device) => device.manager.client.destroy();

test('siguiente árbol: lo que llega tarde o sin red del árbol guardado no ensucia el siguiente', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    // 1) Un envío ya en camino cuando el líder guarda y pasa al siguiente árbol.
    daso.edit('diametro', '55');
    await daso.session.flushPendingSync();
    master.session.startNextTree();
    master.session.collabForm$.set(master.session.createEmptyCollabForm());
    await settle(all);
    assert.equal(master.form().diametro, '', 'el líder descarta el envío tardío');
    assert.equal(fito.form().diametro, '', 'y también quien lo recibe reenviado');

    // 2) Un trabajador sin red mientras el líder guarda y empieza otro árbol.
    cutWorker(daso);
    await settle(all);
    daso.edit('diametro', '99');
    await daso.session.flushPendingSync();
    master.session.startNextTree();
    master.edit('sitio', 'Árbol nuevo');
    await master.session.flushPendingSync();
    await wait(1300);
    await settle(all, 60);
    assert.equal(daso.state().isConnected, true);
    assert.equal(master.form().diametro, '', 'lo escrito sin red para el árbol guardado no pasa al nuevo');
    assert.equal(daso.form().diametro, '');
    assert.equal(daso.form().sitio, 'Árbol nuevo');
    assert.ok(daso.alerts.some((a) => a.title === 'El líder pasó al siguiente árbol'));

    // 3) Lo que escribe después sí llega.
    daso.edit('diametro', '31');
    await daso.session.flushPendingSync();
    await settle(all);
    assert.equal(master.form().diametro, '31');
    assert.equal(fito.form().diametro, '31');
  } finally {
    teardown(all);
  }
});

test('reconexión: las observaciones escritas sin red llegan al volver', async () => {
  const team = await assignedTeam();
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    cutWorker(daso);
    await settle(all);
    daso.session.addCollabObservation('Escrita sin red');
    await wait(1300);
    await settle(all, 60);
    assert.equal(daso.state().isConnected, true);
    for (const device of [master, fito]) {
      assert.ok(device.state().observations.some((o) => o.text === 'Escrita sin red'), device.name);
    }
  } finally {
    teardown(all);
  }
});

test('reconexión en cola: lo hecho sin red en otros árboles llega al líder al volver', async () => {
  const team = await assignedTeam({ pipeline: true });
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    const first = await pushCompleteGeoTree(master, { nombreComun: 'Uno' });
    const second = await pushCompleteGeoTree(master, { nombreComun: 'Dos' });
    await settle(all);
    const onMaster = (id) => master.state().treeQueue.find((i) => i.queueId === id);
    assert.equal(daso.state().activeQueueId, first.queueId);
    assert.ok(onMaster(first.queueId).activeEditors.includes('Daso'));

    cutWorker(daso);
    await settle(all);
    assert.ok(!onMaster(first.queueId).activeEditors.includes('Daso'), 'quien se desconecta deja de figurar editando');

    // Sin red: termina el primero (pasa solo al segundo) y avanza en el segundo.
    fill(daso, DASO_FIELDS);
    await daso.session.completeMySection();
    assert.equal(daso.state().activeQueueId, second.queueId);
    daso.edit('diametro', '44');
    await daso.session.flushPendingSync();
    assert.equal(onMaster(first.queueId).completedSections.dasometrico, false);

    await wait(1300);
    await settle(all, 60);
    assert.equal(daso.state().isConnected, true);
    assert.equal(onMaster(first.queueId).completedSections.dasometrico, true, 'la sección terminada sin red llega');
    assert.equal(onMaster(first.queueId).form.diametro, '30', 'con sus datos');
    assert.equal(onMaster(second.queueId).form.diametro, '44', 'y lo del árbol abierto');
    assert.equal(onMaster(second.queueId).form.nombreComun, 'Dos');
    assert.ok(onMaster(second.queueId).activeEditors.includes('Daso'), 'vuelve a figurar editando');
    const firstOnFito = fito.state().treeQueue.find((i) => i.queueId === first.queueId);
    assert.equal(firstOnFito.completedSections.dasometrico, true);
    assert.equal(firstOnFito.form.diametro, '30');
    assert.equal(daso.state().activeQueueId, second.queueId);
    assert.equal(daso.form().diametro, '44');
    assert.equal(daso.form().nombreComun, 'Dos');
  } finally {
    teardown(all);
  }
});

test('reconexión en cola: una foto que el líder agregó sin mí no se pierde al volver', async () => {
  const team = await assignedTeam({ pipeline: true });
  const { master, all } = team;
  const [daso] = team.workers;
  try {
    const item = await pushCompleteGeoTree(master);
    await settle(all);
    assert.equal(daso.state().activeQueueId, item.queueId);
    cutWorker(daso);
    await settle(all);

    // Sin Daso: el líder abre el árbol y agrega una sexta foto. Daso, sin red, sigue con su sección.
    await master.session.selectQueueItem(item.queueId);
    master.addPhoto('EXTRA.jpg', 'RVhUUkE=');
    await master.session.flushPendingSync();
    await master.session.releaseActiveQueueItem();
    daso.edit('diametro', '33');
    await daso.session.flushPendingSync();

    await wait(1300);
    await settle(all, 60);
    assert.equal(daso.state().isConnected, true);
    const onMaster = master.state().treeQueue.find((i) => i.queueId === item.queueId);
    assert.equal(onMaster.form.photoUris.length, 6, 'la lista vieja del trabajador no borra la foto nueva');
    assert.equal(onMaster.form.diametro, '33');
    assert.equal(daso.form().photoUris.length, 6);
    assert.ok(daso.form().photoUris.some((uri) => uri.endsWith('/EXTRA.jpg')));
    assert.equal(daso.fs.files.get(`${daso.fs.api.cacheDirectory}EXTRA.jpg`), 'RVhUUkE=');
  } finally {
    teardown(all);
  }
});

test('reconexión en cola: lo que el líder guardó sin mí desaparece y las fotos nuevas llegan como datos', async () => {
  const team = await assignedTeam({ pipeline: true });
  const { master, all } = team;
  const [daso, fito] = team.workers;
  try {
    const first = await pushCompleteGeoTree(master, { nombreComun: 'Uno' });
    const kept = await pushCompleteGeoTree(master, { nombreComun: 'Se queda' });
    await settle(all);
    assert.equal(daso.state().activeQueueId, first.queueId);
    fito.session.addCollabObservation('Para el uno');
    await settle(all);
    assert.ok(daso.state().observations.some((o) => o.text === 'Para el uno'));

    cutWorker(daso);
    await settle(all);
    const acks = [];
    const sendToClient = master.manager.sendToClient.bind(master.manager);
    master.manager.sendToClient = (id, msg) => { acks.push(JSON.parse(JSON.stringify(msg))); return sendToClient(id, msg); };

    const result = await master.session.runBatchSave(async (form) => {
      if (form.nombreComun === 'Se queda') throw new Error('falla de guardado');
    });
    assert.equal(result.failed, 1);
    const late = await pushCompleteGeoTree(master, { nombreComun: 'Nuevo' });
    await settle(all);

    await wait(1300);
    await settle(all, 60);
    assert.equal(daso.state().isConnected, true);
    const ids = daso.state().treeQueue.map((i) => i.queueId);
    assert.ok(!ids.includes(first.queueId), 'el árbol guardado sin mí sale de mi cola');
    assert.ok(ids.includes(kept.queueId));
    assert.ok(ids.includes(late.queueId), 'el árbol encolado sin mí llega con el ACK');
    assert.ok(daso.alerts.some((a) => a.title === 'Árbol ya guardado'));
    assert.equal(daso.state().activeQueueId, kept.queueId, 'abre solo el siguiente pendiente');

    for (const id of [kept.queueId, late.queueId]) {
      const photoUris = daso.state().treeQueue.find((i) => i.queueId === id).form.photoUris;
      assert.equal(photoUris.length, 5);
      for (const uri of photoUris) {
        assert.ok(uri.startsWith(daso.fs.api.cacheDirectory), `foto resuelta en caché: ${uri}`);
        assert.ok(daso.fs.files.has(uri));
      }
    }
    const ack = acks.find((m) => m.type === 'JOIN_ACK');
    const wireOf = (id) => ack.data.treeQueue.find((i) => i.queueId === id).form.photoUris;
    assert.ok(wireOf(kept.queueId).every((uri) => !uri.startsWith('data:')), 'lo que ya tenía viaja como ruta');
    assert.ok(wireOf(late.queueId).every((uri) => uri.startsWith('data:')), 'lo que no tenía viaja como datos');
    assert.ok(ack.data.removedQueueIds.includes(first.queueId));

    // La observación del árbol guardado no revive al volver a difundir la bitácora.
    daso.session.addCollabObservation('Nueva');
    await settle(all);
    const visible = master.utils.visibleObservations(master.state().observations).map((o) => o.text);
    assert.ok(visible.includes('Nueva'));
    assert.ok(!visible.includes('Para el uno'));
  } finally {
    teardown(all);
  }
});
