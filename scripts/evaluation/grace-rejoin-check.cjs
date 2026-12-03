'use strict';
/**
 * Verificación aislada (código real de collabSession/CollabManager): qué ocurre con lo que un
 * colaborador escribe sin red cuando el corte supera WORKER_GRACE_MS (90 s).
 *
 * Defecto observado en el commit 5b10da7 (evaluación del OE2): la app cerraba la sesión del
 * colaborador y conservaba su formulario, pero al volver a unirse el JOIN_ACK del líder sobrescribía
 * la sección propia (rolesAssigned=false tras resetSession) y el valor escrito sin red se perdía en
 * ambos teléfonos. Con cortes menores a la gracia, la reconexión automática sí entregaba esos cambios.
 *
 * Corregido: collabSession recuerda la sección propia y el árbol (`roundId`) al cerrarse sin red y
 * trata la reunión con el mismo líder como una reconexión. Esperado ahora: "daso.diametro = 33" y
 * "líder.diametro = 33" tras volver a unirse. Prueba automatizada: collab-grace-rejoin.test.cjs.
 *
 * Uso: node scripts/evaluation/grace-rejoin-check.cjs
 */
const path = require('node:path');
const { mock } = require('node:test');
const OPT = path.join(__dirname, '..', 'optimization');
const { createNetwork, createDevice, settle, teardown, peerIdOf } = require(path.join(OPT, 'collab-harness.cjs'));
async function advance(all, ms, step = 250) { for (let e = 0; e < ms; e += step) { mock.timers.tick(Math.min(step, ms - e)); await settle(all, 4); } await settle(all, 8); }
(async () => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.parse('2026-11-12T09:00:00Z') });
  const network = createNetwork({ chunkSize: 1500 });
  const link = { offline: false };
  const tcpFor = (gated) => ({ createServer: network.tcp.createServer, createConnection: (o, cb) => network.tcp.createConnection(gated && link.offline ? { port: -1 } : o, cb) });
  const master = createDevice({ ...network, tcp: tcpFor(false) }, { name: 'Líder', deviceId: 'dev-master' });
  master.session.startMasterSession('10.0.0.1');
  const daso = createDevice({ ...network, tcp: tcpFor(true) }, { name: 'Daso', deviceId: 'dev-daso' });
  const fito = createDevice({ ...network, tcp: tcpFor(false) }, { name: 'Fito', deviceId: 'dev-fito' });
  const all = [master, daso, fito];
  await advance(all, 300);
  for (const w of [daso, fito]) { await w.session.joinSession({ ip: '10.0.0.1', port: master.manager.getActivePort() }); await advance(all, 500); }
  master.session.assignRoles({ dasometrico: peerIdOf(master, 'Daso'), fitosanitario: peerIdOf(master, 'Fito') }, false);
  await advance(all, 800);
  daso.edit('alturaTotal', '11'); await advance(all, 2000);
  console.log('antes del corte: líder.alturaTotal =', master.form().alturaTotal);
  link.offline = true; daso.manager.client?.destroy();
  await advance(all, 1000);
  daso.edit('diametro', '33'); // sin red
  await advance(all, 100000); // > 90 s de gracia
  console.log('tras 101 s sin red: daso.sessionActive =', daso.state().sessionActive, 'rolesAssigned =', daso.state().rolesAssigned, 'daso.diametro =', daso.form().diametro);
  console.log('alertas daso:', daso.alerts.map((a) => a.title));
  console.log('peers en el líder:', master.state().peers.map((p) => `${p.name}:${p.specializedRole}:${p.isConnected}`));
  link.offline = false;
  await advance(all, 15000);
  daso.session.adoptFormForSession(daso.form());
  await daso.session.joinSession({ ip: '10.0.0.1', port: master.manager.getActivePort() });
  await advance(all, 5000);
  console.log('tras volver a unirse: daso.role =', daso.state().specializedRole, 'rolesAssigned =', daso.state().rolesAssigned, 'connected =', daso.state().isConnected);
  console.log('daso.form: diametro =', daso.form().diametro, 'alturaTotal =', daso.form().alturaTotal);
  console.log('líder.form: diametro =', master.form().diametro, 'alturaTotal =', master.form().alturaTotal);
  console.log('peers en el líder:', master.state().peers.map((p) => `${p.name}:${p.specializedRole}:${p.isConnected}`));
  daso.edit('copaNS', '7'); await advance(all, 3000);
  console.log('edición nueva tras unirse: líder.copaNS =', master.form().copaNS, '| líder.diametro =', master.form().diametro);
  teardown(all); mock.timers.reset();
})().catch((e) => { console.error(e); process.exit(1); });
