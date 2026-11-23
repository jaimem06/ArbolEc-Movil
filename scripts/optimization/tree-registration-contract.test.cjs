'use strict';
/**
 * Contrato del registro de árboles de punta a punta con el código real de la app:
 * registerService (register-complete + fotos), localTreeService (guardar borrador, sincronizar
 * pending_full / pending_photos / pending_update) y TreeApiService (edición), contra un backend
 * simulado con las respuestas de `develop` (permisos por asignación) y de producción (`main`).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const drizzleOrm = require('drizzle-orm');
const { loadTypescript } = require('./load-typescript.cjs');
const { adaptToExpoSqlite, createOrm, loadRuntimeMigration, loadSchemaModules } = require('./schema-harness.cjs');

const BASE = 'https://api.test/app2';
const API_CONFIG = {
  BASE_URL: BASE,
  METADATA: { CATEGORY_TYPES: `${BASE}/category-type` },
  TAXONOMY: {
    FAMILY: `${BASE}/family`, FAMILY_REGISTER: `${BASE}/family/register-family`,
    SPECIE_REGISTER: `${BASE}/specie/register-specie`, SPECIE_BY_FAMILY: id => `${BASE}/specie/filter-family/${id}`,
    PSEUDONYM_REGISTER_BATCH: `${BASE}/pseudonym/register-pseudonym-batch`,
  },
  GEO: { SITE_REGISTER: `${BASE}/site/register-site` },
  TREE: {
    REGISTER_COMPLETE: `${BASE}/tree/register-complete`,
    UPDATE: id => `${BASE}/tree/update-tree/${id}`,
    FEATURE_GET: id => `${BASE}/feature/${id}`,
    FEATURE_UPDATE: id => `${BASE}/feature/update-feature/${id}`,
    INCONVENIENCE_UPDATE: id => `${BASE}/inconvenience/update-inconvenience/${id}`,
    PHOTO_UPLOAD: id => `${BASE}/tree-photos/upload/${id}`,
    PHOTO_LIST: id => `${BASE}/tree-photos/${id}`,
    PHOTO_DELETE: id => `${BASE}/tree-photos/${id}`,
    PHOTO_SET_PRINCIPAL: id => `${BASE}/tree-photos/${id}/principal`,
  },
};

const CATEGORY_TYPES = [
  ...['calidadRaiz', 'calidadFuste', 'calidadCorteza', 'calidadRamas', 'calidadHojas', 'calidadCima', 'calidadCopa']
    .map((key, i) => ({ id_ctgT: 10 + i, idCategoria: 1, key, descripcion: key, enum: '[{"id":1,"value":"Buena"}]' })),
  ...['rsgoCaida', 'rsgoAfeccionConstr', 'rsgoInterfCirculacion', 'rsgoRedesElectricas', 'rsgoInfraestructura']
    .map((key, i) => ({ id_ctgT: 30 + i, idCategoria: 5, key, descripcion: key, enum: '[{"id":1,"value":"Bajo"}]' })),
  { id_ctgT: 40, idCategoria: 7, key: 'nivelRiesgoGeneral', descripcion: 'Nivel de riesgo', enum: '[{"id":1,"value":"Bajo"}]' },
  { id_ctgT: 60, idCategoria: 4, key: 'probFisicos', descripcion: 'Raíces expuestas', enum: null },
];

const photoUri = i => `file:///cache/foto-${i}.jpg`;
const form = (extra = {}) => ({
  familia: 'Moraceae', familiaId: 1, especie: 'Ficus benjamina', especieId: 1, nombreComun: 'Ficus', nombreComunId: 10,
  sitio: 'Parque Central', ejeVerde: 'Parque', ejeVerdeId: 1, emplazamiento: 'Vereda', emplazamientoId: 5,
  estadoActual: 'Vivo', estadoRegistro: 'No verificado', colector: 'Juan Pérez', comentario: 'Prueba de contrato',
  photoUris: [1, 2, 3, 4, 5].map(photoUri), principalPhotoIndex: 1, referencia_ubicacion: 'Frente a la iglesia',
  prioridadAtencion: 'Baja', altitud: '2100', lat: '-3.993', lng: '-79.204', circunferencia: '80', diametro: '25',
  alturaTotal: '12', alturaComercial: '4', copaNS: '6', copaEO: '5', bifurcaciones: '1', inclArbol: '5', compInclArbol: '0',
  follaje: 'Denso', madurez: 'Adulto', floracion: 'No', fructificacion: 'No', rectitud: 'Recto', espacioCrec: 'Amplio',
  fitosanitario: { raiz: 'Buena', fuste: 'Buena', corteza: 'Buena', ramas: 'Buena', hojas: 'Buena', cima: 'Buena', copa: 'Buena' },
  tipoEnfermedad: '', enfermedades: '', ubicEnfermedades: '', plagas: '', ubicPlagas: '', problemasFisicos: 'Raíces expuestas',
  nivelRiesgoGeneral: 'Bajo', riesgos: { caida: 'Bajo', construcciones: 'Bajo', circulacion: 'Bajo', redesAereas: 'Bajo', danoRaices: 'Bajo', otros: '' },
  acciones: '', duracionRegistroSeg: 300, ...extra,
});
const FRESH_CODE = { googleCode: '67F9XQ8X+XX', googleCodeSuffix: null, codigoFinal: '67F9XQ8X+XX', pendingLocalOccupiedSuffixes: [] };

/** Backend simulado: las mismas rutas y formas de respuesta que develop y main (idénticas en el alta). */
function createBackend(variant) {
  const requests = [];
  const state = { nextTree: 1, photos: {}, registerResponse: null, photoUploadStatus: 200, updateTreeStatus: 200 };
  const json = (status, body) => ({
    ok: status >= 200 && status < 300, status, statusText: String(status),
    text: async () => JSON.stringify(body), json: async () => body,
  });
  const fetch = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    const path = new URL(url).pathname.replace('/app2', '');
    const body = init.body ? JSON.parse(init.body) : null;
    requests.push({ method, path, body, headers: init.headers || {} });
    if (!init.headers?.Authorization && !init.headers?.authorization) return json(401, { auth: false, message: 'Acceso no autorizado. Proporcione JWT.' });

    if (method === 'GET' && path === '/category-type') return json(200, { auth: true, total: CATEGORY_TYPES.length, res: CATEGORY_TYPES });
    if (method === 'POST' && path === '/tree/register-complete') {
      if (state.registerResponse) return json(state.registerResponse.status, state.registerResponse.body);
      for (const field of ['lat', 'lng', 'specieId', 'sitio']) if (body[field] == null || body[field] === '') return json(400, { action: 'error', message: `Se requiere ${field}` });
      const id = `srv-${state.nextTree++}`;
      const code = `${String(body.googleCode).toUpperCase()}${body.googleCodeSuffix ?? ''}`;
      return json(200, {
        action: 'created', ok: true,
        tree: { id, codigo: code, codeMode: 'PLUS_CODE', idSitioSeccion: 1, idParroquia: 3, referencia_ubicacion: body.referencia_ubicacion },
        googleCode: String(body.googleCode).toUpperCase(), googleCodeSuffix: body.googleCodeSuffix ?? null, codigoFinal: code,
        codeConflictWarning: null, site: { idSitio: 1, idSitioTenant: 1, idSitioSeccion: 1, message: 'Sitio y sección ya existentes' },
        geo: { detected: true, parish: { id: 3 }, canton: { id: 1 } }, operationReport: { action: 'created', treeId: id, report: {} },
      });
    }
    if (method === 'POST' && path === '/pseudonym/register-pseudonym-batch') return json(200, { actions: [{ typeAction: 'created', id: 77 }] });
    if (method === 'GET' && path.startsWith('/tree-photos/')) return json(200, { photos: state.photos[path.slice('/tree-photos/'.length)] || [] });
    if (method === 'PATCH' && path.endsWith('/principal')) {
      // Producción (main) no tiene esta ruta: Express responde 404 genérico.
      return variant === 'main' ? json(404, { message: 'Not Found' }) : json(200, { updated: true, message: 'Foto principal actualizada' });
    }
    if (method === 'DELETE' && path.startsWith('/tree-photos/')) return json(200, { deleted: true });
    if (method === 'GET' && path.startsWith('/feature/')) return json(404, { message: 'Árbol no encontrado' });
    if (method === 'PUT' && path.startsWith('/tree/update-tree/')) {
      if (state.updateTreeStatus !== 200) return json(state.updateTreeStatus, { error: 'updateNotAllowed', message: 'Tu asignación no permite actualizar árboles de esta institución.', userMessage: 'No tienes permiso para actualizar árboles de esta institución. Contacta al administrador.' });
      // develop: validateUpdateTree exige siteSectionId entero ≥ 1 (o null/ausente).
      if (variant === 'develop' && 'siteSectionId' in body && body.siteSectionId !== null && !(Number.isInteger(body.siteSectionId) && body.siteSectionId >= 1)) {
        return json(400, { validation: false, errors: [{ msg: 'El siteSectionId debe ser un ID válido' }] });
      }
      return json(200, { action: 'updated', data: { id_a: path.split('/').pop() } });
    }
    if (method === 'POST' && path === '/site/register-site') {
      if (!body.sitio || !body.acronimoSitio) return json(400, { validation: false, error: 'Bad Request', message: 'Existen campos que son obligatorios' });
      return json(200, { message: 'Acción realizada', action: { typeAction: 'existing', message: 'Sitio y sección ya existentes', idSitio: 1, idSitioTenant: 1, idSitioSeccion: 1, idTipoZona: body.idTipoZona ?? 1, idTipoSitio: body.idTipoSitio ?? 5 } });
    }
    if (method === 'POST' && path.startsWith('/feature/update-feature/')) return json(200, { action: 'updated', data: {} });
    if (method === 'POST' && path.startsWith('/inconvenience/update-inconvenience/')) return json(200, { action: 'updated', data: {} });
    return json(404, { message: 'Not Found' });
  };
  const uploads = [];
  const postMultipart = async (url, formData, options) => {
    const treeId = url.split('/').pop();
    const parts = formData._parts;
    uploads.push({ treeId, parts, headers: options.headers });
    if (state.photoUploadStatus !== 200) return { status: state.photoUploadStatus, ok: false, text: 'Server Error', body: { message: 'Server Error' } };
    const files = parts.filter(([name]) => name === 'photos');
    const principalIndex = Number(parts.find(([name]) => name === 'principalIndex')?.[1] ?? 0);
    const photos = files.map(([, file], i) => ({ id_tp: 100 + i, url: `${BASE}/tree-photos/proxy/trees/${treeId}_${i}.webp`, es_principal: i === principalIndex, filename: file.name }));
    state.photos[treeId] = [...(state.photos[treeId] || []), ...photos];
    return { status: 200, ok: true, text: '', body: { saved: true, message: `${photos.length} foto(s) guardada(s)`, photos } };
  };
  return { variant, requests, uploads, state, fetch, postMultipart };
}

class FakeFormData { constructor() { this._parts = []; } append(name, value) { this._parts.push([name, value]); } }

function setup(variant = 'develop') {
  const database = new DatabaseSync(':memory:');
  const schema = loadSchemaModules();
  loadRuntimeMigration(schema).runSchemaSyncMigrations(adaptToExpoSqlite(database));
  database.exec(`
    INSERT INTO tb_familia (id_f, nombre) VALUES (1, 'Moraceae');
    INSERT INTO tb_especie (id_e, nombre_cientifico, idFamilia) VALUES (1, 'Ficus benjamina', 1);
    INSERT INTO tb_tipo_zona (id_tz, nombre, slug, por_defecto) VALUES (1, 'Parque', 'parque', 1);
    INSERT INTO tb_tipo_sitio (id_ts, nombre, slug, por_defecto) VALUES (5, 'Vereda', 'vereda', 1);
    INSERT INTO tb_sitio (id_s, nombre, estado_validacion) VALUES (1, 'Parque Central', 'pendiente');
  `);
  const orm = createOrm(database);
  const backend = createBackend(variant);
  const { eq, sql } = drizzleOrm;
  const { tb_especie } = schema['./schema/especie'];
  const { tb_familia } = schema['./schema/familia'];
  const { tb_sitio } = schema['./schema/sitio'];

  const storage = { StorageService: {
    getSelectedTenantId: async () => 7, getPublicMode: async () => false, getEventId: async () => null,
    getSelectedTenant: async () => ({ tenantId: 7, tenantSlug: 'loja', tenantName: 'Loja' }),
  } };
  const secure = { getToken: async () => 'jwt-de-prueba' };
  const sessionGuard = { handleAccountDisabledResponse: () => false };
  const apiErrorCodes = loadTypescript('src/utils/apiErrorCodes.ts', {});
  const apiUtils = loadTypescript('src/utils/apiUtils.ts', {
    '@modules/auth/data/secureStorage': secure, '@config/apiConfig': { API_CONFIG }, '@services/sessionGuard': sessionGuard,
  });
  const registrationStatus = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/utils/registrationStatus.ts', {});
  const photoPrincipal = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/photoPrincipal.ts', {});
  const selectService = { isUnconfirmedCatalogId: id => id == null || id < 0 };
  const base = 'src/modules/drawer/presentation/screens/';
  const registerService = loadTypescript(`${base}RegisterTree/data/registerService.ts`, {
    '../../../../../../config/apiConfig': { API_CONFIG }, '@utils/storage': storage, '@modules/auth/data/secureStorage': secure,
    '@modules/database/config': { getDb: () => orm }, '@utils/apiUtils': apiUtils, '@utils/apiErrorCodes': apiErrorCodes,
    '@services/sessionGuard': sessionGuard, '@utils/treeCodeResolver': {}, '@db/schema/sitio': schema['./schema/sitio'],
    'drizzle-orm': drizzleOrm, '../types': {}, './photoPrincipal': photoPrincipal, '../utils/registrationStatus': registrationStatus,
    './selectService': selectService, '@utils/multipartUpload': { postMultipart: (...args) => backend.postMultipart(...args) },
  });
  const treeApiService = loadTypescript(`${base}TreeList/data/TreeApiService.ts`, {
    '../../../../../../config/apiConfig': { API_CONFIG }, '@modules/auth/data/secureStorage': secure,
    '../../../../../../utils/networkService': { hasInternetConnection: async () => true }, '@utils/storage': storage,
    '../../RegisterTree/types': {}, '../../RegisterTree/utils/registrationStatus': registrationStatus,
    '../../RegisterTree/data/registerService': registerService, '@utils/apiErrorCodes': apiErrorCodes, '@services/sessionGuard': sessionGuard,
  });
  const localSelectService = {
    getLocalZoneTypes: async () => [{ id: 1, nombre: 'Parque' }], getLocalSiteTypes: async () => [{ id: 5, nombre: 'Vereda' }],
    markLocalSiteVerifiedByName: async name => { await orm.update(tb_sitio).set({ estado_validacion: 'verificado' }).where(eq(tb_sitio.nombre, name.trim())); },
    findLocalSpecieByName: async name => {
      const [row] = await orm.select({ id: tb_especie.id_e, familyId: tb_especie.idFamilia, familyName: tb_familia.nombre, estadoValidacion: tb_especie.estado_validacion, habilitado: tb_especie.habilitado })
        .from(tb_especie).leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f)).where(eq(sql`lower(${tb_especie.nombre_cientifico})`, name.trim().toLowerCase())).limit(1);
      return row ? { ...row, habilitado: Boolean(row.habilitado) } : undefined;
    },
  };
  const localTreeService = loadTypescript(`${base}RegisterTree/data/localTreeService.ts`, {
    '../../../../../database/config': { getDb: () => orm }, '../../../../../../db/schema/local_drafts': schema['./schema/local_drafts'],
    '../../../../../../db/schema': { tb_especie, tb_familia }, '../types': {}, '../utils/registrationStatus': registrationStatus,
    './treeStatusService': { markServerTreeDisabledLocally: async () => {} }, './photoPrincipal': photoPrincipal,
    './registerService': registerService, '@utils/apiUtils': apiUtils, '@utils/apiErrorCodes': apiErrorCodes,
    '../../TreeList/data/TreeApiService': treeApiService, './localSelectService': localSelectService, './selectService': selectService,
    '@services/treeSyncRetryService': { deriveSyncHealth: () => ({ state: 'ok' }) }, 'drizzle-orm': drizzleOrm,
    'expo-file-system/legacy': { documentDirectory: 'file:///doc/', getInfoAsync: async () => ({ exists: true }), makeDirectoryAsync: async () => {}, copyAsync: async () => {} },
    '@utils/storage': storage, '@utils/plusCode': { generatePlusCodeFromStrings: () => FRESH_CODE.googleCode },
    '@utils/treeCodeResolver': { resolveLocalTreeCode: async () => FRESH_CODE, SUFFIX_ORDER: [null, ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')] },
    '../../../../../../db/schema/arbol': schema['./schema/arbol'],
  });
  const classify = loadTypescript('src/utils/classifySyncError.ts', { './apiUtils': apiUtils, './apiErrorCodes': apiErrorCodes });
  const localRow = () => { const row = database.prepare('SELECT * FROM tb_arbol_local').get(); return row ? { ...row } : null; };
  const siteState = () => database.prepare(`SELECT estado_validacion FROM tb_sitio WHERE nombre = 'Parque Central'`).get().estado_validacion;
  return { database, backend, registerService, localTreeService, treeApiService, classify, localRow, siteState };
}

// `__DEV__` es un global de React Native: en release vale false.
const withGlobals = async (backend, run) => {
  const previous = { fetch: globalThis.fetch, FormData: globalThis.FormData, dev: globalThis.__DEV__ };
  globalThis.fetch = backend.fetch; globalThis.FormData = FakeFormData; globalThis.__DEV__ = false;
  try { return await run(); } finally { globalThis.fetch = previous.fetch; globalThis.FormData = previous.FormData; globalThis.__DEV__ = previous.dev; }
};

for (const variant of ['develop', 'main']) {
  test(`[${variant}] el alta en línea envía register-complete con el contrato del backend y sube las fotos con su principal`, async () => {
    const s = setup(variant);
    try {
      const result = await withGlobals(s.backend, () => s.registerService.submitFullRegistration(form(), FRESH_CODE, { requirePhotoUpload: true, clientRequestId: '0f4f5bb2-5b6d-4c5d-9d3a-4d1d4a0a1b2c' }));
      assert.equal(result.treeId, 'srv-1');
      assert.equal(result.codigoFinal, '67F9XQ8X+XX');
      assert.equal(result.confirmedPhotoCount, 5);
      const register = s.backend.requests.find(r => r.path === '/tree/register-complete');
      assert.equal(register.headers.Authorization, 'Bearer jwt-de-prueba');
      assert.equal(register.headers['Content-Type'], 'application/json');
      const body = register.body;
      assert.equal(body.lat, '-3.993'); assert.equal(body.lng, '-79.204');
      assert.equal(body.specieId, 1);
      assert.deepEqual([body.sitio, body.acronimoSitio, body.seccion, body.idTipoZona, body.idTipoSitio], ['Parque Central', 'GPS', 'S1', 1, 5]);
      assert.equal(body.modoCodigoPlusCode, true);
      assert.equal(body.clientRequestId, '0f4f5bb2-5b6d-4c5d-9d3a-4d1d4a0a1b2c');
      assert.equal(body.googleCode, '67F9XQ8X+XX');
      assert.equal(body.vivo, true); assert.equal(body.arbolVerificado, false); assert.equal(body.estadoRegistro, 'no_verificado');
      assert.equal(body.dap, '25'); assert.equal(body.ht, '12'); assert.equal(body.cap, '80'); assert.equal(body.hc, '4');
      assert.equal(body.duracionRegistroSeg, 300);
      // Inconvenientes: enums por id de tipo y los multiselección por descripción del catálogo.
      const keys = Object.keys(body.inconveniences);
      assert.ok(keys.includes('calidadRaiz_10') && keys.includes('rsgoCaida_30') && keys.includes('nivelRiesgoGeneral_40') && keys.includes('probFisicos_60'), keys.join(','));
      assert.ok(!('x-tenant-id' in register.headers), 'el tenant va en el JWT, no en cabecera');
      // Fotos: una sola subida multipart con las 5 fotos y la principal marcada por índice (sin PATCH).
      assert.equal(s.backend.uploads.length, 1);
      const upload = s.backend.uploads[0];
      assert.equal(upload.treeId, 'srv-1');
      assert.equal(upload.parts.filter(([name]) => name === 'photos').length, 5);
      assert.deepEqual(upload.parts.find(([name]) => name === 'principalIndex'), ['principalIndex', '1']);
      assert.deepEqual(upload.parts[0][1], { uri: photoUri(1), name: 'foto-1.jpg', type: 'image/jpeg' });
      assert.equal(upload.headers.Authorization, 'Bearer jwt-de-prueba');
      assert.equal(s.backend.requests.filter(r => r.method === 'PATCH').length, 0);
      // El nombre común pendiente (id local) se registra tras el árbol con el id de especie del servidor.
      const pseudonym = s.backend.requests.find(r => r.path === '/pseudonym/register-pseudonym-batch');
      assert.equal(pseudonym, undefined, 'nombreComunId=10 es un id del servidor: no se re-registra');
    } finally { s.database.close(); }
  });

  test(`[${variant}] un borrador guardado sin conexión se sincroniza como alta y queda synced con el código del servidor`, async () => {
    const s = setup(variant);
    try {
      const id = await s.localTreeService.saveLocalTree(form(), FRESH_CODE);
      let row = s.localRow();
      assert.equal(row.syncStatus, 'pending_full'); assert.equal(row.tenantId, 7); assert.equal(row.sincronizado, 0);
      assert.equal(JSON.parse(row.foto).length, 5);
      assert.equal(s.siteState(), 'pendiente');
      await withGlobals(s.backend, () => s.localTreeService.syncLocalTree(id));
      row = s.localRow();
      assert.equal(row.syncStatus, 'synced'); assert.equal(row.sincronizado, 1);
      assert.equal(row.remoteTreeId, 'srv-1'); assert.equal(row.codigo, '67F9XQ8X+XX'); assert.equal(row.codigoFinal, '67F9XQ8X+XX');
      assert.equal(JSON.parse(row.syncedPhotoUris).length, 5);
      assert.equal(s.siteState(), 'verificado', 'el sitio creado en campo se promueve al existir en el servidor');
      const register = s.backend.requests.find(r => r.path === '/tree/register-complete');
      assert.equal(register.body.clientRequestId, row.id_a, 'la clave de idempotencia es el id_a del borrador');
      assert.equal(s.backend.uploads.length, 1);
    } finally { s.database.close(); }
  });

  test(`[${variant}] si fallan las fotos el árbol queda pending_photos y el reintento no duplica la subida`, async () => {
    const s = setup(variant);
    try {
      const id = await s.localTreeService.saveLocalTree(form(), FRESH_CODE);
      s.backend.state.photoUploadStatus = 500;
      await assert.rejects(withGlobals(s.backend, () => s.localTreeService.syncLocalTree(id)), err => err.name === 'PendingPhotoUploadError');
      let row = s.localRow();
      assert.equal(row.syncStatus, 'pending_photos'); assert.equal(row.remoteTreeId, 'srv-1');
      assert.equal(JSON.parse(row.photoUploadState).expectedPhotoCount, 5);
      // Segundo intento: el servidor ya tiene las 5 fotos (respuesta perdida) → no se re-sube.
      s.backend.state.photoUploadStatus = 200;
      s.backend.state.photos['srv-1'] = [1, 2, 3, 4, 5].map(i => ({ id_tp: i, url: `${BASE}/tree-photos/proxy/trees/x_${i}.webp`, es_principal: i === 2 }));
      await withGlobals(s.backend, () => s.localTreeService.syncLocalTree(id));
      row = s.localRow();
      assert.equal(row.syncStatus, 'synced');
      assert.equal(s.backend.uploads.length, 1, 'solo la subida fallida original');
      assert.equal(s.backend.requests.filter(r => r.path === '/tree/register-complete').length, 1, 'register-complete no se repite');
    } finally { s.database.close(); }
  });

  test(`[${variant}] la edición de un árbol sincronizado usa update-tree y register-site con el contrato vigente`, async () => {
    const s = setup(variant);
    try {
      await s.localTreeService.saveSyncedLocalTree(form(), { treeId: 'srv-9', codigoFinal: '67F9XQ8X+XX', googleCode: '67F9XQ8X+XX', googleCodeSuffix: null, codeMode: 'PLUS_CODE' });
      const id = s.localRow().idInterno;
      await s.localTreeService.updateLocalTree(id, form({ comentario: 'Editado', alturaTotal: '13' }), FRESH_CODE, { preserveCode: true });
      assert.equal(s.localRow().syncStatus, 'pending_update');
      await withGlobals(s.backend, () => s.localTreeService.syncLocalTree(id));
      assert.equal(s.localRow().syncStatus, 'synced');
      const update = s.backend.requests.find(r => r.method === 'PUT' && r.path === '/tree/update-tree/srv-9');
      assert.ok(update, 'PUT update-tree');
      assert.equal(update.body.specieId, 1); assert.equal(update.body.alive, true); assert.equal(update.body.commit, 'Editado');
      assert.equal(update.body.estadoRegistro, 'no_verificado'); assert.equal(update.body.treeVerified, 'N');
      assert.ok(!('siteSectionId' in update.body), 'sin siteSectionId: develop lo valida como entero y la app no cambia la sección');
      const site = s.backend.requests.find(r => r.path === '/site/register-site');
      assert.deepEqual(site.body, { sitio: 'Parque Central', acronimoSitio: 'GPS', seccion: 'S1', idTipoZona: 1, idTipoSitio: 5, tenantId: 7 });
      assert.ok(s.backend.requests.some(r => r.path === '/feature/update-feature/srv-9'));
      assert.ok(s.backend.requests.some(r => r.path === '/inconvenience/update-inconvenience/srv-9'));
      assert.equal(s.backend.requests.filter(r => r.path === '/tree/register-complete').length, 0, 'editar nunca crea otro árbol');
    } finally { s.database.close(); }
  });
}

test('[develop] 422 registerNotAllowed llega como ApiError con código y se clasifica como rechazo definitivo de permiso', async () => {
  const s = setup('develop');
  try {
    s.backend.state.registerResponse = { status: 422, body: { error: 'registerNotAllowed', message: 'Tu asignación a esta institución no permite registrar árboles nuevos.', userMessage: 'No tienes permiso para registrar árboles en esta institución. Contacta al administrador.', retryable: false } };
    const id = await s.localTreeService.saveLocalTree(form(), FRESH_CODE);
    let error;
    try { await withGlobals(s.backend, () => s.localTreeService.syncLocalTree(id)); } catch (e) { error = e; }
    assert.equal(error.name, 'ApiError'); assert.equal(error.status, 422);
    assert.equal(error.message, 'No tienes permiso para registrar árboles en esta institución. Contacta al administrador.');
    const kind = s.classify.classifySyncError(error);
    assert.deepEqual([kind.kind, kind.autoRetry, kind.code], ['terminal_permission', false, 'registerNotAllowed']);
    assert.equal(s.localRow().syncStatus, 'pending_full', 'el borrador se conserva');
    assert.equal(s.backend.uploads.length, 0);
  } finally { s.database.close(); }
});

test('[develop] 409 duplicateLiveCoordinate y 403 outside_area no se reintentan y conservan el mensaje del servidor', async () => {
  for (const [status, body, expected] of [
    [409, { action: 'error', error: 'duplicateLiveCoordinate', message: 'Ya existe un árbol vivo en esta coordenada.', userMessage: 'No es posible crear un árbol en el mismo punto geográfico mientras está vivo.' }, 'terminal_conflict'],
    [403, { action: 'outside_area', message: 'El punto está fuera del área del tenant.' }, 'terminal_tenant'],
  ]) {
    const s = setup('develop');
    try {
      s.backend.state.registerResponse = { status, body };
      let error;
      try { await withGlobals(s.backend, () => s.registerService.submitFullRegistration(form(), FRESH_CODE, { requirePhotoUpload: true })); } catch (e) { error = e; }
      assert.equal(error.name, 'ApiError'); assert.equal(error.retryable, false);
      assert.equal(error.message, body.userMessage ?? body.message);
      assert.equal(s.classify.classifySyncError(error).kind, expected);
    } finally { s.database.close(); }
  }
});

test('[develop] 403 updateNotAllowed al editar se propaga con status y código para no quemar reintentos', async () => {
  const s = setup('develop');
  try {
    await s.localTreeService.saveSyncedLocalTree(form(), { treeId: 'srv-9', codigoFinal: '67F9XQ8X+XX', googleCode: '67F9XQ8X+XX', googleCodeSuffix: null, codeMode: 'PLUS_CODE' });
    const id = s.localRow().idInterno;
    await s.localTreeService.updateLocalTree(id, form({ comentario: 'Editado' }), FRESH_CODE, { preserveCode: true });
    s.backend.state.updateTreeStatus = 403;
    let error;
    try { await withGlobals(s.backend, () => s.localTreeService.syncLocalTree(id)); } catch (e) { error = e; }
    assert.equal(error.name, 'ApiError'); assert.equal(error.status, 403);
    assert.deepEqual([s.classify.classifySyncError(error).kind, s.classify.classifySyncError(error).autoRetry], ['terminal_permission', false]);
    assert.equal(s.localRow().syncStatus, 'pending_update');
  } finally { s.database.close(); }
});
