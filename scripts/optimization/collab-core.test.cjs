'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const crypto = require('node:crypto');
const { loadTypescript } = require('./load-typescript.cjs');
const { createNetwork, settle } = require('./collab-harness.cjs');

const MANAGER_PATH = process.env.COLLAB_MANAGER_PATH || 'src/modules/collab/CollabManager.ts';

function loadManager(tcp = {}) {
  return loadTypescript(MANAGER_PATH, {
    'react-native-tcp-socket': tcp,
    'react-native': { AppState: { addEventListener: () => ({ remove() {} }) } },
  }).default;
}

const consts = loadTypescript('src/modules/collab/collabConstants.ts', {});
const utils = loadTypescript('src/modules/collab/collabUtils.ts', {
  'expo-crypto': { randomUUID: () => crypto.randomUUID() },
  './collabConstants': consts,
});

const frame = (msg) => JSON.stringify(msg) + '###EOM###';

class MockSocket extends EventEmitter {
  constructor() { super(); this.writes = []; this.destroyed = false; }
  write(data) { this.writes.push(data); }
  destroy() { this.destroyed = true; }
}

// ---- Transporte -----------------------------------------------------------------------------

test('transporte: reensambla mensajes partidos y varios mensajes en un mismo trozo', async () => {
  const network = createNetwork({ chunkSize: 7 });
  const master = loadManager(network.tcp);
  const worker = loadManager(network.tcp);
  const received = [];
  master.setCallbacks((msg) => received.push(msg), () => {});
  worker.setCallbacks(() => {}, () => {});
  master.startMasterSession('10.0.0.1');
  await new Promise((r) => setImmediate(r));
  worker.joinSession('10.0.0.1', master.getActivePort(), false, 'Ana', 'dev-1');
  for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r));
  worker.sendMessage({ type: 'STATE_UPDATE', data: { diametro: '30', texto: 'á'.repeat(40) } });
  worker.sendMessage({ type: 'OBS_SYNC', data: { observations: [] } });
  for (let i = 0; i < 200; i++) await new Promise((r) => setImmediate(r));
  assert.deepEqual(received.map((m) => m.type), ['JOIN', 'STATE_UPDATE', 'OBS_SYNC']);
  assert.equal(received[0].data.deviceId, 'dev-1');
  assert.equal(received[1].data.texto, 'á'.repeat(40));
  master.stopSession();
  worker.stopSession();
});

test('transporte: el líder reenvía al resto todos los mensajes de colaboración, salvo al remitente', () => {
  const manager = loadManager();
  manager.role = 'master';
  const sockets = { a: new MockSocket(), b: new MockSocket() };
  Object.entries(sockets).forEach(([id, socket]) => manager.clients.set(id, socket));
  manager.setCallbacks(() => {}, () => {});
  const relayed = ['STATE_UPDATE', 'OBS_SYNC', 'QUEUE_PUSH', 'QUEUE_UPDATE', 'QUEUE_SECTION_DONE', 'QUEUE_EDIT_START', 'QUEUE_EDIT_END'];
  relayed.forEach((type) => manager.handleIncomingMessage({ type, data: { queueId: 'q1' } }, 'a'));
  ['JOIN', 'HEARTBEAT', 'RECONNECT'].forEach((type) => manager.handleIncomingMessage({ type }, 'a'));
  assert.deepEqual(sockets.a.writes, []);
  assert.deepEqual(sockets.b.writes.map((w) => JSON.parse(w.replace('###EOM###', '')).type), relayed);
});

test('transporte: sendToClient envía solo al destinatario', () => {
  const manager = loadManager();
  manager.role = 'master';
  const sockets = { a: new MockSocket(), b: new MockSocket() };
  Object.entries(sockets).forEach(([id, socket]) => manager.clients.set(id, socket));
  assert.equal(manager.sendToClient('b', { type: 'JOIN_ACK', data: { x: 1 } }), true);
  assert.equal(manager.sendToClient('zz', { type: 'JOIN_ACK' }), false);
  assert.deepEqual(sockets.a.writes, []);
  assert.deepEqual(sockets.b.writes, [frame({ type: 'JOIN_ACK', data: { x: 1 } })]);
});

test('transporte: un cliente caído se cierra de verdad y se avisa una sola vez', () => {
  const manager = loadManager();
  manager.role = 'master';
  const events = [];
  manager.setCallbacks((msg) => events.push(msg), () => {});
  const socket = new MockSocket();
  manager.clients.set('a', socket);
  manager.clientToSenderId.set('a', 'a');
  manager.cleanupClient('a', true);
  manager.cleanupClient('a', true);
  assert.equal(socket.destroyed, true);
  assert.deepEqual(events, [{ type: 'PEER_DISCONNECTED', senderId: 'a' }]);
  assert.equal(manager.clientLastSeen.has('a'), false);
});

test('transporte: un búfer sin fin de mensaje por encima del límite corta la conexión', async () => {
  const network = createNetwork({ chunkSize: 100000 });
  const master = loadManager(network.tcp);
  const worker = loadManager(network.tcp);
  const events = [];
  master.setCallbacks((msg) => events.push(msg.type), () => {});
  worker.setCallbacks(() => {}, () => {});
  master.maxBufferChars = 1000;
  master.startMasterSession('10.0.0.1');
  await new Promise((r) => setImmediate(r));
  worker.joinSession('10.0.0.1', master.getActivePort(), false, 'Ana', 'dev');
  for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
  assert.equal(master.getClientIds().length, 1);
  worker.client.write('x'.repeat(5000));
  for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
  assert.equal(master.getClientIds().length, 0);
  assert.ok(events.includes('PEER_DISCONNECTED'));
  master.stopSession();
  worker.stopSession();
});

test('transporte: reconectar no deja dos sockets y el cierre del viejo no anula al nuevo', async () => {
  const network = createNetwork();
  const master = loadManager(network.tcp);
  const worker = loadManager(network.tcp);
  const status = [];
  master.setCallbacks(() => {}, () => {});
  worker.setCallbacks(() => {}, (connected) => status.push(connected));
  master.startMasterSession('10.0.0.1');
  await new Promise((r) => setImmediate(r));
  worker.joinSession('10.0.0.1', master.getActivePort(), false, 'Ana', 'dev');
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  const first = worker.client;
  worker.joinSession('10.0.0.1', master.getActivePort(), true);
  const second = worker.client;
  for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
  assert.notEqual(first, second);
  assert.equal(first.destroyed, true, 'el socket anterior se destruye');
  assert.equal(worker.client, second, 'el cierre del viejo no deja al trabajador sin conexión');
  assert.equal(worker.reconnectTimer, null, 'ni programa otra reconexión');
  assert.equal(master.getClientIds().length, 1);
  master.stopSession();
  worker.stopSession();
});

test('transporte: el trabajador avisa la desconexión y deja de reintentar al detener la sesión', async () => {
  const network = createNetwork();
  const master = loadManager(network.tcp);
  const worker = loadManager(network.tcp);
  const status = [];
  master.setCallbacks(() => {}, () => {});
  worker.setCallbacks(() => {}, (connected) => status.push(connected));
  master.startMasterSession('10.0.0.1');
  await new Promise((r) => setImmediate(r));
  worker.joinSession('10.0.0.1', master.getActivePort(), false, 'Ana', 'dev');
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  status.length = 0;
  network.cutAll();
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  assert.deepEqual(status, [false], 'la UI se entera de la desconexión');
  assert.ok(worker.reconnectTimer, 'se programa la reconexión');
  worker.stopSession();
  assert.equal(worker.reconnectTimer, null);
  assert.equal(worker.getRole(), 'none');
  master.stopSession();
});

test('transporte: el cierre ordenado del líder entrega el último mensaje antes de cortar', async () => {
  const network = createNetwork({ chunkSize: 5 });
  const master = loadManager(network.tcp);
  const worker = loadManager(network.tcp);
  const received = [];
  master.setCallbacks(() => {}, () => {});
  worker.setCallbacks((msg) => received.push(msg), () => {});
  master.startMasterSession('10.0.0.1');
  await new Promise((r) => setImmediate(r));
  worker.joinSession('10.0.0.1', master.getActivePort(), false, 'Ana', 'dev');
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  master.endSession({ type: 'FINISH_SESSION', data: { reason: 'saved' } });
  for (let i = 0; i < 100; i++) await new Promise((r) => setImmediate(r));
  assert.deepEqual(received.map((m) => m.type), ['FINISH_SESSION']);
  assert.equal(worker.getRole(), 'none', 'el trabajador se detiene en vez de reconectar');
  assert.equal(master.getRole(), 'none');
});

test('transporte: si el puerto está ocupado prueba el siguiente', async () => {
  const network = createNetwork();
  const first = loadManager(network.tcp);
  const second = loadManager(network.tcp);
  first.setCallbacks(() => {}, () => {});
  second.setCallbacks(() => {}, () => {});
  first.startMasterSession('10.0.0.1');
  await new Promise((r) => setImmediate(r));
  second.startMasterSession('10.0.0.1');
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(second.getActivePort(), 8889);
  first.stopSession();
  second.stopSession();
});

// ---- Utilidades -----------------------------------------------------------------------------

const locks = (assignments) => Object.fromEntries(Object.entries(assignments).map(([step, lockedBy]) => [step, { lockedBy, role: null }]));

test('permisos: los roles salen de los candados, incluidos los heredados', () => {
  const roleLocks = locks({ 'step-0': 'Ana', 'step-1': 'Ana', 'step-2': 'Ana', 'step-3': 'Luis', 'step-4': 'Luis' });
  assert.deepEqual(utils.getOwnedRoles(roleLocks, 'Ana'), ['georreferencial', 'dasometrico']);
  assert.deepEqual(utils.getOwnedRoles(roleLocks, 'Luis'), ['fitosanitario']);
  assert.ok(utils.getAllowedFields(roleLocks, 'Ana').includes('diametro'));
  assert.ok(!utils.getAllowedFields(roleLocks, 'Luis').includes('diametro'));
  assert.deepEqual(utils.getAllowedFields({}, 'X', null), [], 'sin candados ni rol: nada');
  assert.ok(utils.getAllowedFields({}, 'X', 'fitosanitario').includes('riesgos.caida'), 'respaldo por rol declarado');
  assert.deepEqual(utils.getOwnedRoles(roleLocks, ''), [], 'un nombre vacío no es dueño de nada');
});

test('campos: pickFields arma el delta anidado y deepMergeForm no borra los hermanos', () => {
  const form = { diametro: '30', lat: '-3', fitosanitario: { copa: 'Buena', raiz: 'Mala' }, photoUris: ['a'] };
  const delta = utils.pickFields(form, ['diametro', 'fitosanitario.copa', 'photoUris', 'noExiste']);
  assert.deepEqual(delta, { diametro: '30', fitosanitario: { copa: 'Buena' }, photoUris: ['a'] });
  assert.deepEqual(utils.leafPaths(delta).sort(), ['diametro', 'fitosanitario.copa', 'photoUris']);

  const base = { fitosanitario: { copa: '', raiz: 'Mala' }, photoUris: ['x', 'y'], lat: '1' };
  const merged = utils.deepMergeForm(base, { fitosanitario: { copa: 'Buena' }, photoUris: ['z'] });
  assert.deepEqual(merged, { fitosanitario: { copa: 'Buena', raiz: 'Mala' }, photoUris: ['z'], lat: '1' });
  assert.deepEqual(base.fitosanitario, { copa: '', raiz: 'Mala' }, 'inmutable');
});

test('observaciones: gana la versión más reciente y el borrado gana el empate', () => {
  const a = { id: '1', author: 'A', authorRole: null, text: 'v1', timestamp: 10, updatedAt: 10 };
  const edited = { ...a, text: 'v2', updatedAt: 20 };
  const deleted = { ...a, text: '', deleted: true, updatedAt: 20 };
  assert.equal(utils.mergeObservationLists([a], [edited]).list[0].text, 'v2');
  assert.equal(utils.mergeObservationLists([edited], [a]).changed, false, 'una versión vieja no retrocede');
  assert.equal(utils.mergeObservationLists([edited], [deleted]).list[0].deleted, true);
  assert.equal(utils.mergeObservationLists([deleted], [edited]).list[0].deleted, true, 'en ambos sentidos');
  const local = [a];
  assert.equal(utils.mergeObservationLists(local, []).list, local, 'sin cambios: misma referencia');
  const merged = utils.mergeObservationLists([a], [{ ...a, id: '0', timestamp: 5 }, { id: 'malo' }, { ...a, id: 'sin-fecha', timestamp: 'x' }, null]).list;
  assert.deepEqual(merged.map((o) => o.id), ['0', '1'], 'descarta entradas mal formadas y ordena por creación');
  assert.equal(utils.observationsTextFor([{ ...a, queueId: 'q1' }, { ...a, id: '2', text: 'gen' }, { ...deleted, id: '3', queueId: 'q1' }], 'q1'), 'v1, gen');
  assert.equal(utils.appendObservations('Base', 'v1'), 'Base, v1');
  assert.equal(utils.appendObservations('', ''), '');
});

test('nombres: únicos sin distinguir mayúsculas e iniciales legibles', () => {
  assert.equal(utils.makeUniqueName('Ana', ['ana']), 'Ana (2)');
  assert.equal(utils.makeUniqueName('Ana', ['Ana', 'Ana (2)']), 'Ana (3)');
  assert.equal(utils.makeUniqueName('  ', []), 'Colaborador');
  assert.equal(utils.makeUniqueName('Luis', ['Ana']), 'Luis');
  assert.equal(utils.initialsOf('Ana María Pérez (2)'), 'AP');
  assert.equal(utils.initialsOf(''), '?');
});

test('cola: etapas según las secciones terminadas', () => {
  assert.equal(utils.stageFromSections({ georreferencial: false, dasometrico: false, fitosanitario: false }), 'geo_pending');
  assert.equal(utils.stageFromSections({ georreferencial: true, dasometrico: false, fitosanitario: false }), 'queued');
  assert.equal(utils.stageFromSections({ georreferencial: true, dasometrico: true, fitosanitario: false }), 'in_progress');
  assert.equal(utils.stageFromSections({ georreferencial: true, dasometrico: true, fitosanitario: true }), 'completed');
});

test('asignación automática: el rol ausente se hereda (comportamiento conservado)', () => {
  const { roleLocks, updatedPeers, masterNewRole } = utils.autoAssignMissingRoles(
    [{ id: 'p1', name: 'Luis', specializedRole: 'fitosanitario' }], 'm', 'Ana', 'georreferencial');
  assert.equal(masterNewRole, 'georreferencial');
  assert.equal(roleLocks['step-2'].lockedBy, 'Ana', 'el dasométrico ausente pasa al georreferencial');
  assert.equal(roleLocks['step-3'].lockedBy, 'Luis');
  assert.equal(updatedPeers[0].specializedRole, 'fitosanitario');
});

// ---- Fotos -------------------------------------------------------------------------------------

function loadPhotos() {
  const files = new Map();
  const api = {
    cacheDirectory: 'file:///cache/',
    EncodingType: { Base64: 'base64' },
    readAsStringAsync: async (uri) => { if (!files.has(uri)) throw new Error('ENOENT'); return files.get(uri); },
    writeAsStringAsync: async (uri, data) => { files.set(uri, data); },
  };
  return { files, photos: loadTypescript('src/modules/collab/collabPhotos.ts', { 'expo-file-system/legacy': api }) };
}

test('fotos: el nombre que llega de otro teléfono no puede salir de la caché', async () => {
  const { files, photos } = loadPhotos();
  assert.equal(photos.sanitizeFileName('../../files/SQLite/arbolec.db'), 'arbolec.db');
  assert.equal(photos.sanitizeFileName('..\\x.jpg'), 'x.jpg');
  assert.equal(photos.sanitizeFileName('foto con espacios.jpg'), 'foto_con_espacios.jpg');
  const out = await photos.decodeIncomingPhotos(['data:image/jpeg;name=../../../db.sqlite;base64,QUJD'], [], new Set());
  assert.deepEqual(out, ['file:///cache/db.sqlite']);
  assert.deepEqual(Array.from(files.keys()), ['file:///cache/db.sqlite']);
});

test('fotos: nunca quedan datos base64 en el formulario y las rutas ajenas se resuelven por nombre', async () => {
  const { files, photos } = loadPhotos();
  const received = new Set();
  const out = await photos.decodeIncomingPhotos([
    'data:image/jpeg;name=a.jpg;base64,QUFB',
    'data:image/jpeg;base64,',                        // sin datos
    'file:///otro/telefono/b.jpg',                    // ya la tengo local
    'file:///otro/telefono/a.jpg',                    // recibida en este mismo lote
    'file:///otro/telefono/desconocida.jpg',
    42,
  ], ['file:///mio/b.jpg'], received);
  assert.deepEqual(out, ['file:///cache/a.jpg', 'file:///mio/b.jpg', 'file:///cache/a.jpg', 'file:///otro/telefono/desconocida.jpg']);
  assert.equal(files.get('file:///cache/a.jpg'), 'QUFB');
  assert.ok(received.has('file:///cache/a.jpg'));
});

test('fotos: se codifican una vez; con force se reenvían sin marcarlas como compartidas', async () => {
  const { files, photos } = loadPhotos();
  files.set('file:///mio/a.jpg', 'QUFB');
  const shared = new Set();
  const first = await photos.encodePhotosForWire(['file:///mio/a.jpg', 'https://server/x.jpg'], shared);
  assert.equal(first[0], 'data:image/jpg;name=a.jpg;base64,QUFB');
  assert.equal(first[1], 'https://server/x.jpg');
  assert.deepEqual(await photos.encodePhotosForWire(['file:///mio/a.jpg'], shared), ['file:///mio/a.jpg']);
  const forced = new Set();
  assert.ok((await photos.encodePhotosForWire(['file:///mio/a.jpg'], forced, { force: true }))[0].startsWith('data:'));
  assert.equal(forced.size, 0);
  assert.deepEqual(await photos.encodePhotosForWire(['file:///no/existe.jpg'], new Set()), ['file:///no/existe.jpg']);
});

test('fotos: lo que el receptor ya tiene viaja como ruta y el tope de datos se respeta', async () => {
  const { files, photos } = loadPhotos();
  files.set('file:///mio/a.jpg', 'A'.repeat(40));
  files.set('file:///mio/b.jpg', 'B'.repeat(40));
  files.set('file:///mio/c.jpg', 'C'.repeat(40));
  const known = await photos.encodePhotosForWire(['file:///mio/a.jpg', 'file:///mio/b.jpg'], new Set(), {
    force: true, knownNames: new Set(['a.jpg']),
  });
  assert.equal(known[0], 'file:///mio/a.jpg', 'ya la tiene: no se reenvía');
  assert.ok(known[1].startsWith('data:image/jpg;name=b.jpg;'));

  const budget = { chars: 60 };
  const first = await photos.encodePhotosForWire(['file:///mio/a.jpg'], new Set(), { force: true, budget });
  const rest = await photos.encodePhotosForWire(['file:///mio/b.jpg', 'file:///mio/c.jpg'], new Set(), { force: true, budget });
  assert.ok(first[0].startsWith('data:'));
  assert.deepEqual(rest, ['file:///mio/b.jpg', 'file:///mio/c.jpg'], 'sin presupuesto viajan como ruta');
  assert.equal(budget.chars, 20);
});

// ---- Campos obligatorios -----------------------------------------------------------------------

test('obligatorios: por paso y con las mismas reglas que el registro', () => {
  const required = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/requiredFields.ts', {
    './registerService': { MIN_TREE_PHOTOS: 5 },
  });
  const empty = { photoUris: [], fitosanitario: {}, riesgos: {} };
  const steps = new Set(required.getMissingRequiredFields(empty).map((f) => f.step));
  assert.deepEqual(Array.from(steps).sort(), [0, 1, 2, 3, 4]);
  assert.ok(required.getMissingRequiredFields(empty, [2]).every((f) => f.step === 2));
  assert.ok(required.getMissingRequiredFields({ ...empty, bifurcaciones: '0' }, [2]).every((f) => f.keyPath !== 'bifurcaciones'), '0 bifurcaciones es válido');
  assert.ok(required.getMissingRequiredFields({ ...empty, diametro: '1e5' }, [2]).some((f) => f.keyPath === 'diametro'), 'notación científica no es válida');
  assert.ok(required.getMissingRequiredFields({ ...empty, photoUris: ['1', '2', '3', '4'] }, [1]).some((f) => f.keyPath === 'photoUris'));
  assert.equal(required.hasInvalidHeights({ alturaTotal: '5', alturaComercial: '6' }), true);
  assert.equal(required.hasInvalidHeights({ alturaTotal: '6,5', alturaComercial: '6' }), false);
});
