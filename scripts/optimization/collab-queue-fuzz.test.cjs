'use strict';
/**
 * Simulación de campo del modo cola ("En cadena") con el `collabSession.ts` real: varias sesiones
 * aleatorias pero reproducibles (semilla) que mezclan lo que pasa en campo —encolar, editar, completar,
 * cambiar de árbol, fotos, observaciones, cortes de red de un trabajador, guardados de lote con fallos y
 * dobles toques— con un reloj simulado (minutos de trabajo en segundos).
 *
 * Tras cada paso se comprueban invariantes (sin fotos en base64, sin árboles repetidos, el formulario
 * abierto pertenece al árbol abierto) y en puntos de calma, con todos conectados, que los teléfonos
 * converjan. Al final todos terminan sus secciones y el líder guarda: cada árbol encolado debe guardarse
 * una sola vez, completo, con el último valor que escribió el dueño de cada campo y sin datos de otro árbol.
 *
 * Variables: COLLAB_FUZZ_SEEDS (sesiones, por defecto 6), COLLAB_FUZZ_STEPS (acciones, 70),
 * COLLAB_FUZZ_SEED (primera semilla, 1) y COLLAB_FUZZ_VERBOSE=1 (bitácora de acciones).
 */
const test = require('node:test');
const { mock } = require('node:test');
const assert = require('node:assert/strict');
const { createNetwork, createDevice, settle, teardown, peerIdOf, DASO_FIELDS, FITO_FIELDS } = require('./collab-harness.cjs');

const SEEDS = Number(process.env.COLLAB_FUZZ_SEEDS || 6);
const STEPS = Number(process.env.COLLAB_FUZZ_STEPS || 70);
const FIRST_SEED = Number(process.env.COLLAB_FUZZ_SEED || 1);
const VERBOSE = process.env.COLLAB_FUZZ_VERBOSE === '1';

// ---- utilidades -------------------------------------------------------------------------------

const mulberry32 = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const getPath = (obj, path) => path.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), obj);
const nameOf = (uri) => String(uri).split('/').pop();

const DASO_NUMERIC = ['alturaTotal', 'circunferencia', 'diametro', 'alturaComercial', 'copaNS', 'copaEO', 'inclArbol', 'compInclArbol'];
const DASO_TEXT = Object.keys(DASO_FIELDS).filter((f) => !DASO_NUMERIC.includes(f) && f !== 'bifurcaciones');
const FITO_TEXT = Object.keys(FITO_FIELDS);
const GEO_TEXT = ['sitio', 'referencia_ubicacion', 'ejeVerde', 'emplazamiento', 'familia', 'especie', 'nombreComun', 'colector'];

const geoFor = (k, { incomplete = false } = {}) => {
  const geo = { lat: `-3.99${k}`, lng: `-79.20${k}` };
  GEO_TEXT.forEach((field) => { geo[field] = `T${k}-${field}`; });
  geo.nombreComun = `T${k}-nombre`;
  if (incomplete) geo.ejeVerde = '';
  return geo;
};

// ---- red con cortes por teléfono ----------------------------------------------------------------

async function advance(all, ms, step = 250) {
  for (let elapsed = 0; elapsed < ms; elapsed += step) {
    mock.timers.tick(Math.min(step, ms - elapsed));
    await settle(all, 4);
  }
  await settle(all, 8);
}

async function buildTeam(config) {
  const network = createNetwork({ chunkSize: 1500 });
  const links = new Map();
  const deviceFor = (name, deviceId) => {
    links.set(name, { offline: false });
    const tcp = {
      createServer: network.tcp.createServer,
      // Sin red el teléfono no alcanza al líder: la conexión se rechaza y CollabManager reintenta.
      createConnection: (opts, cb) => network.tcp.createConnection(links.get(name).offline ? { port: -1 } : opts, cb),
    };
    return createDevice({ ...network, tcp }, { name, deviceId });
  };
  const master = deviceFor('Líder', 'dev-master');
  master.session.startMasterSession('10.0.0.1');
  const workers = (config === 'C2' ? ['Solo'] : ['Daso', 'Fito']).map((name) => deviceFor(name, `dev-${name}`));
  const all = [master, ...workers];
  await advance(all, 300);
  for (const worker of workers) {
    await worker.session.joinSession({ ip: '10.0.0.1', port: master.manager.getActivePort() });
    await advance(all, 500);
  }
  const ids = workers.map((w) => peerIdOf(master, w.name));
  const roles = config === 'C2' ? { dasometrico: ids[0], fitosanitario: ids[0] } : { dasometrico: ids[0], fitosanitario: ids[1] };
  assert.equal(master.session.assignRoles(roles, true), null);
  await advance(all, 800);
  const dasoOwner = workers[0];
  const fitoOwner = config === 'C2' ? workers[0] : workers[1];
  return { links, master, workers, all, dasoOwner, fitoOwner };
}

// ---- simulación -------------------------------------------------------------------------------------

async function runSimulation(seed, config) {
  const rng = mulberry32(seed * 7919 + (config === 'C2' ? 1 : 0));
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const int = (min, max) => min + Math.floor(rng() * (max - min + 1));
  const log = [];
  const note = (text) => { log.push(text); if (VERBOSE) console.log(`[s${seed} ${config}] ${text}`); };

  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.parse('2026-10-27T08:00:00Z') });
  const team = await buildTeam(config);
  const { links, master, workers, all, dasoOwner, fitoOwner } = team;

  const trees = []; // { k, queueId, geo, extras: Set }
  const treeOf = (queueId) => trees.find((t) => t.queueId === queueId);
  const lastWrite = new Map(); // `${queueId}|${field}` → último valor escrito por el dueño
  const observations = new Map(); // id → { k, text, deleted, author }
  const saves = []; // { queueId, k, form, isDraft, final }
  const offlineUntil = new Map(); // nombre → instante (ms simulados) en que vuelve la red
  const metrics = { pushes: 0, cuts: 0, batches: 0, failedSaves: 0, doubleBatch: 0, lostExtraPhotos: 0, checkpoints: 0 };
  let counter = 0;
  let failNext = null;

  const fail = (message) => {
    const tail = log.slice(-25).join('\n  ');
    throw new Error(`[semilla ${seed}, ${config}] ${message}\nÚltimas acciones:\n  ${tail}\nReproducir: COLLAB_FUZZ_SEED=${seed} COLLAB_FUZZ_SEEDS=1 COLLAB_FUZZ_VERBOSE=1`);
  };
  const check = (cond, message) => { if (!cond) fail(message); };

  const ownerRolesOf = (worker) => [worker === dasoOwner ? 'dasometrico' : null, worker === fitoOwner ? 'fitosanitario' : null].filter(Boolean);
  const isOnline = (worker) => !links.get(worker.name).offline;

  const saveTree = (final) => async (form, { isDraft }) => {
    const tree = trees.find((t) => t.geo.nombreComun === form.nombreComun);
    if (failNext && tree && tree.queueId === failNext) {
      failNext = null;
      metrics.failedSaves++;
      throw new Error('falla simulada de SQLite');
    }
    await new Promise((resolve) => setImmediate(resolve));
    saves.push({ queueId: tree?.queueId, k: tree?.k, form: JSON.parse(JSON.stringify(form)), isDraft, final });
  };

  /** Vuelve la red a quien le toque y deja correr el tiempo. */
  const tick = async (ms) => {
    const now = Date.now();
    for (const worker of workers) {
      const until = offlineUntil.get(worker.name);
      if (until !== undefined && now >= until) {
        links.get(worker.name).offline = false;
        offlineUntil.delete(worker.name);
        note(`${worker.name} recupera la red`);
      }
    }
    await advance(all, ms);
  };

  // ---- invariantes en cada paso ----
  const checkInvariants = (where) => {
    for (const device of all) {
      const queue = device.state().treeQueue;
      const ids = queue.map((i) => i.queueId);
      check(new Set(ids).size === ids.length, `${where}: ${device.name} tiene un árbol repetido en la cola`);
      const active = device.state().activeQueueId;
      check(!active || ids.includes(active), `${where}: ${device.name} tiene abierto un árbol que no está en su cola`);
      for (const item of queue) {
        check((item.form.photoUris || []).every((uri) => !String(uri).startsWith('data:')), `${where}: ${device.name} guardó fotos en base64 en la cola`);
      }
      check((device.form().photoUris || []).every((uri) => !String(uri).startsWith('data:')), `${where}: ${device.name} tiene fotos en base64 en el formulario`);
    }
    for (const worker of workers) {
      const active = worker.state().activeQueueId;
      const form = worker.form();
      if (active) {
        const tree = treeOf(active);
        check(form.nombreComun === tree.geo.nombreComun, `${where}: ${worker.name} tiene abierto ${tree.geo.nombreComun} pero el formulario muestra "${form.nombreComun}"`);
      } else {
        check(form.nombreComun === '', `${where}: ${worker.name} sin árbol abierto conserva datos de "${form.nombreComun}"`);
      }
    }
  };

  // ---- contaminación entre árboles en cualquier árbol guardado ----
  const checkNoCrossTree = (save) => {
    const { form, k } = save;
    const tag = `T${k}-`;
    for (const field of DASO_NUMERIC) {
      const value = getPath(form, field);
      if (value) check(Math.floor(Number(value) / 1000) === k, `árbol ${k}: ${field}=${value} pertenece a otro árbol`);
    }
    for (const field of [...DASO_TEXT, ...FITO_TEXT, ...GEO_TEXT]) {
      const value = getPath(form, field);
      if (value) check(String(value).startsWith(tag), `árbol ${k}: ${field}="${value}" pertenece a otro árbol`);
    }
    for (const uri of form.photoUris || []) {
      check(nameOf(uri).startsWith(`T${k}_`), `árbol ${k}: la foto ${nameOf(uri)} es de otro árbol`);
      check(master.fs.files.has(uri), `árbol ${k}: la foto ${uri} no existe en el líder`);
    }
    for (const match of String(form.comentario || '').matchAll(/\bT(\d+)·/g)) {
      check(Number(match[1]) === k, `árbol ${k}: el comentario trae una observación del árbol ${match[1]}`);
    }
    if (!save.isDraft) {
      check(master.required.getMissingRequiredFields(form).length === 0, `árbol ${k}: guardado como completo con obligatorios vacíos`);
    }
  };

  // ---- convergencia con todos conectados ----
  const normalizeForm = (form) => JSON.stringify({ ...form, photoUris: (form.photoUris || []).map(nameOf).sort() });
  const convergence = async (where) => {
    for (const worker of workers) {
      links.get(worker.name).offline = false;
      offlineUntil.delete(worker.name);
    }
    await advance(all, 12000, 500);
    metrics.checkpoints++;
    for (const worker of workers) check(worker.state().isConnected, `${where}: ${worker.name} no logró reconectarse`);
    const masterQueue = master.state().treeQueue;
    const masterIds = masterQueue.map((i) => i.queueId).sort();
    for (const worker of workers) {
      const ids = worker.state().treeQueue.map((i) => i.queueId).sort();
      check(JSON.stringify(ids) === JSON.stringify(masterIds), `${where}: la cola de ${worker.name} (${ids.length}) no coincide con la del líder (${masterIds.length})`);
      for (const item of masterQueue) {
        const mine = worker.state().treeQueue.find((i) => i.queueId === item.queueId);
        const label = treeOf(item.queueId).geo.nombreComun;
        check(JSON.stringify(mine.completedSections) === JSON.stringify(item.completedSections), `${where}: ${worker.name} ve otras secciones terminadas en ${label}`);
        if (normalizeForm(mine.form) !== normalizeForm(item.form)) {
          const a = JSON.parse(normalizeForm(mine.form));
          const b = JSON.parse(normalizeForm(item.form));
          const diff = Object.keys({ ...a, ...b })
            .filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]))
            .map((key) => `${key}: ${worker.name}=${JSON.stringify(a[key])} líder=${JSON.stringify(b[key])}`);
          fail(`${where}: ${worker.name} tiene otros datos de ${label} → ${diff.join(' | ')}`);
        }
      }
    }
    for (const item of masterQueue) {
      const editors = workers.filter((w) => w.state().activeQueueId === item.queueId).map((w) => w.name).sort();
      check(JSON.stringify([...item.activeEditors].sort()) === JSON.stringify(editors), `${where}: el líder muestra editando ${JSON.stringify(item.activeEditors)} en ${treeOf(item.queueId).geo.nombreComun}, pero lo tienen abierto ${JSON.stringify(editors)}`);
    }
    const visible = (device) => JSON.stringify(device.utils.visibleObservations(device.state().observations).map((o) => `${o.id}:${o.text}`).sort());
    for (const worker of workers) check(visible(worker) === visible(master), `${where}: la bitácora de ${worker.name} no coincide con la del líder`);
  };

  // ---- acciones ----
  const actions = {
    async push() {
      if (master.state().treeQueue.length >= 6) return;
      const k = trees.length + 1;
      const incomplete = rng() < 0.15;
      const geo = geoFor(k, { incomplete });
      if (rng() < 0.3) {
        const entry = master.session.addCollabObservation(`T${k}·Líder·${++counter}`);
        observations.set(entry.id, { k, text: entry.text, deleted: false, author: 'Líder' });
      }
      Object.entries(geo).forEach(([field, value]) => master.edit(field, value));
      for (let i = 1; i <= 5; i++) master.addPhoto(`T${k}_g${i}.jpg`, Buffer.from(`T${k} g${i}`).toString('base64'));
      const item = await master.session.pushTreeToQueue(master.form());
      master.session.applyRemoteChange(() => master.session.collabForm$.set(master.session.createEmptyCollabForm()));
      trees.push({ k, queueId: item.queueId, geo, extras: new Set() });
      metrics.pushes++;
      note(`Líder encola T${k}${incomplete ? ' (sin eje verde)' : ''}`);
    },
    async leaderFix() {
      const queue = master.state().treeQueue;
      if (!queue.length || master.state().activeQueueId) return;
      const tree = treeOf(pick(queue).queueId);
      await master.session.selectQueueItem(tree.queueId);
      tree.geo.referencia_ubicacion = `T${tree.k}-ref${++counter}`;
      master.edit('referencia_ubicacion', tree.geo.referencia_ubicacion);
      if (!tree.geo.ejeVerde && rng() < 0.6) {
        tree.geo.ejeVerde = `T${tree.k}-eje`;
        master.edit('ejeVerde', tree.geo.ejeVerde);
      }
      await master.session.flushPendingSync();
      await master.session.releaseActiveQueueItem();
      note(`Líder corrige T${tree.k} (${tree.geo.referencia_ubicacion})`);
    },
    async workerEdit(worker) {
      const active = worker.state().activeQueueId;
      if (!active) return;
      const tree = treeOf(active);
      const roles = ownerRolesOf(worker);
      const role = pick(roles);
      let field;
      let value;
      if (role === 'dasometrico' && rng() < 0.55) {
        field = pick(DASO_NUMERIC);
        value = String(tree.k * 1000 + int(1, 499));
      } else {
        field = pick(role === 'dasometrico' ? DASO_TEXT : FITO_TEXT);
        value = `T${tree.k}-${role === 'dasometrico' ? 'D' : 'F'}${++counter}`;
      }
      worker.edit(field, value);
      lastWrite.set(`${active}|${field}`, value);
      note(`${worker.name} escribe ${field}=${value} en T${tree.k}${isOnline(worker) ? '' : ' (sin red)'}`);
    },
    async workerComplete(worker) {
      const active = worker.state().activeQueueId;
      if (!active) return;
      const result = await worker.session.completeMySection();
      note(`${worker.name} completa su sección de T${treeOf(active).k}${result?.next ? ` y abre T${treeOf(result.next.queueId).k}` : ''}`);
    },
    async workerSwitch(worker) {
      const queue = worker.state().treeQueue;
      if (!queue.length) return;
      const target = pick(queue);
      await worker.session.selectQueueItem(target.queueId);
      note(`${worker.name} abre T${treeOf(target.queueId).k}`);
    },
    async workerPhoto(worker) {
      const active = worker.state().activeQueueId;
      if (!active || worker !== dasoOwner) return;
      const tree = treeOf(active);
      const name = `T${tree.k}_d${++counter}.jpg`;
      worker.addPhoto(name, Buffer.from(name).toString('base64'));
      tree.extras.add(name);
      note(`${worker.name} agrega la foto ${name} a T${tree.k}`);
    },
    async workerObservation(worker) {
      const active = worker.state().activeQueueId;
      const mine = Array.from(observations.entries()).filter(([, o]) => o.author === worker.name && !o.deleted);
      const roll = rng();
      if (active && (roll < 0.6 || !mine.length)) {
        const k = treeOf(active).k;
        const entry = worker.session.addCollabObservation(`T${k}·${worker.name}·${++counter}`);
        observations.set(entry.id, { k, text: entry.text, deleted: false, author: worker.name });
        note(`${worker.name} anota "${entry.text}"`);
      } else if (mine.length && roll < 0.85) {
        const [id, o] = pick(mine);
        o.text = `T${o.k}·${worker.name}·${++counter}·editada`;
        worker.session.editCollabObservation(id, o.text);
        note(`${worker.name} edita su observación de T${o.k}`);
      } else if (mine.length) {
        const [id, o] = pick(mine);
        o.deleted = true;
        worker.session.deleteCollabObservation(id);
        note(`${worker.name} borra su observación de T${o.k}`);
      }
    },
    async cut(worker) {
      if (!isOnline(worker)) return;
      const seconds = int(3, 40);
      links.get(worker.name).offline = true;
      offlineUntil.set(worker.name, Date.now() + seconds * 1000);
      worker.manager.client?.destroy();
      metrics.cuts++;
      note(`${worker.name} pierde la red ${seconds} s`);
    },
    async batch() {
      const queue = master.state().treeQueue;
      if (!queue.length) return;
      if (rng() < 0.2) failNext = pick(queue).queueId;
      metrics.batches++;
      if (rng() < 0.15) {
        metrics.doubleBatch++;
        const [a, b] = await Promise.all([master.session.runBatchSave(saveTree(false)), master.session.runBatchSave(saveTree(false))]);
        check(a === b || JSON.stringify(a) === JSON.stringify(b), 'el doble toque en "Guardar lote" devolvió resultados distintos');
        note(`Líder guarda el lote con doble toque (${a.saved} completos, ${a.drafts} borradores, ${a.failed} fallidos)`);
      } else {
        const r = await master.session.runBatchSave(saveTree(false));
        note(`Líder guarda el lote (${r.saved} completos, ${r.drafts} borradores, ${r.failed} fallidos)`);
      }
      failNext = null;
    },
    async idle() {
      await tick(int(500, 4000));
    },
  };

  const weighted = [
    ['push', 10], ['leaderFix', 4], ['batch', 3], ['idle', 5],
    ['workerEdit', 26], ['workerComplete', 8], ['workerSwitch', 4], ['workerPhoto', 3],
    ['workerObservation', 5], ['cut', 4],
  ];
  const totalWeight = weighted.reduce((sum, [, w]) => sum + w, 0);
  const chooseAction = () => {
    let roll = rng() * totalWeight;
    for (const [name, weight] of weighted) {
      roll -= weight;
      if (roll < 0) return name;
    }
    return 'idle';
  };

  try {
    await actions.push();
    await tick(600);
    for (let step = 1; step <= STEPS; step++) {
      const name = chooseAction();
      if (name.startsWith('worker') || name === 'cut') await actions[name](pick(workers));
      else await actions[name]();
      await tick(int(150, 900));
      checkInvariants(`paso ${step} (${name})`);
      if (step % 20 === 0) await convergence(`punto de calma tras el paso ${step}`);
    }

    // ---- fase final: todos conectados terminan todo y el líder guarda ----
    await convergence('inicio de la fase final');
    for (const tree of trees.filter((t) => master.state().treeQueue.some((i) => i.queueId === t.queueId) && !t.geo.ejeVerde)) {
      await master.session.selectQueueItem(tree.queueId);
      tree.geo.ejeVerde = `T${tree.k}-eje`;
      master.edit('ejeVerde', tree.geo.ejeVerde);
      await master.session.flushPendingSync();
      await master.session.releaseActiveQueueItem();
      await tick(600);
    }
    for (const worker of workers) {
      for (const item of [...worker.state().treeQueue]) {
        const tree = treeOf(item.queueId);
        await worker.session.selectQueueItem(item.queueId);
        const values = {};
        if (worker === dasoOwner) {
          DASO_NUMERIC.forEach((field, i) => { values[field] = String(tree.k * 1000 + 500 + i); });
          values.alturaTotal = String(tree.k * 1000 + 900);
          values.alturaComercial = String(tree.k * 1000 + 100);
          values.bifurcaciones = '2';
          DASO_TEXT.forEach((field) => { values[field] = `T${tree.k}-Dfinal`; });
        }
        if (worker === fitoOwner) FITO_TEXT.forEach((field) => { values[field] = `T${tree.k}-Ffinal`; });
        Object.entries(values).forEach(([field, value]) => {
          worker.edit(field, value);
          lastWrite.set(`${item.queueId}|${field}`, value);
        });
        await worker.session.completeMySection();
        await tick(800);
        if (worker.state().activeQueueId) await worker.session.releaseActiveQueueItem();
        await tick(300);
      }
    }
    await convergence('antes del guardado final');
    const finalQueue = master.state().treeQueue.map((i) => i.queueId);
    const finalResult = await master.session.runBatchSave(saveTree(true));
    await tick(1500);
    note(`Guardado final: ${finalResult.saved} completos, ${finalResult.drafts} borradores, ${finalResult.failed} fallidos`);

    // ---- comprobaciones finales ----
    check(finalResult.failed === 0, 'el guardado final tuvo fallos');
    for (const device of all) {
      check(device.state().treeQueue.length === 0, `${device.name} terminó con árboles en la cola`);
      check(!device.state().activeQueueId, `${device.name} terminó con un árbol abierto`);
    }
    for (const tree of trees) {
      const count = saves.filter((s) => s.queueId === tree.queueId).length;
      check(count === 1, `T${tree.k} se guardó ${count} veces (debe ser exactamente una)`);
    }
    for (const save of saves) checkNoCrossTree(save);

    for (const save of saves.filter((s) => s.final)) {
      const tree = treeOf(save.queueId);
      const { form } = save;
      check(finalQueue.includes(save.queueId), `T${tree.k} se guardó en el lote final sin estar en la cola`);
      check(!save.isDraft, `T${tree.k} quedó como borrador aunque todos terminaron y no faltan datos (faltan: ${master.required.getMissingRequiredFields(form).map((f) => f.keyPath).join(', ')})`);
      for (const [field, value] of Object.entries(tree.geo)) {
        check(getPath(form, field) === value, `T${tree.k}: ${field} guardado "${getPath(form, field)}", el líder escribió "${value}"`);
      }
      for (const [key, value] of lastWrite) {
        const [queueId, field] = key.split('|');
        if (queueId !== save.queueId) continue;
        check(getPath(form, field) === value, `T${tree.k}: ${field} guardado "${getPath(form, field)}", su dueño escribió "${value}" al final`);
      }
      const names = (form.photoUris || []).map(nameOf);
      for (let i = 1; i <= 5; i++) check(names.includes(`T${tree.k}_g${i}.jpg`), `T${tree.k}: falta la foto original g${i}`);
      // Solo el dasométrico cambia fotos de árboles encolados: ninguna foto suya puede perderse.
      const lost = Array.from(tree.extras).filter((name) => !names.includes(name));
      metrics.lostExtraPhotos += lost.length;
      check(lost.length === 0, `T${tree.k}: se perdieron fotos agregadas por el dasométrico: ${lost.join(', ')}`);
      const comment = String(form.comentario || '');
      for (const o of observations.values()) {
        if (o.k !== tree.k) continue;
        if (o.deleted) check(!comment.includes(o.text), `T${tree.k}: el comentario trae la observación borrada "${o.text}"`);
        else check(comment.includes(o.text), `T${tree.k}: falta en el comentario la observación "${o.text}"`);
      }
    }
    return metrics;
  } finally {
    teardown(all);
    mock.timers.reset();
  }
}

for (const config of ['C3', 'C2']) {
  test(`cola simulada en campo (${config}): ${SEEDS} sesiones aleatorias convergen y guardan cada árbol una vez`, async () => {
    const totals = {};
    for (let seed = FIRST_SEED; seed < FIRST_SEED + SEEDS; seed++) {
      const metrics = await runSimulation(seed, config);
      Object.entries(metrics).forEach(([key, value]) => { totals[key] = (totals[key] || 0) + value; });
    }
    if (VERBOSE || process.env.COLLAB_FUZZ_SEEDS) console.log(`[cola ${config}] totales: ${JSON.stringify(totals)}`);
    assert.ok(totals.pushes > 0 && totals.batches > 0, 'la simulación ejercitó la cola');
  });
}
