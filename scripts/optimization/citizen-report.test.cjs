'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const zustand = require('zustand');
const { loadTypescript } = require('./load-typescript.cjs');

// apiConfig lee __DEV__ (global de RN) al resolver BASE_URL: el backend de prueba va por http en la
// LAN, que solo se admite en desarrollo (en release resolveBaseUrl exige https).
globalThis.__DEV__ = true;

const APP_BASE_URL = 'http://10.20.138.148:4000/app2';
const TREE_ID = '3f2b8c1e-9d4a-4b6e-8f10-2a7c5d9e0b11';
const flush = () => new Promise((resolve) => setImmediate(resolve));

const rules = loadTypescript('src/modules/citizenReport/domain/reportRules.ts', {});

// ---- Dobles de las APIs de React Native -----------------------------------------------------

/** FormData de RN: acepta el descriptor `{ uri, name, type }` (el de Node lo convertiría a texto). */
class FakeFormData {
  constructor() { this.parts = []; }
  append(name, value) { this.parts.push([name, value]); }
  get(name) { const part = this.parts.find(([key]) => key === name); return part ? part[1] : null; }
  getAll(name) { return this.parts.filter(([key]) => key === name).map(([, value]) => value); }
}

/** XMLHttpRequest con la respuesta programada por la prueba. */
class FakeXHR {
  constructor() {
    this.headers = {};
    this.upload = {};
    FakeXHR.instances.push(this);
  }
  open(method, url) { this.method = method; this.url = url; }
  setRequestHeader(name, value) { this.headers[name] = value; }
  send(body) {
    this.body = body;
    const reply = FakeXHR.replies.shift() ?? { status: 201, body: { action: 'created', report: { id: 1, estado: 'pendiente', createdAt: 'x' } } };
    setImmediate(() => {
      if (reply.network) return this.onerror?.();
      if (reply.timeout) return this.ontimeout?.();
      this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
      this.status = reply.status;
      this.responseText = typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body ?? '');
      this.onload?.();
    });
  }
}
FakeXHR.instances = [];
FakeXHR.replies = [];
globalThis.FormData = FakeFormData;
globalThis.XMLHttpRequest = FakeXHR;

const memoryStorage = () => {
  const data = new Map();
  return {
    data,
    getItem: async (key) => (data.has(key) ? data.get(key) : null),
    setItem: async (key, value) => { data.set(key, String(value)); },
    removeItem: async (key) => { data.delete(key); },
  };
};

/** fetch global con rutas programadas: (url, init) => { status, body }. */
const installFetch = (route) => {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, init });
    const { status, body } = (await route(url, init)) ?? { status: 404, body: null };
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: '',
      text: async () => (body === null || body === undefined ? '' : JSON.stringify(body)),
      json: async () => body,
    };
  };
  return calls;
};

const loadApiStack = ({ token = 'jwt-token' } = {}) => {
  const apiConfigModule = loadTypescript('src/config/apiConfig.ts', {
    '@env': { BASE_URL: APP_BASE_URL },
    'react-native': { Platform: { OS: 'android' } },
    'expo-constants': { expoConfig: {} },
  });
  const apiUtils = loadTypescript('src/utils/apiUtils.ts', {
    '@modules/auth/data/secureStorage': { getToken: async () => token },
    '@config/apiConfig': apiConfigModule,
    '@services/sessionGuard': { handleAccountDisabledResponse: () => false },
  });
  const multipart = loadTypescript('src/utils/multipartUpload.ts', { './apiUtils': apiUtils });
  return { apiConfigModule, API_CONFIG: apiConfigModule.API_CONFIG, apiUtils, multipart };
};

const setupService = ({ files = {}, imageSize = { width: 4000, height: 3000 }, outputSize = 800_000 } = {}) => {
  const stack = loadApiStack();
  const storage = memoryStorage();
  let uuidCalls = 0;
  const deviceId = loadTypescript('src/utils/deviceId.ts', {
    '@react-native-async-storage/async-storage': storage,
    'expo-crypto': { randomUUID: () => { uuidCalls += 1; return 'A1B2C3D4-0000-4000-8000-00000000ABCD'; } },
  });
  const manipulator = { manipulated: [], resized: [], saved: [] };
  let outputCount = 0;
  const fileInfo = { ...files };
  const renderedImage = (source) => ({
    width: source && typeof source === 'object' && source.resizedTo ? source.resizedTo.width ?? imageSize.width : imageSize.width,
    height: imageSize.height,
    saveAsync: async (options) => {
      outputCount += 1;
      const uri = `file:///cache/manipulated_${outputCount}.jpg`;
      fileInfo[uri] = outputSize;
      manipulator.saved.push(options);
      return { uri };
    },
  });
  const ImageManipulator = {
    manipulate: (source) => {
      manipulator.manipulated.push(source);
      let resizedTo = null;
      return {
        resize: (options) => { resizedTo = options; manipulator.resized.push(options); },
        renderAsync: async () => renderedImage({ resizedTo }),
      };
    },
  };
  const service = loadTypescript('src/modules/citizenReport/data/citizenReportService.ts', {
    '@react-native-async-storage/async-storage': storage,
    'expo-file-system/legacy': {
      getInfoAsync: async (uri) => (uri in fileInfo ? { exists: true, size: fileInfo[uri] } : { exists: false }),
    },
    'expo-image-manipulator': { ImageManipulator, SaveFormat: { JPEG: 'jpeg' } },
    '@config/apiConfig': stack.apiConfigModule,
    '@utils/apiUtils': stack.apiUtils,
    '@utils/deviceId': deviceId,
    '@utils/multipartUpload': stack.multipart,
    '../domain/reportRules': rules,
  });
  return { ...stack, service, storage, manipulator, uuidCalls: () => uuidCalls };
};

// ---- Reglas del dominio ---------------------------------------------------------------------

test('transiciones y acciones permitidas siguen al backend', () => {
  assert.deepEqual(rules.allowedStatusTargets('asignado'), ['en_atencion', 'resuelto']);
  assert.deepEqual(rules.allowedStatusTargets('en_atencion'), ['resuelto']);
  assert.deepEqual(rules.allowedStatusTargets('pendiente'), []);
  assert.deepEqual(rules.allowedStatusTargets('resuelto'), []);

  const assignee = rules.getReportActions({ estado: 'asignado', isAdmin: false, isAssignee: true });
  assert.equal(assignee.canStart, true);
  assert.equal(assignee.canResolve, true);
  assert.equal(assignee.canAssign, false, 'solo un admin asigna');
  assert.equal(assignee.canDiscard, false);

  const stranger = rules.getReportActions({ estado: 'asignado', isAdmin: false, isAssignee: false });
  assert.equal(stranger.canStart || stranger.canResolve, false);

  const adminPending = rules.getReportActions({ estado: 'pendiente', isAdmin: true, isAssignee: false });
  assert.equal(adminPending.canAssign, true);
  assert.equal(adminPending.isReassign, false);
  assert.equal(adminPending.canStart, false, 'un pendiente se asigna antes de atenderse');

  const adminInProgress = rules.getReportActions({ estado: 'en_atencion', isAdmin: true, isAssignee: false });
  assert.equal(adminInProgress.isReassign, true);
  assert.equal(adminInProgress.canResolve, true);
  assert.equal(adminInProgress.canStart, false);

  const closed = rules.getReportActions({ estado: 'descartado', isAdmin: true, isAssignee: true });
  assert.deepEqual(Object.values(closed), [false, false, false, false, false]);
});

test('formulario ciudadano: problema o descripción, 3 a 5 fotos y contacto válido', () => {
  const base = { problemIds: [22], descripcion: '', nombre: '', contacto: '', photoCount: 3 };
  assert.equal(rules.validateCitizenForm(base).ok, true);

  const empty = rules.validateCitizenForm({ ...base, problemIds: [], descripcion: 'corto' });
  assert.equal(empty.ok, false);
  assert.ok(empty.errors.problemas);
  assert.equal(rules.validateCitizenForm({ ...base, problemIds: [], descripcion: 'Rama a punto de caer' }).ok, true);

  assert.ok(rules.validateCitizenForm({ ...base, photoCount: 2 }).errors.fotos);
  assert.ok(rules.validateCitizenForm({ ...base, photoCount: 6 }).errors.fotos);
  assert.ok(rules.validateCitizenForm({ ...base, descripcion: 'x'.repeat(1001) }).errors.descripcion);
  assert.equal(rules.validateCitizenForm({ ...base, photoCount: 2, contacto: 'mal@' }).firstError, rules.validateCitizenForm({ ...base, photoCount: 2 }).errors.fotos,
    'el primer error sigue el orden de la pantalla');

  assert.equal(rules.validateContact(''), null);
  assert.equal(rules.validateContact('0991234567'), null);
  assert.equal(rules.validateContact('+593 99 123 4567'), null);
  assert.equal(rules.validateContact('maria@correo.com'), null);
  assert.ok(rules.validateContact('maria@correo'));
  assert.ok(rules.validateContact('12345'));
  assert.ok(rules.validateContact('abc'));

  assert.equal(rules.sanitizeNameInput('María  Pérez 123!'), 'María Pérez ');
  assert.equal(rules.sanitizeNameInput('a'.repeat(150)).length, 100);
});

test('solo se reportan árboles del servidor (UUID), no borradores locales', () => {
  assert.equal(rules.isReportableTreeId(TREE_ID), true);
  assert.equal(rules.isReportableTreeId(`local:${TREE_ID}`), false);
  assert.equal(rules.isReportableTreeId('LOJ-0001'), false);
  assert.equal(rules.isReportableTreeId(null), false);
});

test('mapea los dos formatos de error del backend, sesión y red', () => {
  const service409 = rules.mapReportError({ status: 409, body: { error: 'duplicateOpenReport', message: 'x' } });
  assert.match(service409.message, /todavía está en atención/);
  assert.equal(service409.alreadyReceived, false);

  const afterTimeout = rules.mapReportError({ status: 409, body: { error: 'duplicateOpenReport' } }, { ambiguousRetry: true });
  assert.equal(afterTimeout.alreadyReceived, true, 'tras un timeout, el 409 confirma que el reporte llegó');

  const validation = rules.mapReportError({ status: 400, body: { validation: false, errors: [{ msg: 'treeId debe ser UUID' }] } });
  assert.equal(validation.message, 'treeId debe ser UUID');
  assert.equal(validation.code, 'validation');

  assert.equal(rules.mapReportError({ status: 429, body: { error: 'deviceRateLimitExceeded' } }).kind, 'terminal');
  assert.equal(rules.mapReportError({ status: 409, body: { error: 'invalidTransition' } }).kind, 'refresh');
  assert.equal(rules.mapReportError({ status: 403, body: { auth: false, message: 'Token expirado' } }).kind, 'session');
  assert.equal(rules.mapReportError({ status: 403, body: { isAdmin: false } }).kind, 'forbidden');
  assert.equal(rules.mapReportError({ status: 0, body: { retryable: true } }).kind, 'offline');
  assert.equal(rules.mapReportError({ status: 502, body: null }).kind, 'retryable');
  assert.equal(rules.mapReportError(new Error('raro')).kind, 'retryable');
  assert.equal(rules.mapReportError({ status: 418, body: { message: 'Detalle del servidor' } }).message, 'Detalle del servidor');
});

test('reescribe solo el origen de las URLs de fotos', () => {
  assert.equal(
    rules.rebaseToApiHost('http://localhost:4000/app2/uploads/abc_th.webp', APP_BASE_URL),
    'http://10.20.138.148:4000/app2/uploads/abc_th.webp',
  );
  assert.equal(
    rules.rebaseToApiHost('https://api.arbolec.ec/uploads/a.webp', 'https://api.arbolec.ec/app2'),
    'https://api.arbolec.ec/uploads/a.webp',
  );
  assert.equal(rules.rebaseToApiHost(null, APP_BASE_URL), null);
});

test('historial local: 24 h por árbol y 5 reportes por día', () => {
  const now = Date.parse('2026-10-19T12:00:00Z');
  const hour = 60 * 60 * 1000;
  const history = [{ treeId: TREE_ID, reportId: 1, createdAt: now - 2 * hour }];
  assert.equal(rules.checkLocalEligibility(history, TREE_ID, now).ok, false);
  assert.equal(rules.checkLocalEligibility(history, 'otro', now).ok, true);
  assert.equal(rules.checkLocalEligibility([{ ...history[0], createdAt: now - 25 * hour }], TREE_ID, now).ok, true);

  const five = Array.from({ length: 5 }, (_, i) => ({ treeId: `t${i}`, reportId: i, createdAt: now - i * hour }));
  const limited = rules.checkLocalEligibility(five, 'nuevo', now);
  assert.equal(limited.ok, false);
  assert.match(limited.message, /5 reportes/);
  assert.equal(rules.pruneHistory([...five, { treeId: 'viejo', reportId: 9, createdAt: now - 30 * hour }], now).length, 5);
});

test('paginación sin duplicados y deduplicación de usuarios', () => {
  assert.deepEqual(rules.mergeById([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 3 }]).map((r) => r.id), [1, 2, 3]);
  assert.deepEqual(rules.dedupeBy([{ u: 'a' }, { u: 'a' }, { u: null }, { u: 'b' }], (x) => x.u), [{ u: 'a' }, { u: 'b' }]);
});

// ---- Subida multipart por XHR ---------------------------------------------------------------

test('postMultipart no fija Content-Type y resuelve cualquier respuesta HTTP', async () => {
  const { multipart } = loadApiStack();
  FakeXHR.replies.push({ status: 409, body: { error: 'treeCooldown' } });
  const progress = [];
  const response = await multipart.postMultipart('http://x/upload', new FakeFormData(), {
    headers: { Authorization: 'Bearer t', 'Content-Type': 'multipart/form-data' },
    onProgress: (fraction) => progress.push(fraction),
  });
  const xhr = FakeXHR.instances.at(-1);
  assert.equal(xhr.method, 'POST');
  assert.equal(xhr.headers.Authorization, 'Bearer t');
  assert.equal(xhr.headers['Content-Type'], undefined, 'RN genera el boundary');
  assert.equal(xhr.headers.Accept, 'application/json');
  assert.deepEqual({ status: response.status, ok: response.ok, error: response.body.error }, { status: 409, ok: false, error: 'treeCooldown' });
  assert.deepEqual(progress, [0.5]);
});

test('postMultipart rechaza con ApiError(0) reintentable ante red caída o timeout', async () => {
  const { multipart, apiUtils } = loadApiStack();
  FakeXHR.replies.push({ network: true });
  await assert.rejects(multipart.postMultipart('http://x', new FakeFormData()), (err) => {
    assert.ok(apiUtils.isApiError(err));
    assert.equal(err.status, 0);
    assert.equal(err.retryable, true);
    return true;
  });
  FakeXHR.replies.push({ timeout: true });
  await assert.rejects(multipart.postMultipart('http://x', new FakeFormData(), { timeoutMs: 10 }), (err) => err.timeout === true);
});

// ---- Servicio del reporte -------------------------------------------------------------------

test('envía el reporte con los campos del contrato y deviceId persistente', async () => {
  const s = setupService({ files: { 'file:///a.jpg': 900_000, 'file:///b.png': 700_000, 'file:///c.webp': 600_000 } });
  FakeXHR.replies.push({ status: 201, body: { action: 'created', report: { id: 77, estado: 'pendiente', createdAt: '2026-10-19' } } });

  const report = await s.service.submitCitizenReport({
    treeId: TREE_ID,
    problemIds: [22, 57],
    descripcion: 'Rama colgando',
    nombreReportante: '',
    contactoReportante: '0991234567',
    photoUris: ['file:///a.jpg', 'file:///b.png', 'file:///c.webp'],
  });
  assert.equal(report.id, 77);

  const xhr = FakeXHR.instances.at(-1);
  assert.equal(xhr.url, `${APP_BASE_URL}/citizen-reports`);
  assert.equal(xhr.headers.Authorization, undefined, 'el envío es público');
  const form = xhr.body;
  assert.equal(form.get('treeId'), TREE_ID);
  assert.equal(form.get('deviceId'), 'a1b2c3d4-0000-4000-8000-00000000abcd', 'UUID en minúsculas');
  assert.equal(form.get('problemas'), '[22,57]', 'JSON string, como espera el validador');
  assert.equal(form.get('nombreReportante'), null, 'los opcionales vacíos no se envían');
  assert.equal(form.get('contactoReportante'), '0991234567');
  assert.deepEqual(form.getAll('photos').map((p) => [p.type, p.name]), [
    ['image/jpeg', 'reporte_1.jpg'],
    ['image/png', 'reporte_2.png'],
    ['image/webp', 'reporte_3.webp'],
  ]);
  assert.equal(s.manipulator.manipulated.length, 0, 'fotos ya aceptables no se recodifican');

  FakeXHR.replies.push({ status: 201, body: { report: { id: 78, estado: 'pendiente', createdAt: 'x' } } });
  await s.service.submitCitizenReport({ treeId: TREE_ID, problemIds: [], descripcion: 'Otra observación', photoUris: ['file:///a.jpg', 'file:///b.png', 'file:///c.webp'] });
  const second = FakeXHR.instances.at(-1).body;
  assert.equal(second.get('deviceId'), form.get('deviceId'));
  assert.equal(second.get('problemas'), null, 'sin problemas no se envía el campo');
  assert.equal(s.uuidCalls(), 1, 'el deviceId se genera una sola vez');
});

test('recodifica HEIC y fotos pesadas a JPEG sin agrandar las pequeñas', async () => {
  const s = setupService({
    files: { 'file:///a.heic': 1_000_000, 'file:///b.jpg': 4_900_000, 'file:///c.jpg': 500_000 },
    imageSize: { width: 1200, height: 900 },
  });
  FakeXHR.replies.push({ status: 201, body: { report: { id: 5, estado: 'pendiente', createdAt: 'x' } } });
  await s.service.submitCitizenReport({ treeId: TREE_ID, problemIds: [22], photoUris: ['file:///a.heic', 'file:///b.jpg', 'file:///c.jpg'] });

  const photos = FakeXHR.instances.at(-1).body.getAll('photos');
  assert.deepEqual(photos.map((p) => p.uri), ['file:///cache/manipulated_1.jpg', 'file:///cache/manipulated_2.jpg', 'file:///c.jpg']);
  assert.deepEqual(photos.map((p) => p.name), ['reporte_1.jpg', 'reporte_2.jpg', 'reporte_3.jpg']);
  assert.equal(s.manipulator.resized.length, 0, 'una imagen de 1200 px no se redimensiona');
  assert.ok(s.manipulator.saved.every((options) => options.format === 'jpeg'));
});

test('una foto borrada del disco detiene el envío antes de subir', async () => {
  const s = setupService({ files: { 'file:///a.jpg': 1000, 'file:///b.jpg': 1000 } });
  const before = FakeXHR.instances.length;
  await assert.rejects(
    s.service.submitCitizenReport({ treeId: TREE_ID, problemIds: [22], photoUris: ['file:///a.jpg', 'file:///b.jpg', 'file:///gone.jpg'] }),
    (err) => err instanceof s.service.MissingReportPhotoError,
  );
  assert.equal(FakeXHR.instances.length, before, 'no se abrió la conexión');
});

test('un rechazo del backend llega como ApiError con su código', async () => {
  const s = setupService({ files: { 'file:///a.jpg': 1, 'file:///b.jpg': 1, 'file:///c.jpg': 1 } });
  FakeXHR.replies.push({ status: 429, body: { error: 'treeCooldown', message: 'Espere' } });
  await assert.rejects(
    s.service.submitCitizenReport({ treeId: TREE_ID, problemIds: [22], photoUris: ['file:///a.jpg', 'file:///b.jpg', 'file:///c.jpg'] }),
    (err) => {
      assert.equal(err.status, 429);
      assert.match(rules.mapReportError(err).message, /últimas 24 horas/);
      return true;
    },
  );
});

test('historial de envíos bloquea el mismo árbol en el teléfono', async () => {
  const s = setupService();
  assert.equal((await s.service.checkReportEligibility(TREE_ID)).ok, true);
  await s.service.recordSentReport(TREE_ID, 77);
  assert.equal((await s.service.checkReportEligibility(TREE_ID)).ok, false);
  assert.equal((await s.service.checkReportEligibility('otro-arbol')).ok, true);
});

test('catálogo público en caché, sin categorías vacías', async () => {
  const s = setupService();
  const calls = installFetch((url) => url.endsWith('/citizen-reports/problem-catalog') && {
    status: 200,
    body: { catalog: [{ idCategoria: 2, categoria: 'Plagas', tipos: [{ id: 22, descripcion: 'Pulgón' }] }, { idCategoria: 4, categoria: 'Vacía', tipos: [] }] },
  });
  const first = await s.service.fetchProblemCatalog();
  await s.service.fetchProblemCatalog();
  assert.deepEqual(first.map((c) => c.idCategoria), [2]);
  assert.equal(calls.length, 1, 'la segunda lectura sale de la caché');
  assert.equal(calls[0].init.headers.Authorization, undefined);
  await s.service.fetchProblemCatalog({ force: true });
  assert.equal(calls.length, 2);
});

test('bandejas: estados en CSV, tenant del admin y miniaturas con el host de la app', async () => {
  const s = setupService();
  const page = (total) => ({
    data: [{ id: 9, estado: 'asignado', thumbnail: 'http://localhost:4000/uploads/x_th.webp', arbol: { id: TREE_ID, codigo: 'L-1' }, problemas: [], fotoCount: 3 }],
    pagination: { page: 1, limit: 20, total, totalPages: 1, hasMore: false, nextPage: null },
  });
  const calls = installFetch((url) => ({ status: 200, body: url.includes('/my-assigned') ? page(2) : page(4) }));

  const mine = await s.service.fetchMyAssignedReports({ estados: ['asignado', 'en_atencion'], page: 2 });
  assert.equal(calls[0].url, `${APP_BASE_URL}/citizen-reports/my-assigned?estado=asignado%2Cen_atencion&page=2&limit=20`);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer jwt-token');
  assert.equal(mine.data[0].thumbnail, 'http://10.20.138.148:4000/uploads/x_th.webp');

  await s.service.fetchTenantReports({ estados: ['pendiente'], tenantId: 3 });
  assert.equal(calls[1].url, `${APP_BASE_URL}/citizen-reports?estado=pendiente&tenantId=3&page=1&limit=20`);

  assert.equal(await s.service.fetchOpenReportCount({ isAdmin: true, tenantId: 3 }), 6, 'asignados + por asignar');
  assert.equal(await s.service.fetchOpenReportCount({ isAdmin: false, tenantId: 3 }), 2);
  assert.ok(calls.slice(2).every((call) => call.url.includes('limit=1')), 'el badge solo pide el total');
});

test('detalle y acciones usan los endpoints y cuerpos del contrato', async () => {
  const s = setupService();
  const calls = installFetch((url, init) => {
    if (init.method === 'GET' && url.endsWith('/citizen-reports/9')) {
      return {
        status: 200,
        body: { report: { id: 9, estado: 'asignado', thumbnail: null, arbol: { id: TREE_ID, codigo: null }, problemas: [], fotos: [
          { id: 1, orden: 0, url: 'http://localhost:4000/uploads/f.webp', variants: { md: 'http://localhost:4000/uploads/f_md.webp', th: 'http://localhost:4000/uploads/f_th.webp', mb: 'http://localhost:4000/uploads/f_mb.webp' } },
        ] } },
      };
    }
    if (url.includes('/user-tenants?tenantId=3')) {
      return { status: 200, body: { assignments: [
        { userId: 'u2', userName: 'Zoila', userEmail: 'z@x.ec' },
        { userId: 'u1', userName: 'Ana', userEmail: 'a@x.ec' },
        { userId: 'u2', userName: 'Zoila', userEmail: 'z@x.ec' },
      ] } };
    }
    return { status: 200, body: { action: 'updated' } };
  });

  const detail = await s.service.fetchReportDetail(9);
  assert.equal(detail.fotos[0].url, 'http://10.20.138.148:4000/uploads/f.webp');
  assert.equal(detail.fotos[0].variants.md, 'http://10.20.138.148:4000/uploads/f_md.webp');

  await s.service.updateReportStatus(9, 'en_atencion', '  ');
  await s.service.updateReportStatus(9, 'resuelto', ' Rama podada ');
  await s.service.assignReport(9, 'u1', 'alta');
  await s.service.discardReport(9, 'Duplicado');
  const writes = calls.filter((call) => call.init.method === 'PUT').map((call) => [call.url.replace(APP_BASE_URL, ''), JSON.parse(call.init.body)]);
  assert.deepEqual(writes, [
    ['/citizen-reports/9/status', { estado: 'en_atencion' }],
    ['/citizen-reports/9/status', { estado: 'resuelto', notaResolucion: 'Rama podada' }],
    ['/citizen-reports/9/assign', { userId: 'u1', prioridad: 'alta' }],
    ['/citizen-reports/9/discard', { motivo: 'Duplicado' }],
  ]);

  const users = await s.service.fetchTenantUsers(3);
  assert.deepEqual(users.map((u) => u.userId), ['u1', 'u2'], 'únicos y ordenados por nombre');
});

// ---- Resolución remota del QR ---------------------------------------------------------------

const setupQr = ({ localRows = [], online = true } = {}) => {
  const stack = loadApiStack();
  return loadTypescript('src/modules/qr/data/qrService.ts', {
    '../../database/config': { getDb: () => ({ select: () => ({ from: () => ({ where: () => ({ limit: async () => localRows }) }) }) }) },
    '../../../db/schema': { tb_arbol: { id_a: 'id_a', codigo: 'codigo' } },
    'drizzle-orm': { eq: (column, value) => ({ column, value }) },
    '@env': { QR_URL_PREFIXES: 'tree,loja' },
    '@config/apiConfig': stack.apiConfigModule,
    '@utils/apiUtils': stack.apiUtils,
    '@utils/networkService': { hasInternetConnection: async () => online },
  });
};

test('QR: primero la base local; si no está, el servidor (200 y 409 con found)', async () => {
  const calls = installFetch((url) => {
    if (url.endsWith('/tree/resolve/L-200')) return { status: 200, body: { found: true, tree: { id: TREE_ID, code: 'L-200' } } };
    if (url.endsWith('/tree/resolve/L-409')) return { status: 409, body: { found: true, tree: { id: TREE_ID, code: 'L-409' }, paths: null } };
    return { status: 404, body: { found: false } };
  });

  const local = setupQr({ localRows: [{ id: 'local-id', code: 'L-1' }] });
  assert.deepEqual(await local.processQRCode('https://arbolec.ec/ec/loja/L-1'), { id: 'local-id', code: 'L-1' });
  assert.equal(calls.length, 0, 'encontrado localmente: no consulta el servidor');

  const remote = setupQr();
  assert.deepEqual(await remote.processQRCode('https://arbolec.ec/tree/L-200'), { id: TREE_ID, code: 'L-200' });
  assert.deepEqual(await remote.processQRCode('https://arbolec.ec/tree/L-409'), { id: TREE_ID, code: 'L-409' });
  assert.equal(await remote.processQRCode('https://arbolec.ec/tree/NO-EXISTE'), null);
  assert.equal(calls[0].url, `${APP_BASE_URL}/tree/resolve/L-200`);

  const offline = setupQr({ online: false });
  const before = calls.length;
  assert.equal(await offline.processQRCode('https://arbolec.ec/tree/L-200'), null);
  assert.equal(calls.length, before, 'sin conexión no intenta la red');
});

// ---- Notificaciones push --------------------------------------------------------------------

const setupNotifications = ({ token = 'jwt', publicMode = false, navReady = false, currentRoot = 'Splash', lastResponse = null } = {}) => {
  const calls = [];
  const navigations = [];
  const state = { token, publicMode, navReady, currentRoot, lastResponse, handler: null, received: null, responded: null, badgeRefreshes: 0, channels: [] };
  const Notifications = {
    AndroidImportance: { DEFAULT: 3, HIGH: 4 },
    setNotificationHandler: (handler) => { state.handler = handler; },
    setNotificationChannelAsync: async (id, options) => { calls.push(`channel:${id}`); state.channels.push({ id, ...options }); },
    getPermissionsAsync: async () => { calls.push('getPermissions'); return { granted: false, canAskAgain: true }; },
    requestPermissionsAsync: async () => { calls.push('requestPermissions'); return { granted: true }; },
    getExpoPushTokenAsync: async (options) => { calls.push(`pushToken:${options?.projectId}`); return { data: 'ExponentPushToken[abc]' }; },
    addNotificationReceivedListener: (listener) => { state.received = listener; return { remove() {} }; },
    addNotificationResponseReceivedListener: (listener) => { state.responded = listener; return { remove() {} }; },
    getLastNotificationResponse: () => state.lastResponse,
    clearLastNotificationResponse: () => { calls.push('clearLast'); state.lastResponse = null; },
  };
  const fetchCalls = installFetch(() => ({ status: 200, body: { ok: true } }));
  const mod = loadTypescript('src/services/NotificationService.ts', {
    'react-native': { Platform: { OS: 'android' } },
    'expo-device': { isDevice: true },
    'expo-constants': { expoConfig: { extra: { eas: { projectId: 'eas-project' } } } },
    '@config/apiConfig': { API_CONFIG: { SYNC: { PUSH_TOKEN: `${APP_BASE_URL}/app-user/push-token` } } },
    '@utils/storage': { StorageService: { getToken: async () => state.token, getPublicMode: async () => state.publicMode } },
    '@sync/LocalVersionStore': { LocalVersionStore: { invalidate: async () => {} } },
    '@sync/SyncCoordinator': { SyncCoordinator: { sync: async () => {} } },
    '@navigation/navigationRef': {
      navigationRef: {
        isReady: () => state.navReady,
        getRootState: () => ({ index: 0, routes: [{ name: state.currentRoot }] }),
        navigate: (...args) => navigations.push(args),
      },
    },
    '@store/index': { useCitizenReportBadgeStore: { getState: () => ({ refresh: async () => { state.badgeRefreshes += 1; } }) } },
    'expo-notifications': Notifications,
  });
  return { mod, calls, navigations, state, fetchCalls };
};

const response = (identifier, data) => ({ notification: { request: { identifier, content: { data } } } });

test('registro push: canales antes del permiso, projectId de EAS y un envío por sesión', async () => {
  const n = setupNotifications();
  await n.mod.registerForPushNotifications();
  assert.deepEqual(n.calls, ['channel:catalog-updates', 'channel:citizen-reports', 'getPermissions', 'requestPermissions', 'pushToken:eas-project']);
  assert.equal(n.fetchCalls.length, 1);
  assert.equal(n.state.channels[1].importance > n.state.channels[0].importance, true);
  assert.ok(n.state.channels.every(channel => channel.name.startsWith('ArbolEC') && channel.description && channel.lightColor === '#A0E67E'));
  assert.ok(n.state.channels.every(channel => !Object.hasOwn(channel, 'sound')), 'los canales usan el sonido del sistema sin buscar un archivo nativo llamado default');
  assert.equal(n.fetchCalls[0].init.method, 'PATCH');
  assert.equal(n.fetchCalls[0].init.headers.Authorization, 'Bearer jwt');
  assert.deepEqual(JSON.parse(n.fetchCalls[0].init.body), { token: 'ExponentPushToken[abc]' });

  await n.mod.registerForPushNotifications();
  assert.equal(n.fetchCalls.length, 1, 'misma sesión: no se repite');

  const testMode = setupNotifications({ publicMode: true });
  await testMode.mod.registerForPushNotifications();
  assert.equal(testMode.fetchCalls.length, 0, 'modo pruebas no registra token');
});

test('arranque en frío desde la notificación: el Splash recibe el reporte una sola vez', async () => {
  const n = setupNotifications({ lastResponse: response('n1', { type: 'citizen_report_assigned', reportId: '42', screen: 'AssignedReports' }) });
  n.mod.setupNotificationHandlers();
  await flush();
  assert.ok(n.calls.includes('clearLast'), 'se limpia para no reabrirla en el próximo arranque');
  assert.equal(n.navigations.length, 0, 'la navegación aún no está lista');

  const intent = n.mod.consumePendingNotificationIntent();
  assert.deepEqual(intent, { screen: 'AssignedReportDetail', params: { reportId: 42 } });
  assert.equal(n.mod.consumePendingNotificationIntent(), null);
  assert.deepEqual(n.mod.notificationIntentToDrawerParams(intent), { screen: 'AssignedReportDetail', params: { reportId: 42 }, initial: false });
  // "Ver detalle completo" de la ficha QR sin sesión: la misma cola que el push, consumida tras el login.
  n.mod.setPendingNavigationIntent({ screen: 'TreeList', params: { focusTreeId: 'tree-1', focusCode: 'LOJ-1' } });
  const treeIntent = n.mod.consumePendingNotificationIntent();
  assert.deepEqual(n.mod.notificationIntentToDrawerParams(treeIntent), { screen: 'TreeList', params: { focusTreeId: 'tree-1', focusCode: 'LOJ-1' }, initial: false });
  assert.equal(n.mod.consumePendingNotificationIntent(), null);

  n.state.responded(response('n1', { type: 'citizen_report_assigned', reportId: 42 }));
  await flush();
  assert.equal(n.mod.consumePendingNotificationIntent(), null, 'el mismo toque no se procesa dos veces');
});

test('toque con la app abierta: abre el detalle o pide login', async () => {
  const n = setupNotifications({ navReady: true, currentRoot: 'AppDrawer' });
  n.mod.setupNotificationHandlers();
  n.state.responded(response('n2', { type: 'citizen_report_new', reportId: 7, treeId: TREE_ID }));
  await flush();
  assert.deepEqual(n.navigations, [['AppDrawer', { screen: 'AssignedReportDetail', params: { reportId: 7 }, initial: false }]]);

  n.state.responded(response('n3', { type: 'catalog_update', resource: 'species' }));
  await flush();
  assert.equal(n.navigations.length, 1, 'otros tipos no navegan');

  const loggedOut = setupNotifications({ navReady: true, currentRoot: 'MainTabs', token: null });
  loggedOut.mod.setupNotificationHandlers();
  loggedOut.state.responded(response('n4', { type: 'citizen_report_assigned' }));
  await flush();
  assert.deepEqual(loggedOut.navigations, [['MainTabs', { screen: 'Login' }]]);
  assert.deepEqual(loggedOut.mod.consumePendingNotificationIntent(), { screen: 'AssignedReports' }, 'queda para después del login');
});

test('en primer plano: el push de reportes se oculta sin sesión y actualiza el badge', async () => {
  const n = setupNotifications({ token: null });
  n.mod.setupNotificationHandlers();
  const notification = (data) => ({ request: { content: { data } } });

  const hidden = await n.state.handler.handleNotification(notification({ type: 'citizen_report_new' }));
  assert.equal(hidden.shouldShowBanner, false);
  const catalog = await n.state.handler.handleNotification(notification({ type: 'catalog_update' }));
  assert.equal(catalog.shouldShowBanner, true);

  n.state.token = 'jwt';
  const shown = await n.state.handler.handleNotification(notification({ type: 'citizen_report_assigned' }));
  assert.equal(shown.shouldShowBanner, true);

  n.state.received(notification({ type: 'citizen_report_assigned', reportId: 1 }));
  assert.equal(n.state.badgeRefreshes, 1);
});

// ---- Badge del menú -------------------------------------------------------------------------

test('badge: respeta el TTL, une pedidos simultáneos y conserva el valor ante fallos', async () => {
  let requests = 0;
  let fail = false;
  const { useCitizenReportBadgeStore: store } = loadTypescript('src/store/slices/citizenReportBadgeSlice.ts', {
    zustand,
    '@modules/citizenReport/data/citizenReportService': {
      fetchOpenReportCount: async ({ isAdmin, tenantId }) => {
        requests += 1;
        if (fail) throw new Error('500');
        return isAdmin && tenantId === 3 ? 4 : 1;
      },
    },
    '@modules/auth/data/authService': { isAdmin: () => true, getTenantIdFromRawToken: () => 3 },
    '@utils/storage': { StorageService: { getToken: async () => 'jwt', getPublicMode: async () => false } },
    '@utils/networkService': { hasInternetConnection: async () => true },
  });

  await Promise.all([store.getState().refresh(), store.getState().refresh()]);
  assert.equal(requests, 1);
  assert.equal(store.getState().count, 4);

  await store.getState().refresh();
  assert.equal(requests, 1, 'dentro del TTL no vuelve a pedir');

  fail = true;
  await store.getState().refresh({ force: true });
  assert.equal(store.getState().count, 4, 'un fallo no borra el último conteo');

  store.getState().reset();
  assert.equal(store.getState().count, 0);
});
