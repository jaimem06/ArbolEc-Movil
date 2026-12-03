'use strict';
/**
 * Evaluación del OE2 en entorno simulado: influencia de la arquitectura offline-first en estrella
 * sobre la calidad de los datos del inventario colaborativo.
 *
 * Cada sesión simula una brigada con el código REAL de la app:
 *   1. Captura colaborativa: CollabManager + collabSession (modo un árbol a la vez) sobre una red
 *      TCP en memoria con cortes por teléfono y reloj simulado (`collab-harness.cjs`).
 *   2. Persistencia local: los guardados del líder se ejecutan, en el mismo orden, con
 *      `saveLocalTree` sobre SQLite (esquema real creado por la migración runtime).
 *   3. Sincronización diferida: `syncLocalTree` contra un servidor de ensayo con el contrato de
 *      register-complete, fallos transitorios (503) y respuestas perdidas, con la política real de
 *      clasificación de errores y un máximo de 5 intentos (MAX_AUTO_RETRIES).
 *
 * Diseño pareado: para una misma semilla, los árboles, los valores y el orden de edición son los
 * mismos en todas las condiciones; solo cambia el corte de red. Los fallos del servidor también
 * usan la misma secuencia aleatoria en todas las condiciones.
 *
 * Condiciones: A (sin cortes) y B (un colaborador pierde la red local 30 s mientras captura).
 * Análisis de sensibilidad: cortes de 10, 60, 90, 120 y 180 s. Ablación: servidor sin
 * idempotencia por clientRequestId.
 *
 * Uso: node scripts/evaluation/oe2-experiment.cjs
 * Variables: OE2_SEEDS (sesiones por configuración y condición principal, 20), OE2_SENS_SEEDS (10),
 * OE2_TREES (árboles por sesión, 6), OE2_OUT (carpeta de salida, documentation/evaluacion-oe2).
 */
const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');
const { mock } = require('node:test');
const OPT = path.join(__dirname, '..', 'optimization');
const { createNetwork, createDevice, settle, teardown, peerIdOf } = require(path.join(OPT, 'collab-harness.cjs'));
const { setupStorage, createBackend, QUALITY, RISK, MULTI, ENUM_KEYS, CATEGORY_BY_ID, SPECIES, FRESH_CODE, TENANT_ID } = require('./storage-harness.cjs');

const SEEDS = Number(process.env.OE2_SEEDS || 20);
const SENS_SEEDS = Number(process.env.OE2_SENS_SEEDS || 10);
const TREES = Number(process.env.OE2_TREES || 6);
const OUT = path.resolve(__dirname, '..', '..', process.env.OE2_OUT || 'documentation/evaluacion-oe2');

// Parámetros del procedimiento (Metodología, Sección 6.2.2).
const TICK_MS = 500;
const REVIEW_MS = 5000;            // revisión del líder antes de guardar
const LEADER_WAIT_MS = 120000;     // ventana de espera de la reconexión
const REJOIN_MS = 15000;           // tiempo para volver a escanear el QR si la app cerró la sesión
const MAX_AUTO_RETRIES = 5;        // src/services/treeSyncRetryService.ts
const TRANSIENT_FAIL_RATE = 0.2;   // 503 antes de procesar
const LOST_RESPONSE_RATE = 0.1;    // procesado, respuesta perdida
const CORRECTION_RATE = 0.15;      // campos que su responsable corrige una vez

// ---- utilidades -------------------------------------------------------------------------------

const mulberry32 = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rngTools = (rng) => ({
  rng,
  pick: (list) => list[Math.floor(rng() * list.length)],
  int: (min, max) => min + Math.floor(rng() * (max - min + 1)),
  num: (min, max, digits = 1) => (min + rng() * (max - min)).toFixed(digits),
});
const getPath = (obj, keyPath) => keyPath.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), obj);

async function advance(all, ms, step = 250) {
  for (let elapsed = 0; elapsed < ms; elapsed += step) {
    mock.timers.tick(Math.min(step, ms - elapsed));
    await settle(all, 4);
  }
  await settle(all, 8);
}

/** Distancia geodésica (haversine, radio medio WGS84) en metros. */
const haversine = (lat1, lng1, lat2, lng2) => {
  const R = 6371008.8;
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

// ---- diccionario de datos ---------------------------------------------------------------------
// Cada campo: rol responsable, obligatoriedad (requiredFields.ts) y dónde se lee en el registro
// local (exportación de SQLite) y en el servidor (payload de register-complete decodificado).

const MULTI_FIELD = { enf: 'enfermedades', enfUbic: 'ubicEnfermedades', plg: 'plagas', plgUbic: 'ubicPlagas', prob: 'problemasFisicos', recom: 'acciones' };
const OPTIONS = {
  follaje: ['Denso', 'Medio', 'Ralo'], madurez: ['Joven', 'Adulto', 'Maduro'], floracion: ['Sí', 'No'], fructificacion: ['Sí', 'No'],
  rectitud: ['Recto', 'Ligeramente inclinado', 'Torcido'], espacioCrec: ['Amplio', 'Moderado', 'Reducido'], prioridadAtencion: ['Baja', 'Media', 'Alta'],
};
const QUALITY_FIELDS = { raiz: 'calidadRaiz', fuste: 'calidadFuste', corteza: 'calidadCorteza', ramas: 'calidadRamas', hojas: 'calidadHojas', cima: 'calidadCima' };
const RISK_FIELDS = { caida: 'rsgoCaida', construcciones: 'rsgoAfeccionConstr', circulacion: 'rsgoInterfCirculacion', redesAereas: 'rsgoRedesElectricas', danoRaices: 'rsgoInfraestructura' };

const F = (key, role, mandatory, kind, local, server) => ({ key, role, mandatory, kind, local, server });
const FIELDS = [
  F('lat', 'geo', true, 'coord', (r) => r.features.lat, (s) => s.body.lat),
  F('lng', 'geo', true, 'coord', (r) => r.features.lng, (s) => s.body.lng),
  F('sitio', 'geo', true, 'text', (r) => r.row.sitioNombre, (s) => s.body.sitio),
  F('referencia_ubicacion', 'geo', true, 'text', (r) => r.row.referencia_ubicacion, (s) => s.body.referencia_ubicacion),
  F('ejeVerdeId', 'geo', true, 'id', (r) => r.row.idTipoZona, (s) => s.body.idTipoZona),
  F('emplazamientoId', 'geo', true, 'id', (r) => r.row.idTipoSitio, (s) => s.body.idTipoSitio),
  F('especieId', 'geo', true, 'id', (r) => r.row.idEspecie, (s) => s.body.specieId),
  F('familia', 'geo', true, 'text', (r) => r.row.familiaNombre, (s) => SPECIES.find((x) => x.id === Number(s.body.specieId))?.familia),
  F('nombreComun', 'geo', true, 'text', (r) => r.row.nombreComun, null), // viaja como referencia de catálogo, no como texto
  F('colector', 'geo', true, 'text', (r) => r.row.colector, (s) => s.body.colector),
  F('fotos', 'geo', true, 'count', (r) => String(r.row.photoUris.length), (s) => String(s.photos)),
  F('altitud', 'geo', false, 'positive', (r) => r.features.altitud, (s) => s.body.altitud),
  F('alturaTotal', 'daso', true, 'positive', (r) => r.features.ht, (s) => s.body.ht),
  F('circunferencia', 'daso', true, 'positive', (r) => r.features.cap, (s) => s.body.cap),
  F('diametro', 'daso', true, 'positive', (r) => r.features.dap, (s) => s.body.dap),
  F('alturaComercial', 'daso', true, 'positive', (r) => r.features.hc, (s) => s.body.hc),
  F('bifurcaciones', 'daso', true, 'nonneg', (r) => r.features.bifurcaciones, (s) => s.body.bifurcaciones),
  F('inclArbol', 'daso', true, 'nonneg', (r) => r.features.inclArbol, (s) => s.body.inclArbol),
  F('compInclArbol', 'daso', true, 'nonneg', (r) => r.features.compInclArbol, (s) => s.body.compInclArbol),
  F('copaNS', 'daso', true, 'positive', (r) => r.features.copaNS, (s) => s.body.copaNS),
  F('copaEO', 'daso', true, 'positive', (r) => r.features.copaEW, (s) => s.body.copaEW),
  F('follaje', 'daso', true, 'option', (r) => r.features.follaje, (s) => s.body.follaje),
  F('madurez', 'daso', true, 'option', (r) => r.features.madurez, (s) => s.body.madurez),
  F('floracion', 'daso', true, 'option', (r) => r.features.floracion, (s) => s.body.floracion),
  F('fructificacion', 'daso', true, 'option', (r) => r.features.fructificacion, (s) => s.body.fructificacion),
  F('rectitud', 'daso', true, 'option', (r) => r.features.fusteRectitud, (s) => s.body.fusteRectitud),
  F('espacioCrec', 'daso', true, 'option', (r) => r.features.espaciamiento, (s) => s.body.espaciamiento),
  F('fitosanitario.copa', 'daso', true, 'quality', (r) => r.inc.calidadCopa, (s) => s.inc.calidadCopa),
  ...Object.entries(QUALITY_FIELDS).map(([part, apiKey]) => F(`fitosanitario.${part}`, 'fito', true, 'quality', (r) => r.inc[apiKey], (s) => s.inc[apiKey])),
  ...Object.entries(RISK_FIELDS).map(([part, apiKey]) => F(`riesgos.${part}`, 'fito', true, 'risk', (r) => r.inc[apiKey], (s) => s.inc[apiKey])),
  F('nivelRiesgoGeneral', 'fito', true, 'risk', (r) => r.inc.nivelRiesgoGeneral, (s) => s.inc.nivelRiesgoGeneral),
  F('prioridadAtencion', 'fito', true, 'option', (r) => r.row.prioridadAtencion, (s) => s.body.prioridadAtencion),
  ...Object.entries(MULTI_FIELD).map(([, field]) => F(field, 'fito', false, 'multi', (r) => r.inc[field], (s) => s.inc[field])),
  F('riesgos.otros', 'fito', false, 'text', (r) => r.inc.riesgoOtros, (s) => s.inc.riesgoOtros),
];

const normMulti = (v) => String(v ?? '').split(',').map((x) => x.trim()).filter(Boolean).sort().join(', ');
const normalize = (field, value) => {
  if (value === undefined || value === null) return '';
  if (field.kind === 'multi') return normMulti(value);
  if (['coord', 'positive', 'nonneg'].includes(field.kind)) {
    const n = Number(value);
    return String(value).trim() === '' || !Number.isFinite(n) ? String(value).trim() : String(n);
  }
  return String(value).trim();
};
/** Presente y válido según el tipo del campo (reglas del diccionario de datos). */
const isValid = (field, value) => {
  const v = normalize(field, value);
  if (v === '') return false;
  switch (field.kind) {
    case 'coord': return Number.isFinite(Number(v));
    case 'positive': return Number(v) > 0;
    case 'nonneg': return Number(v) >= 0;
    case 'count': return Number(v) >= 5;
    case 'quality': return QUALITY.includes(v);
    case 'risk': return RISK.includes(v);
    case 'option': return Object.values(OPTIONS).some((opts) => opts.includes(v));
    case 'id': return Number(v) > 0;
    default: return true;
  }
};

/** Decodifica las inconveniencias del payload por id de catálogo, como lo haría el servidor. */
function decodeServerInconveniences(inc) {
  const out = {};
  const multi = {};
  for (const [key, entry] of Object.entries(inc || {})) {
    const ct = CATEGORY_BY_ID.get(entry.categorytype);
    if (ct && ct.enum) { out[ct.key] = JSON.parse(ct.enum)[0].value; continue; }
    if (ct && !ct.enum) { const prefix = ct.key.replace(/\d+$/, ''); (multi[prefix] ||= []).push(ct.descripcion); continue; }
    out[key] = entry.value; // texto libre: riesgoOtros, enfermOtra, …
  }
  Object.entries(multi).forEach(([prefix, values]) => { out[MULTI_FIELD[prefix]] = values.join(', '); });
  return out;
}

// ---- verdad de campo: lo que cada responsable escribe -----------------------------------------

function buildTree(k, t) {
  const species = t.pick(SPECIES);
  const dap = Number(t.num(15, 60));
  const ht = Number(t.num(6, 20));
  const geo = {
    lat: (-3.99 - t.rng() * 0.006).toFixed(6), lng: (-79.2 - t.rng() * 0.006).toFixed(6), altitud: String(t.int(2100, 2140)),
    sitio: 'Campus UNL', referencia_ubicacion: `Árbol T${String(k).padStart(2, '0')}`,
    ejeVerde: 'Parque', ejeVerdeId: 1, emplazamiento: 'Vereda', emplazamientoId: 5,
    familia: species.familia, familiaId: species.familiaId, especie: species.cientifico, especieId: species.id,
    nombreComun: ['Guaba', 'Jacarandá', 'Ficus'][species.id - 1], nombreComunId: 10 + species.id,
    colector: 'Líder', estadoActual: 'Vivo', estadoRegistro: 'No verificado', principalPhotoIndex: 0,
  };
  const daso = {
    diametro: dap.toFixed(1), circunferencia: (Math.PI * dap).toFixed(1), alturaTotal: ht.toFixed(1),
    alturaComercial: (1.5 + t.rng() * (ht * 0.6 - 1.5)).toFixed(1), bifurcaciones: String(t.int(0, 3)),
    inclArbol: String(t.int(0, 15)), compInclArbol: String(t.int(0, 5)), copaNS: t.num(2, 10), copaEO: t.num(2, 10),
    follaje: t.pick(OPTIONS.follaje), madurez: t.pick(OPTIONS.madurez), floracion: t.pick(OPTIONS.floracion),
    fructificacion: t.pick(OPTIONS.fructificacion), rectitud: t.pick(OPTIONS.rectitud), espacioCrec: t.pick(OPTIONS.espacioCrec),
    'fitosanitario.copa': t.pick(QUALITY),
  };
  const fito = {};
  Object.keys(QUALITY_FIELDS).forEach((part) => { fito[`fitosanitario.${part}`] = t.pick(QUALITY); });
  Object.keys(RISK_FIELDS).forEach((part) => { fito[`riesgos.${part}`] = t.pick(RISK); });
  fito.nivelRiesgoGeneral = t.pick(RISK);
  fito.prioridadAtencion = t.pick(OPTIONS.prioridadAtencion);
  Object.entries(MULTI_FIELD).forEach(([prefix, field]) => {
    const options = [...MULTI[prefix]];
    const count = t.int(1, 2);
    const chosen = [];
    for (let i = 0; i < count; i++) chosen.push(options.splice(Math.floor(t.rng() * options.length), 1)[0]);
    fito[field] = chosen.join(', ');
  });
  fito['riesgos.otros'] = `Observación del árbol T${k}`;

  // Programa de edición: cada campo en un instante del intervalo de captura; algunos se corrigen.
  const schedule = (fields, from, to) => Object.entries(fields).flatMap(([field, value]) => {
    const at = from + t.rng() * (to - from);
    if (t.rng() < CORRECTION_RATE) {
      const wrong = /^\d/.test(value) ? String(Number(value) + 1) : `${value} (borrador)`;
      return [{ at: from + t.rng() * (at - from), field, value: wrong }, { at, field, value }];
    }
    return [{ at, field, value }];
  });
  return {
    k, geo, daso, fito,
    leaderEdits: schedule(Object.fromEntries(Object.entries(geo)), 0, 40000),
    dasoEdits: schedule(daso, 8000, 140000),
    fitoEdits: schedule(fito, 8000, 140000),
  };
}

const truthOf = (tree) => {
  const truth = { ...tree.geo, ...tree.daso, ...tree.fito, fotos: '5' };
  return truth;
};

// ---- fase 1: captura colaborativa ---------------------------------------------------------------

async function buildTeam(config) {
  const network = createNetwork({ chunkSize: 1500 });
  const links = new Map();
  const deviceFor = (name, deviceId) => {
    links.set(name, { offline: false });
    const tcp = {
      createServer: network.tcp.createServer,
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
  const assign = () => {
    const ids = workers.map((w) => peerIdOf(master, w.name));
    const roles = config === 'C2' ? { dasometrico: ids[0], fitosanitario: ids[0] } : { dasometrico: ids[0], fitosanitario: ids[1] };
    const error = master.session.assignRoles(roles, false);
    if (error) throw new Error(`asignación de roles: ${error}`);
  };
  assign();
  await advance(all, 800);
  const dasoOwner = workers[0];
  const fitoOwner = config === 'C2' ? workers[0] : workers[1];
  return { links, master, workers, all, dasoOwner, fitoOwner, assign };
}

async function runCapture({ seed, config, cutSeconds }) {
  const configIdx = config === 'C2' ? 1 : 0;
  const treeTools = rngTools(mulberry32(seed * 7919 + configIdx));
  const cutTools = rngTools(mulberry32(seed * 104729 + configIdx * 31));
  const trees = Array.from({ length: TREES }, (_, i) => buildTree(i + 1, treeTools));

  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.parse('2026-11-12T09:00:00Z') });
  const team = await buildTeam(config);
  const { links, master, workers, all, dasoOwner, fitoOwner } = team;
  const saves = [];
  const treeLogs = [];
  try {
    for (const tree of trees) {
      const t0 = Date.now();
      // Programa de eventos del árbol (instantes relativos a t0).
      const events = [
        ...tree.leaderEdits.map((e) => ({ ...e, device: master })),
        ...tree.dasoEdits.map((e) => ({ ...e, device: dasoOwner })),
        ...tree.fitoEdits.map((e) => ({ ...e, device: fitoOwner })),
      ].sort((a, b) => a.at - b.at);
      for (let i = 1; i <= 5; i++) master.addPhoto(`T${tree.k}_g${i}.jpg`, Buffer.from(`T${tree.k} g${i}`).toString('base64'));
      const doneAt = Math.max(...events.map((e) => e.at)) + 5000;

      // Corte de red (condición B y sensibilidad): un colaborador, en un instante de su captura.
      let cut = null;
      if (cutSeconds > 0) {
        const worker = config === 'C2' ? workers[0] : cutTools.pick(workers);
        const start = 20000 + cutTools.rng() * 100000;
        cut = { worker, start, end: start + cutSeconds * 1000, active: false, done: false };
      }

      let next = 0;
      let saved = null;
      let doneAllAt = null;
      let readyAt = null;
      let reconnections = 0;
      let rejoins = 0;
      let offlineEdits = 0;
      let wasConnected = workers.map((w) => w.state().isConnected);
      while (!saved) {
        const elapsed = Date.now() - t0;
        if (cut && !cut.active && !cut.done && elapsed >= cut.start) {
          links.get(cut.worker.name).offline = true;
          cut.worker.manager.client?.destroy();
          cut.active = true;
        }
        if (cut && cut.active && elapsed >= cut.end) {
          links.get(cut.worker.name).offline = false;
          cut.active = false;
          cut.done = true;
        }
        // Si el corte superó la gracia de 90 s, la app cerró la sesión del colaborador y conservó su
        // formulario; el colaborador vuelve a escanear el QR del líder (REJOIN_MS después).
        if (cut && cut.done && !cut.rejoined && elapsed >= cut.end + REJOIN_MS && !cut.worker.state().sessionActive) {
          cut.rejoined = true;
          cut.worker.session.adoptFormForSession(cut.worker.form());
          await cut.worker.session.joinSession({ ip: '10.0.0.1', port: master.manager.getActivePort() });
          await advance(all, 2000);
          if (!dasoOwner.state().specializedRole || !fitoOwner.state().specializedRole) {
            team.assign();
            await advance(all, 1000);
          }
          rejoins++;
        }
        while (next < events.length && events[next].at <= elapsed) {
          const e = events[next++];
          if (cut && cut.active && e.device === cut.worker) offlineEdits++;
          e.device.edit(e.field, e.value);
        }
        // Decisión del líder (procedimiento): todos avisaron que terminaron, no faltan obligatorios y
        // todos figuran conectados → revisa 5 s y guarda. Si tras 120 s de espera no se cumple, guarda
        // como borrador (si faltan obligatorios) o como completo.
        if (elapsed >= doneAt && doneAllAt === null) doneAllAt = elapsed;
        if (doneAllAt !== null) {
          const form = master.form();
          const mandatoryOk = master.required.getMissingRequiredFields(form).length === 0;
          const peers = master.state().peers.filter((p) => p.role === 'worker');
          const allConnected = peers.length === workers.length && peers.every((p) => p.isConnected);
          if (mandatoryOk && allConnected) {
            if (readyAt === null) readyAt = elapsed;
            if (elapsed - readyAt >= REVIEW_MS) saved = { isDraft: false, timedOut: false };
          } else readyAt = null;
          if (!saved && elapsed - doneAllAt >= LEADER_WAIT_MS) saved = { isDraft: !mandatoryOk, timedOut: true };
        }
        if (saved) break;
        await advance(all, TICK_MS, 250);
        const now = workers.map((w) => w.state().isConnected);
        now.forEach((c, i) => { if (c && !wasConnected[i]) reconnections++; });
        wasConnected = now;
      }
      const elapsed = Date.now() - t0;
      const form = JSON.parse(JSON.stringify(master.form()));
      saves.push({ k: tree.k, form, isDraft: saved.isDraft });
      treeLogs.push({
        k: tree.k, cutWorker: cut ? cut.worker.name : '', cutStartS: cut ? Math.round(cut.start / 1000) : null,
        cutSeconds, savedAtS: Math.round(elapsed / 1000), waitAfterDoneS: Math.round((elapsed - doneAllAt) / 1000),
        timedOut: saved.timedOut, isDraft: saved.isDraft, reconnections, rejoins, offlineEdits,
      });
      // Siguiente árbol: el líder avisa y vacía su formulario (como RegisterTreeScreen).
      if (cut && cut.active) { links.get(cut.worker.name).offline = false; cut.active = false; }
      master.session.startNextTree();
      master.session.applyRemoteChange(() => master.session.collabForm$.set(master.session.createEmptyCollabForm()));
      await advance(all, 3000);
      // Quien perdió la sesión (más de 90 s sin el líder) vuelve a unirse con el QR, con el formulario vacío.
      let rejoined = false;
      for (const worker of workers) {
        if (!worker.state().sessionActive) {
          worker.session.applyRemoteChange(() => worker.session.collabForm$.set(worker.session.createEmptyCollabForm()));
          await worker.session.joinSession({ ip: '10.0.0.1', port: master.manager.getActivePort() });
          await advance(all, 2000);
          rejoined = true;
        }
      }
      if (rejoined && (!dasoOwner.state().specializedRole || !fitoOwner.state().specializedRole)) {
        team.assign();
        await advance(all, 1000);
      }
    }
  } finally {
    teardown(all);
    mock.timers.reset();
  }
  return { trees, saves, treeLogs };
}

// ---- fases 2 y 3: persistencia local y sincronización diferida ----------------------------------

async function runStorage({ seed, config, saves, idempotency = true }) {
  const configIdx = config === 'C2' ? 1 : 0;
  const faultRng = mulberry32(seed * 15485863 + configIdx * 97);
  const backend = createBackend({ rng: faultRng, transientFailRate: TRANSIENT_FAIL_RATE, lostResponseRate: LOST_RESPONSE_RATE, idempotency });
  const st = setupStorage(backend);
  const localIdByK = new Map();
  for (const save of saves) {
    const id = await st.localTreeService.saveLocalTree(save.form, FRESH_CODE(save.k), save.isDraft ? { isDraft: true } : undefined);
    localIdByK.set(save.k, id);
  }
  const attemptsByK = new Map();
  for (const [k, id] of localIdByK) {
    const row = st.localRows().find((r) => r.idInterno === id);
    if (!row || !['pending_full', 'pending_photos', 'pending_update'].includes(row.syncStatus)) continue;
    let attempts = 0;
    let terminal = null;
    while (attempts < MAX_AUTO_RETRIES) {
      attempts++;
      try {
        await st.withGlobals(() => st.localTreeService.syncLocalTree(id));
        break;
      } catch (err) {
        const classified = st.classify.classifySyncError(err);
        if (!classified.autoRetry) { terminal = classified.kind; break; }
      }
    }
    attemptsByK.set(k, { attempts, terminal });
  }
  const records = new Map();
  for (const [k, id] of localIdByK) {
    const exp = await st.localTreeService.getLocalTreeForExport(id);
    const row = st.localRows().find((r) => r.idInterno === id);
    records.set(k, {
      exp: exp ? { row: exp, features: JSON.parse(exp.featuresJson || '{}'), inc: JSON.parse(exp.inconveniencesJson || '{}') } : null,
      row,
    });
  }
  st.database.close();
  return { backend, records, attemptsByK };
}

// ---- indicadores ----------------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function evaluateTree({ tree, save, record, backend, attempts }) {
  const truth = truthOf(tree);
  const local = record?.exp || null;
  const row = record?.row || null;
  const key = row?.id_a ? row.id_a.toLowerCase() : null;
  const serverTrees = key ? backend.trees.filter((t) => t.clientRequestId === key) : [];
  const server = serverTrees[0] ? {
    body: serverTrees[0].body, inc: decodeServerInconveniences(serverTrees[0].body.inconveniences),
    photos: (backend.photos[serverTrees[0].id] || []).length, id: serverTrees[0].id,
  } : null;

  const out = {
    k: tree.k, saved: Boolean(save), draft: Boolean(save?.isDraft), syncStatus: row?.syncStatus || 'none',
    attempts: attempts?.attempts || 0, terminal: attempts?.terminal || '', serverCopies: serverTrees.length,
    fields: {},
  };
  for (const field of FIELDS) {
    const expected = normalize(field, truth[field.key]);
    const lv = local ? normalize(field, field.local(local)) : '';
    const sv = server && field.server ? normalize(field, field.server(server)) : null;
    out.fields[field.key] = {
      mandatory: field.mandatory, inServer: Boolean(field.server),
      localValid: isValid(field, lv), serverValid: sv === null ? null : isValid(field, sv),
      localFaithful: lv === expected, serverFaithful: sv === null ? null : sv === expected,
      localServerMatch: sv === null || !local ? null : lv === sv,
    };
  }
  // Consistencia lógica sobre el registro del servidor.
  if (server) {
    const n = (keyPath) => Number(normalize(FIELDS.find((f) => f.key === keyPath), FIELDS.find((f) => f.key === keyPath).server(server)));
    const rules = [
      n('lat') >= -90 && n('lat') <= 90,
      n('lng') >= -180 && n('lng') <= 180,
      ['alturaTotal', 'circunferencia', 'diametro', 'alturaComercial', 'copaNS', 'copaEO'].every((f) => n(f) > 0),
      n('alturaComercial') <= n('alturaTotal'),
      Math.abs(n('circunferencia') - Math.PI * n('diametro')) <= 1,
      SPECIES.some((s) => s.id === Number(server.body.specieId)),
      [...Object.keys(QUALITY_FIELDS).map((p) => `fitosanitario.${p}`), 'fitosanitario.copa'].every((f) => isValid(FIELDS.find((x) => x.key === f), FIELDS.find((x) => x.key === f).server(server))),
      [...Object.keys(RISK_FIELDS).map((p) => `riesgos.${p}`), 'nivelRiesgoGeneral'].every((f) => isValid(FIELDS.find((x) => x.key === f), FIELDS.find((x) => x.key === f).server(server))),
    ];
    out.contradiction = !rules.every(Boolean);
    out.geoErrorM = haversine(Number(truth.lat), Number(truth.lng), Number(server.body.lat), Number(server.body.lng));
  } else {
    out.contradiction = null;
    out.geoErrorM = null;
  }
  // Trazabilidad técnica: cadena captura → registro local → servidor.
  out.traceable = Boolean(
    row && UUID_RE.test(row.id_a) && Number(row.tenantId) === TENANT_ID && row.syncStatus === 'synced' &&
    row.fechaSincronizacion && row.remoteTreeId && server && server.id === row.remoteTreeId && server.body.clientRequestId === row.id_a,
  );
  return out;
}

function aggregate(evals) {
  const acc = {
    trees: evals.length, saved: 0, drafts: 0, synced: 0, serverTrees: 0, uniqueServerTrees: 0,
    mandatoryLocal: [0, 0], mandatoryServer: [0, 0], optionalLocal: [0, 0], optionalServer: [0, 0],
    faithfulServer: [0, 0], localServerMatch: [0, 0], contradictions: [0, 0], traceable: [0, 0],
    geoErrors: [], attempts: 0,
  };
  for (const e of evals) {
    if (e.saved) acc.saved++;
    if (e.draft) acc.drafts++;
    if (e.syncStatus === 'synced') acc.synced++;
    acc.serverTrees += e.serverCopies;
    if (e.serverCopies > 0) acc.uniqueServerTrees++;
    acc.attempts += e.attempts;
    for (const f of Object.values(e.fields)) {
      const bucketL = f.mandatory ? acc.mandatoryLocal : acc.optionalLocal;
      bucketL[1]++; if (f.localValid) bucketL[0]++;
      if (f.inServer) {
        const bucketS = f.mandatory ? acc.mandatoryServer : acc.optionalServer;
        bucketS[1]++; if (f.serverValid) bucketS[0]++;
        acc.faithfulServer[1]++; if (f.serverFaithful) acc.faithfulServer[0]++;
        if (f.localServerMatch !== null) { acc.localServerMatch[1]++; if (f.localServerMatch) acc.localServerMatch[0]++; }
      }
    }
    if (e.contradiction !== null) { acc.contradictions[1]++; if (e.contradiction) acc.contradictions[0]++; }
    acc.traceable[1]++; if (e.traceable) acc.traceable[0]++;
    if (e.geoErrorM !== null) acc.geoErrors.push(e.geoErrorM);
  }
  const pct = ([num, den]) => (den ? Number(((100 * num) / den).toFixed(2)) : null);
  const rmse = acc.geoErrors.length ? Math.sqrt(acc.geoErrors.reduce((s, d) => s + d * d, 0) / acc.geoErrors.length) : null;
  const duplicates = acc.serverTrees - acc.uniqueServerTrees;
  return {
    arboles: acc.trees, guardados: acc.saved, borradores: acc.drafts, sincronizados: acc.synced,
    intentosEnvio: acc.attempts, registrosServidor: acc.serverTrees,
    completitudObligatoriosLocal: { valor: pct(acc.mandatoryLocal), num: acc.mandatoryLocal[0], den: acc.mandatoryLocal[1] },
    completitudObligatoriosServidor: { valor: pct(acc.mandatoryServer), num: acc.mandatoryServer[0], den: acc.mandatoryServer[1] },
    completitudOpcionalesLocal: { valor: pct(acc.optionalLocal), num: acc.optionalLocal[0], den: acc.optionalLocal[1] },
    completitudOpcionalesServidor: { valor: pct(acc.optionalServer), num: acc.optionalServer[0], den: acc.optionalServer[1] },
    contradicciones: { valor: pct(acc.contradictions), num: acc.contradictions[0], den: acc.contradictions[1] },
    coincidenciaLocalServidor: { valor: pct(acc.localServerMatch), num: acc.localServerMatch[0], den: acc.localServerMatch[1] },
    fidelidadAtributos: { valor: pct(acc.faithfulServer), num: acc.faithfulServer[0], den: acc.faithfulServer[1] },
    errorGeodesicoIntroducido: { rmseM: rmse, maxM: acc.geoErrors.length ? Math.max(...acc.geoErrors) : null, pares: acc.geoErrors.length },
    trazabilidad: { valor: pct(acc.traceable), num: acc.traceable[0], den: acc.traceable[1] },
    duplicidad: { valor: acc.serverTrees ? Number(((100 * duplicates) / acc.serverTrees).toFixed(2)) : null, num: duplicates, den: acc.serverTrees },
  };
}

// ---- ejecución ------------------------------------------------------------------------------------

async function runCondition(label, cutSeconds, seeds, { ablation = false } = {}) {
  const evals = [];
  const ablationEvals = [];
  const logs = [];
  for (const config of ['C3', 'C2']) {
    for (let seed = 1; seed <= seeds; seed++) {
      const capture = await runCapture({ seed, config, cutSeconds });
      const storage = await runStorage({ seed, config, saves: capture.saves });
      for (const tree of capture.trees) {
        const save = capture.saves.find((s) => s.k === tree.k);
        const e = evaluateTree({ tree, save, record: storage.records.get(tree.k), backend: storage.backend, attempts: storage.attemptsByK.get(tree.k) });
        const log = capture.treeLogs.find((l) => l.k === tree.k);
        evals.push(e);
        logs.push({ condicion: label, config, seed, ...log, syncStatus: e.syncStatus, intentos: e.attempts, copiasServidor: e.serverCopies, trazable: e.traceable, contradiccion: e.contradiction });
      }
      if (ablation) {
        const noKey = await runStorage({ seed, config, saves: capture.saves, idempotency: false });
        for (const tree of capture.trees) {
          const save = capture.saves.find((s) => s.k === tree.k);
          ablationEvals.push(evaluateTree({ tree, save, record: noKey.records.get(tree.k), backend: noKey.backend, attempts: noKey.attemptsByK.get(tree.k) }));
        }
      }
      process.stdout.write(`\r${label} ${config} semilla ${seed}/${seeds}    `);
    }
  }
  process.stdout.write('\n');
  const byConfig = {};
  for (const config of ['C3', 'C2']) {
    const subset = evals.filter((_, i) => logs[i].config === config);
    byConfig[config] = aggregate(subset);
  }
  return {
    condicion: label, corteSegundos: cutSeconds, semillas: seeds,
    total: aggregate(evals), porConfiguracion: byConfig,
    ablacionSinIdempotencia: ablation ? aggregate(ablationEvals) : undefined,
    operacion: {
      esperaMediaTrasTerminarS: Number((logs.reduce((s, l) => s + l.waitAfterDoneS, 0) / logs.length).toFixed(1)),
      guardadosPorTiempoAgotado: logs.filter((l) => l.timedOut).length,
      reconexiones: logs.reduce((s, l) => s + l.reconnections, 0),
      reunionesManuales: logs.reduce((s, l) => s + l.rejoins, 0),
      camposEscritosSinConexion: logs.reduce((s, l) => s + l.offlineEdits, 0),
      arbolesConEdicionSinConexion: logs.filter((l) => l.offlineEdits > 0).length,
    },
    logs,
  };
}

(async () => {
  const started = Date.now();
  const results = [];
  results.push(await runCondition('A', 0, SEEDS, { ablation: true }));
  results.push(await runCondition('B', 30, SEEDS, { ablation: true }));
  for (const seconds of [10, 60, 90, 120, 180]) results.push(await runCondition(`S${seconds}`, seconds, SENS_SEEDS));

  fs.mkdirSync(OUT, { recursive: true });
  let commit = 'desconocido';
  try { commit = execSync('git rev-parse --short HEAD', { cwd: path.join(__dirname, '..', '..') }).toString().trim(); } catch {}
  const meta = {
    generado: new Date().toISOString(), commit, node: process.version, duracionS: Math.round((Date.now() - started) / 1000),
    parametros: { SEEDS, SENS_SEEDS, TREES, TICK_MS, REVIEW_MS, LEADER_WAIT_MS, MAX_AUTO_RETRIES, TRANSIENT_FAIL_RATE, LOST_RESPONSE_RATE, CORRECTION_RATE },
    campos: FIELDS.map((f) => ({ campo: f.key, rol: f.role, obligatorio: f.mandatory, enServidor: Boolean(f.server) })),
  };
  const summary = results.map(({ logs, ...rest }) => rest);
  fs.writeFileSync(path.join(OUT, 'resultados.json'), JSON.stringify({ meta, resultados: summary }, null, 2));
  const allLogs = results.flatMap((r) => r.logs);
  const cols = Object.keys(allLogs[0]);
  fs.writeFileSync(path.join(OUT, 'arboles.csv'), [cols.join(','), ...allLogs.map((l) => cols.map((c) => JSON.stringify(l[c] ?? '')).join(','))].join('\n'));
  for (const r of summary) {
    const t = r.total;
    console.log(`${r.condicion.padEnd(4)} corte=${String(r.corteSegundos).padStart(3)}s árboles=${t.arboles} borradores=${t.borradores} sinc=${t.sincronizados} ` +
      `oblig=${t.completitudObligatoriosServidor.valor} opc=${t.completitudOpcionalesServidor.valor} contr=${t.contradicciones.valor} ` +
      `coinc=${t.coincidenciaLocalServidor.valor} fidel=${t.fidelidadAtributos.valor} rmse=${t.errorGeodesicoIntroducido.rmseM} ` +
      `traz=${t.trazabilidad.valor} dup=${t.duplicidad.valor}${r.ablacionSinIdempotencia ? ` dupSinClave=${r.ablacionSinIdempotencia.duplicidad.valor}` : ''}`);
  }
  console.log(`Resultados en ${OUT} (${meta.duracionS} s)`);
})().catch((err) => { console.error(err); process.exit(1); });
