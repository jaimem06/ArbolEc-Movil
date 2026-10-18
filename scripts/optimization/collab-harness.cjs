'use strict';
const { EventEmitter } = require('node:events');
const crypto = require('node:crypto');
const zustand = require('zustand');
const legend = require('@legendapp/state');
const { loadTypescript } = require('./load-typescript.cjs');

/**
 * Red TCP en memoria compatible con la API de react-native-tcp-socket que usa CollabManager.
 * Entrega los datos en trozos (para probar el reensamblado por delimitador) y en orden.
 */
function createNetwork({ chunkSize = 4096 } = {}) {
  const servers = new Map();
  const sockets = new Set();
  let nextRemotePort = 50000;
  let nextHost = 2;

  class FakeSocket extends EventEmitter {
    constructor() {
      super();
      this.peer = null;
      this.destroyed = false;
      sockets.add(this);
    }
    write(data) {
      if (this.destroyed) throw new Error('EPIPE broken pipe');
      const text = String(data);
      for (let i = 0; i < text.length; i += chunkSize) {
        const chunk = text.slice(i, i + chunkSize);
        setImmediate(() => {
          if (this.peer && !this.peer.destroyed) this.peer.emit('data', chunk);
        });
      }
      return true;
    }
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      sockets.delete(this);
      setImmediate(() => this.emit('close'));
      const peer = this.peer;
      if (peer && !peer.destroyed) {
        peer.destroyed = true;
        sockets.delete(peer);
        setImmediate(() => peer.emit('close'));
      }
    }
    end() {
      // Cierre ordenado: después de lo ya encolado (setImmediate es FIFO).
      setImmediate(() => this.destroy());
    }
  }

  const tcp = {
    createServer(handler) {
      const server = new EventEmitter();
      server.listen = (opts, cb) => {
        if (servers.has(opts.port)) {
          setImmediate(() => server.emit('error', new Error('EADDRINUSE')));
          return;
        }
        server.port = opts.port;
        servers.set(opts.port, { handler, server });
        setImmediate(cb);
      };
      server.close = () => { if (servers.get(server.port)?.server === server) servers.delete(server.port); };
      return server;
    },
    createConnection({ port }, cb) {
      const client = new FakeSocket();
      const entry = servers.get(port);
      if (!entry) {
        setImmediate(() => { client.emit('error', new Error('ECONNREFUSED')); client.destroy(); });
        return client;
      }
      const serverSide = new FakeSocket();
      serverSide.remoteAddress = `10.0.0.${nextHost++}`;
      serverSide.remotePort = nextRemotePort++;
      client.peer = serverSide;
      serverSide.peer = client;
      setImmediate(() => {
        if (client.destroyed) return;
        entry.handler(serverSide);
        cb();
      });
      return client;
    },
  };

  return {
    tcp,
    /** Corta todas las conexiones vivas (p. ej. el trabajador abrió la cámara). */
    cutAll() { Array.from(sockets).forEach((s) => s.destroy()); },
    servers,
  };
}

/** Sistema de archivos en memoria con la API de expo-file-system/legacy usada por collabPhotos. */
function createFileSystem(deviceName) {
  const files = new Map();
  return {
    files,
    api: {
      cacheDirectory: `file:///${deviceName}/cache/`,
      documentDirectory: `file:///${deviceName}/docs/`,
      EncodingType: { Base64: 'base64' },
      async readAsStringAsync(uri) {
        if (!files.has(uri)) throw new Error(`ENOENT ${uri}`);
        return files.get(uri);
      },
      async writeAsStringAsync(uri, data) {
        files.set(uri, data);
      },
    },
  };
}

/** Un teléfono completo: módulos reales del colaborativo con dependencias nativas simuladas. */
function createDevice(network, { name, deviceId }) {
  const fs = createFileSystem(name.replace(/\W+/g, '_'));
  const alerts = [];
  const sent = [];
  const storage = new Map();
  const asyncStorage = {
    __esModule: true,
    default: {
      getItem: async (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: async (key, value) => { storage.set(key, value); },
    },
  };
  if (deviceId) storage.set('@arbolec:collab_device_id', deviceId);

  const crypto$ = { randomUUID: () => crypto.randomUUID() };
  const consts = loadTypescript('src/modules/collab/collabConstants.ts', {});
  const utils = loadTypescript('src/modules/collab/collabUtils.ts', { 'expo-crypto': crypto$, './collabConstants': consts });
  const slice = loadTypescript('src/store/slices/collabSlice.ts', {
    zustand,
    '@modules/collab/collabConstants': consts,
    '@modules/collab/collabUtils': utils,
  });
  const managerModule = loadTypescript('src/modules/collab/CollabManager.ts', {
    'react-native-tcp-socket': network.tcp,
    'react-native': { AppState: { addEventListener: () => ({ remove() {} }) } },
  });
  const manager = managerModule.default;
  const originalSend = manager.sendMessage.bind(manager);
  manager.sendMessage = (msg) => { sent.push(JSON.parse(JSON.stringify(msg))); return originalSend(msg); };
  const photos = loadTypescript('src/modules/collab/collabPhotos.ts', { 'expo-file-system/legacy': fs.api });
  const required = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/requiredFields.ts', {
    './registerService': { MIN_TREE_PHOTOS: 5 },
  });
  // COLLAB_SESSION_PATH permite correr las pruebas contra una variante (p. ej. con una corrección quitada).
  const session = loadTypescript(process.env.COLLAB_SESSION_PATH || 'src/modules/collab/collabSession.ts', {
    '@legendapp/state': legend,
    '@react-native-async-storage/async-storage': asyncStorage,
    './CollabManager': managerModule,
    '../../store/slices/collabSlice': slice,
    './collabConstants': consts,
    './collabUtils': utils,
    './collabPhotos': photos,
    '@components/Alerts': { showAlert: (alert) => alerts.push(alert) },
    '../drawer/presentation/screens/RegisterTree/data/requiredFields': required,
  });
  const store = slice.useCollabStore;
  store.getState().setMyName(name);
  session.initCollabSession();

  return {
    name, fs, alerts, sent, manager, session, store, utils, photos, required,
    state: () => store.getState(),
    form: () => session.collabForm$.peek(),
    /** Edición local, como lo haría el usuario en la pantalla. */
    edit: (path, value) => {
      let target = session.collabForm$;
      path.split('.').forEach((key) => { target = target[key]; });
      target.set(value);
    },
    addPhoto: (fileName, base64 = 'QUJDRA==') => {
      const uri = `file:///${name.replace(/\W+/g, '_')}/photos/${fileName}`;
      fs.files.set(uri, base64);
      session.collabForm$.photoUris.set([...(session.collabForm$.photoUris.peek() || []), uri]);
      return uri;
    },
  };
}

/** Deja correr la red y las colas de mensajes hasta que se estabilicen. */
async function settle(devices, rounds = 30) {
  for (let i = 0; i < rounds; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    await Promise.all(devices.map((d) => d.session.whenIncomingProcessed()));
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Cierra todo para que no queden timers vivos (heartbeat, reconexión, gracia). */
function teardown(devices) {
  devices.forEach((d) => {
    d.manager.stopSession();
    d.state().resetSession();
  });
}

/** Líder + trabajadores conectados (sin roles todavía). */
async function startTeam(workerSpecs = [{ name: 'Daso', deviceId: 'dev-daso' }, { name: 'Fito', deviceId: 'dev-fito' }], { chunkSize } = {}) {
  const network = createNetwork({ chunkSize });
  const master = createDevice(network, { name: 'Líder', deviceId: 'dev-master' });
  master.session.startMasterSession('10.0.0.1');
  const workers = workerSpecs.map((spec) => createDevice(network, spec));
  const all = [master, ...workers];
  await settle(all);
  for (const worker of workers) {
    await worker.session.joinSession({ ip: '10.0.0.1', port: master.manager.getActivePort() });
    await settle(all);
  }
  return { network, master, workers, all };
}

const peerIdOf = (master, name) => master.state().peers.find((p) => p.name === name)?.id;

/** Formulario con todos los obligatorios de una sección. */
const GEO_FIELDS = {
  lat: '-3.99', lng: '-79.20', sitio: 'Parque Jipiro', referencia_ubicacion: 'Junto al lago',
  ejeVerde: 'Eje 1', emplazamiento: 'Parque', familia: 'Fabaceae', especie: 'Inga edulis',
  nombreComun: 'Guaba', colector: 'Líder',
};
const DASO_FIELDS = {
  alturaTotal: '12', circunferencia: '94', diametro: '30', alturaComercial: '6', bifurcaciones: '1',
  inclArbol: '0', compInclArbol: '0', copaNS: '5', copaEO: '6', follaje: 'Denso', 'fitosanitario.copa': 'Buena',
  madurez: 'Adulto', floracion: 'No', fructificacion: 'No', rectitud: 'Recto', espacioCrec: 'Amplio',
};
const FITO_FIELDS = {
  'fitosanitario.raiz': 'Buena', 'fitosanitario.fuste': 'Bueno', 'fitosanitario.corteza': 'Buena',
  'fitosanitario.ramas': 'Buenas', 'fitosanitario.hojas': 'Buenas', 'fitosanitario.cima': 'Buena',
  'riesgos.danoRaices': 'Bajo', 'riesgos.construcciones': 'Bajo', 'riesgos.circulacion': 'Bajo',
  'riesgos.redesAereas': 'Bajo', 'riesgos.caida': 'Bajo', nivelRiesgoGeneral: 'Bajo', prioridadAtencion: 'Baja',
};

const fill = (device, fields) => Object.entries(fields).forEach(([path, value]) => device.edit(path, value));

module.exports = {
  createNetwork, createDevice, settle, wait, teardown, startTeam, peerIdOf, fill,
  GEO_FIELDS, DASO_FIELDS, FITO_FIELDS,
};
