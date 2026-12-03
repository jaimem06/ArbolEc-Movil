'use strict';
/**
 * Reunión tras el cierre por gracia (WORKER_GRACE_MS): si un colaborador pasa más de 90 s sin el
 * líder, la app cierra su sesión y conserva el formulario. Al volver a escanear el QR, el JOIN_ACK
 * debe tratarse como una reconexión: lo escrito sin red se conserva, se reenvía al líder y este
 * solo acepta los campos del rol de ese colaborador (`grace-rejoin-check.cjs` lo reproduce a mano).
 * Reloj simulado: la gracia dura 90 s y la reconexión automática reintenta con espera creciente.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createNetwork, createDevice, settle, teardown, peerIdOf, fill, GEO_FIELDS } = require('./collab-harness.cjs');

const GRACE_MS = 90000;

async function advance(t, all, ms, step = 250) {
  for (let elapsed = 0; elapsed < ms; elapsed += step) {
    t.mock.timers.tick(Math.min(step, ms - elapsed));
    await settle(all, 4);
  }
  await settle(all, 8);
}

/** Líder + Daso + Fito con roles; la red de Daso se puede cortar con `link.offline`. */
async function teamWithCut(t, { pipeline = false } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.parse('2026-11-12T09:00:00Z') });
  const network = createNetwork({ chunkSize: 1500 });
  const link = { offline: false };
  const tcpFor = (gated) => ({
    createServer: network.tcp.createServer,
    createConnection: (opts, cb) => network.tcp.createConnection(gated && link.offline ? { port: -1 } : opts, cb),
  });
  const master = createDevice({ ...network, tcp: tcpFor(false) }, { name: 'Líder', deviceId: 'dev-master' });
  master.session.startMasterSession('10.0.0.1');
  const daso = createDevice({ ...network, tcp: tcpFor(true) }, { name: 'Daso', deviceId: 'dev-daso' });
  const fito = createDevice({ ...network, tcp: tcpFor(false) }, { name: 'Fito', deviceId: 'dev-fito' });
  const all = [master, daso, fito];
  await advance(t, all, 300);
  const leader = () => ({ ip: '10.0.0.1', port: master.manager.getActivePort() });
  for (const worker of [daso, fito]) {
    await worker.session.joinSession(leader());
    await advance(t, all, 500);
  }
  assert.equal(master.session.assignRoles({ dasometrico: peerIdOf(master, 'Daso'), fitosanitario: peerIdOf(master, 'Fito') }, pipeline), null);
  await advance(t, all, 800);

  if (!pipeline) {
    master.edit('sitio', 'Parque');
    daso.edit('alturaTotal', '11');
    fito.edit('fitosanitario.raiz', 'Regular');
    await advance(t, all, 2000);
    assert.equal(master.form().alturaTotal, '11');
  }

  const cutDaso = () => { link.offline = true; daso.manager.client?.destroy(); };
  const restoreDaso = () => { link.offline = false; };
  /** Deja vencer la gracia: la app cierra la sesión de Daso y conserva su formulario. */
  const waitGrace = async () => {
    await advance(t, all, GRACE_MS + 11000);
    assert.equal(daso.state().sessionActive, false, 'la sesión se cerró por gracia');
    assert.equal(daso.state().rolesAssigned, false);
    assert.equal(daso.alerts.at(-1)?.title, 'Conexión perdida');
  };
  /** Vuelve a escanear el QR del líder con el formulario que tenía la pantalla. */
  const rejoin = async (form = daso.form()) => {
    daso.session.adoptFormForSession(form);
    await daso.session.joinSession(leader());
    await advance(t, all, 5000);
    assert.equal(daso.state().isConnected, true);
  };
  return { network, link, master, daso, fito, all, leader, cutDaso, restoreDaso, waitGrace, rejoin };
}

test('reunión tras la gracia: conserva lo escrito sin red, lo reenvía y el líder solo acepta su sección', async (t) => {
  const team = await teamWithCut(t);
  const { master, daso, fito, all } = team;
  try {
    team.cutDaso();
    await advance(t, all, 1000);
    daso.edit('diametro', '33');       // su sección, sin red
    daso.edit('sitio', 'Intruso');     // sección del líder: no es suya
    await team.waitGrace();
    assert.equal(daso.form().diametro, '33', 'el cierre conserva el formulario');

    team.restoreDaso();
    await advance(t, all, 15000);
    await team.rejoin();

    assert.equal(daso.state().specializedRole, 'dasometrico');
    assert.equal(daso.state().rolesAssigned, true);
    assert.equal(daso.form().diametro, '33', 'el JOIN_ACK no pisa lo escrito sin red');
    assert.equal(daso.form().alturaTotal, '11');
    assert.equal(master.form().diametro, '33', 'la sección completa se reenvía al líder');
    assert.equal(master.form().sitio, 'Parque', 'el líder solo acepta los campos del rol del colaborador');
    assert.equal(daso.form().sitio, 'Parque', 'en los campos ajenos manda el líder');
    assert.equal(fito.form().fitosanitario.raiz, 'Regular', 'el otro colaborador no se ve afectado');
    assert.equal(master.form().fitosanitario.raiz, 'Regular');
    assert.equal(master.state().peers.filter((p) => p.name === 'Daso').length, 1, 'sin duplicar al integrante');
    assert.ok(!daso.alerts.some((a) => a.title === 'El líder pasó al siguiente árbol'), 'el árbol seguía abierto');

    daso.edit('copaNS', '7');
    await advance(t, all, 3000);
    assert.equal(master.form().copaNS, '7', 'la sesión sigue sincronizando');
    assert.equal(master.form().diametro, '33');
  } finally {
    teardown(all);
  }
});

test('reunión tras la gracia: si el líder ya pasó al siguiente árbol, lo escrito sin red no lo ensucia', async (t) => {
  const team = await teamWithCut(t);
  const { master, daso, all } = team;
  try {
    team.cutDaso();
    await advance(t, all, 1000);
    daso.edit('diametro', '33');
    await team.waitGrace();

    // El líder guardó el árbol y empezó otro mientras Daso no tenía red.
    master.session.startNextTree();
    master.session.applyRemoteChange(() => master.session.collabForm$.set(master.session.createEmptyCollabForm()));
    await advance(t, all, 2000);

    team.restoreDaso();
    await advance(t, all, 15000);
    await team.rejoin();

    assert.equal(master.form().diametro, '', 'el árbol nuevo del líder no recibe datos del anterior');
    assert.equal(daso.form().diametro, '', 'el formulario pasa al árbol actual');
    assert.equal(daso.form().alturaTotal, '');
    assert.ok(daso.alerts.some((a) => a.title === 'El líder pasó al siguiente árbol'), 'se avisa que lo pendiente no se incluyó');
  } finally {
    teardown(all);
  }
});

test('reunión tras la gracia con un formulario nuevo: un campo vacío no borra lo que el líder ya tenía', async (t) => {
  const team = await teamWithCut(t);
  const { master, daso, all } = team;
  try {
    team.cutDaso();
    await advance(t, all, 1000);
    daso.edit('diametro', '33');
    await team.waitGrace();

    team.restoreDaso();
    await advance(t, all, 15000);
    // Volvió a entrar a Registrar árbol: otra pantalla, formulario vacío (CollabProvider).
    await team.rejoin(daso.session.createEmptyCollabForm());

    assert.equal(master.form().alturaTotal, '11', 'la altura enviada antes del corte no se borra con un campo vacío');
    assert.equal(daso.form().alturaTotal, '11', 'el colaborador recupera su sección del líder');
    assert.equal(master.form().diametro, '', 'lo que quedó en el formulario abandonado no se inventa');
  } finally {
    teardown(all);
  }
});

test('salir sin red y volver a unirse al mismo líder también conserva la sección propia', async (t) => {
  const team = await teamWithCut(t);
  const { master, daso, all } = team;
  try {
    team.cutDaso();
    await advance(t, all, 1000);
    daso.edit('diametro', '33');
    await advance(t, all, 2000);                 // dentro de la gracia
    await daso.session.leaveSession();           // el usuario toca "Salir" estando sin red
    assert.equal(daso.state().sessionActive, false);
    assert.equal(daso.form().diametro, '33', 'salir conserva los datos');

    team.restoreDaso();
    await advance(t, all, 5000);
    await team.rejoin();
    assert.equal(daso.form().diametro, '33');
    assert.equal(master.form().diametro, '33');
  } finally {
    teardown(all);
  }
});

test('pipeline: tras la gracia el árbol abierto se retoma y lo editado sin red llega a la cola del líder', async (t) => {
  const team = await teamWithCut(t, { pipeline: true });
  const { master, daso, all } = team;
  try {
    fill(master, GEO_FIELDS);
    for (let i = 1; i <= 5; i++) master.addPhoto(`P_${i}.jpg`, Buffer.from(`foto ${i}`).toString('base64'));
    const item = await master.session.pushTreeToQueue(master.form());
    master.session.applyRemoteChange(() => master.session.collabForm$.set(master.session.createEmptyCollabForm()));
    await advance(t, all, 2000);
    assert.equal(daso.state().activeQueueId, item.queueId, 'Daso abre el árbol de la cola');
    daso.edit('alturaTotal', '11');
    await advance(t, all, 2000);
    assert.equal(master.state().treeQueue[0].form.alturaTotal, '11');

    team.cutDaso();
    await advance(t, all, 1000);
    daso.edit('diametro', '33');
    await team.waitGrace();
    assert.equal(daso.state().activeQueueId, null, 'el cierre suelta la cola');
    assert.equal(daso.form().diametro, '33');

    team.restoreDaso();
    await advance(t, all, 15000);
    await team.rejoin();

    assert.equal(daso.state().activeQueueId, item.queueId, 'retoma el árbol que tenía abierto');
    assert.equal(daso.form().diametro, '33');
    assert.equal(daso.form().alturaTotal, '11');
    const onMaster = master.state().treeQueue.find((i) => i.queueId === item.queueId);
    assert.equal(onMaster.form.diametro, '33', 'lo editado sin red llega a la cola del líder');
    assert.equal(onMaster.form.alturaTotal, '11');
    assert.equal(onMaster.form.sitio, GEO_FIELDS.sitio, 'la sección del líder no se toca');
    assert.ok(onMaster.activeEditors.includes('Daso'), 'vuelve a figurar editando');
  } finally {
    teardown(all);
  }
});

test('unirse por primera vez (sin cierre previo) sigue tomando el formulario del líder', async (t) => {
  const team = await teamWithCut(t);
  const { master, all, network, leader } = team;
  try {
    // Un teléfono nuevo con datos propios de otro registro: el JOIN_ACK los reemplaza por el árbol en curso.
    const nuevo = createDevice(network, { name: 'Nuevo', deviceId: 'dev-nuevo' });
    all.push(nuevo);
    nuevo.edit('diametro', '99');
    await nuevo.session.joinSession(leader());
    await advance(t, all, 3000);
    assert.equal(nuevo.state().isConnected, true);
    assert.equal(nuevo.form().diametro, '', 'sin sección propia pendiente no hay nada que conservar');
    assert.equal(nuevo.form().sitio, 'Parque');
    assert.equal(master.form().diametro, '', 'un recién llegado sin rol no escribe en el formulario del líder');
  } finally {
    teardown(all);
  }
});
