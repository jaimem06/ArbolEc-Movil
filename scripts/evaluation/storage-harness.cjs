'use strict';
/**
 * Almacenamiento del teléfono líder y servidor de ensayo para la evaluación del OE2.
 *
 * Carga los módulos REALES del registro (localTreeService, registerService, TreeApiService) sobre
 * una base SQLite en memoria creada con la migración runtime real, igual que
 * `scripts/optimization/tree-registration-contract.test.cjs`, y los conecta con un backend simulado
 * que reproduce el contrato de `POST /tree/register-complete` de ArbolEc-api, incluida la
 * idempotencia por `clientRequestId` (UNIQUE(tenantId, clientRequestId) en el backend real).
 *
 * El backend admite inyección de fallos reproducible:
 *   - `transientFailRate`: el servidor responde 503 antes de procesar (no crea nada).
 *   - `lostResponseRate`: el servidor procesa y crea el árbol, pero la respuesta se pierde
 *     (el cliente ve un error de red y reintenta).
 *   - `idempotency`: false simula un backend que ignora la clave (análisis de ablación).
 */
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const drizzleOrm = require('drizzle-orm');
const OPT = path.join(__dirname, '..', 'optimization');
const { loadTypescript } = require(path.join(OPT, 'load-typescript.cjs'));
const { adaptToExpoSqlite, createOrm, loadRuntimeMigration, loadSchemaModules } = require(path.join(OPT, 'schema-harness.cjs'));

const BASE = 'https://api.ensayo/app2';
const TENANT_ID = 7;
const API_CONFIG = {
  BASE_URL: BASE,
  METADATA: { CATEGORY_TYPES: `${BASE}/category-type` },
  TAXONOMY: {
    FAMILY: `${BASE}/family`, FAMILY_REGISTER: `${BASE}/family/register-family`,
    SPECIE_REGISTER: `${BASE}/specie/register-specie`, SPECIE_BY_FAMILY: (id) => `${BASE}/specie/filter-family/${id}`,
    PSEUDONYM_REGISTER_BATCH: `${BASE}/pseudonym/register-pseudonym-batch`,
  },
  GEO: { SITE_REGISTER: `${BASE}/site/register-site` },
  TREE: {
    REGISTER_COMPLETE: `${BASE}/tree/register-complete`,
    UPDATE: (id) => `${BASE}/tree/update-tree/${id}`,
    FEATURE_GET: (id) => `${BASE}/feature/${id}`,
    FEATURE_UPDATE: (id) => `${BASE}/feature/update-feature/${id}`,
    INCONVENIENCE_UPDATE: (id) => `${BASE}/inconvenience/update-inconvenience/${id}`,
    PHOTO_UPLOAD: (id) => `${BASE}/tree-photos/upload/${id}`,
    PHOTO_LIST: (id) => `${BASE}/tree-photos/${id}`,
    PHOTO_DELETE: (id) => `${BASE}/tree-photos/${id}`,
    PHOTO_SET_PRINCIPAL: (id) => `${BASE}/tree-photos/${id}/principal`,
  },
};

/**
 * Catálogo de tipos de categoría con la misma estructura que ArbolEc-api: cada opción de un
 * atributo es una fila propia (mismo `key`, distinto `id_ctgT`), y el servidor identifica la
 * opción elegida por su `id_ctgT`. Las opciones de selección múltiple se reconocen por el
 * prefijo del `key` y su `descripcion`.
 */
const QUALITY = ['Buena', 'Regular', 'Mala'];
const RISK = ['Bajo', 'Medio', 'Alto'];
const MULTI = {
  enf: ['Antracnosis', 'Oídio', 'Roya'],
  enfUbic: ['Hojas', 'Ramas', 'Fuste'],
  plg: ['Pulgón', 'Cochinilla', 'Barrenador'],
  plgUbic: ['Hojas', 'Ramas', 'Fuste'],
  prob: ['Raíces expuestas', 'Heridas en fuste', 'Ramas rotas'],
  recom: ['Poda', 'Tutorado', 'Fertilización'],
};
const ENUM_KEYS = {
  quality: ['calidadRaiz', 'calidadFuste', 'calidadCorteza', 'calidadRamas', 'calidadHojas', 'calidadCima', 'calidadCopa'],
  risk: ['rsgoCaida', 'rsgoAfeccionConstr', 'rsgoInterfCirculacion', 'rsgoRedesElectricas', 'rsgoInfraestructura'],
};
const CATEGORY_TYPES = (() => {
  const rows = [];
  let id = 100;
  const enumRow = (key, idCategoria, value) => rows.push({ id_ctgT: id++, idCategoria, key, descripcion: `${key} ${value}`, enum: JSON.stringify([{ id: 1, value }]) });
  ENUM_KEYS.quality.forEach((key) => QUALITY.forEach((value) => enumRow(key, 1, value)));
  ENUM_KEYS.risk.forEach((key) => RISK.forEach((value) => enumRow(key, 5, value)));
  RISK.forEach((value) => enumRow('nivelRiesgoGeneral', 7, value));
  Object.entries(MULTI).forEach(([prefix, values]) => values.forEach((value, i) => rows.push({ id_ctgT: id++, idCategoria: 4, key: `${prefix}${i + 1}`, descripcion: value, enum: null })));
  return rows;
})();
const CATEGORY_BY_ID = new Map(CATEGORY_TYPES.map((ct) => [ct.id_ctgT, ct]));
const SPECIES = [
  { id: 1, cientifico: 'Inga edulis', familiaId: 1, familia: 'Fabaceae' },
  { id: 2, cientifico: 'Jacaranda mimosifolia', familiaId: 2, familia: 'Bignoniaceae' },
  { id: 3, cientifico: 'Ficus benjamina', familiaId: 3, familia: 'Moraceae' },
];

const FRESH_CODE = (k) => ({ googleCode: `67F9XQ${String(k).padStart(2, '0')}+XX`, googleCodeSuffix: null, codigoFinal: `67F9XQ${String(k).padStart(2, '0')}+XX`, pendingLocalOccupiedSuffixes: [] });

/** Servidor de ensayo con el contrato de register-complete y fallos reproducibles. */
function createBackend({ rng, transientFailRate = 0, lostResponseRate = 0, idempotency = true } = {}) {
  const requests = [];
  const trees = []; // { id, clientRequestId, body }
  const byKey = new Map();
  const photos = {};
  const counters = { transient: 0, lost: 0, idempotentReplays: 0, created: 0 };
  let nextTree = 1;
  const json = (status, body) => ({
    ok: status >= 200 && status < 300, status, statusText: String(status),
    text: async () => JSON.stringify(body), json: async () => body,
  });
  const created = (tree, idempotent) => json(200, {
    action: 'created', ok: true, idempotent,
    tree: { id: tree.id, codigo: tree.code, codeMode: 'PLUS_CODE', idSitioSeccion: 1, idParroquia: 3, referencia_ubicacion: tree.body.referencia_ubicacion },
    googleCode: tree.code, googleCodeSuffix: null, codigoFinal: tree.code, codeConflictWarning: null,
    site: { idSitio: 1, idSitioTenant: 1, idSitioSeccion: 1, message: 'Sitio y sección ya existentes' },
    geo: { detected: true, parish: { id: 3 }, canton: { id: 1 } }, operationReport: { action: 'created', treeId: tree.id, report: {} },
  });
  const networkError = () => { const err = new TypeError('Network request failed'); throw err; };

  const fetch = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    const route = new URL(url).pathname.replace('/app2', '');
    const body = init.body ? JSON.parse(init.body) : null;
    requests.push({ method, path: route, body });
    if (method === 'GET' && route === '/category-type') return json(200, { auth: true, total: CATEGORY_TYPES.length, res: CATEGORY_TYPES });
    if (method === 'POST' && route === '/tree/register-complete') {
      if (rng && rng() < transientFailRate) { counters.transient++; return json(503, { message: 'Servicio no disponible' }); }
      for (const field of ['lat', 'lng', 'specieId', 'sitio']) if (body[field] == null || body[field] === '') return json(400, { action: 'error', message: `Se requiere ${field}` });
      const key = typeof body.clientRequestId === 'string' ? body.clientRequestId.toLowerCase() : null;
      let tree = idempotency && key ? byKey.get(key) : null;
      const replay = Boolean(tree);
      if (!tree) {
        tree = { id: `srv-${nextTree++}`, clientRequestId: key, code: `${String(body.googleCode).toUpperCase()}${body.googleCodeSuffix ?? ''}`, body };
        trees.push(tree);
        if (key) byKey.set(key, tree);
        counters.created++;
      } else counters.idempotentReplays++;
      if (rng && rng() < lostResponseRate) { counters.lost++; networkError(); }
      return created(tree, replay);
    }
    if (method === 'POST' && route === '/pseudonym/register-pseudonym-batch') return json(200, { actions: [{ typeAction: 'created', id: 77 }] });
    if (method === 'GET' && route.startsWith('/tree-photos/')) return json(200, { photos: photos[route.slice('/tree-photos/'.length)] || [] });
    if (method === 'PATCH' && route.endsWith('/principal')) return json(200, { updated: true });
    if (method === 'POST' && route === '/site/register-site') return json(200, { message: 'ok', action: { typeAction: 'existing', idSitio: 1, idSitioTenant: 1, idSitioSeccion: 1, idTipoZona: 1, idTipoSitio: 5 } });
    return json(404, { message: 'Not Found' });
  };
  const postMultipart = async (url, formData) => {
    const treeId = url.split('/').pop();
    const files = formData._parts.filter(([name]) => name === 'photos');
    const principalIndex = Number(formData._parts.find(([name]) => name === 'principalIndex')?.[1] ?? 0);
    const saved = files.map(([, file], i) => ({ id_tp: 100 + i, url: `${BASE}/tree-photos/proxy/${treeId}_${i}.webp`, es_principal: i === principalIndex, filename: file.name }));
    photos[treeId] = [...(photos[treeId] || []), ...saved];
    return { status: 200, ok: true, text: '', body: { saved: true, photos: saved } };
  };
  return { requests, trees, photos, counters, fetch, postMultipart };
}

class FakeFormData { constructor() { this._parts = []; } append(name, value) { this._parts.push([name, value]); } }

/** Base SQLite del líder + módulos reales del registro conectados al backend dado. */
function setupStorage(backend) {
  const database = new DatabaseSync(':memory:');
  const schema = loadSchemaModules();
  loadRuntimeMigration(schema).runSchemaSyncMigrations(adaptToExpoSqlite(database));
  SPECIES.forEach((s) => database.exec(`
    INSERT INTO tb_familia (id_f, nombre) VALUES (${s.familiaId}, '${s.familia}');
    INSERT INTO tb_especie (id_e, nombre_cientifico, idFamilia) VALUES (${s.id}, '${s.cientifico}', ${s.familiaId});`));
  database.exec(`
    INSERT INTO tb_tipo_zona (id_tz, nombre, slug, por_defecto) VALUES (1, 'Parque', 'parque', 1);
    INSERT INTO tb_tipo_sitio (id_ts, nombre, slug, por_defecto) VALUES (5, 'Vereda', 'vereda', 1);
  `);
  const orm = createOrm(database);
  const { eq, sql } = drizzleOrm;
  const { tb_especie } = schema['./schema/especie'];
  const { tb_familia } = schema['./schema/familia'];
  const { tb_sitio } = schema['./schema/sitio'];
  const storage = { StorageService: {
    getSelectedTenantId: async () => TENANT_ID, getPublicMode: async () => false, getEventId: async () => null,
    getSelectedTenant: async () => ({ tenantId: TENANT_ID, tenantSlug: 'loja', tenantName: 'Loja' }),
  } };
  const secure = { getToken: async () => 'jwt-de-ensayo' };
  const sessionGuard = { handleAccountDisabledResponse: () => false };
  const apiErrorCodes = loadTypescript('src/utils/apiErrorCodes.ts', {});
  const apiUtils = loadTypescript('src/utils/apiUtils.ts', {
    '@modules/auth/data/secureStorage': secure, '@config/apiConfig': { API_CONFIG }, '@services/sessionGuard': sessionGuard,
  });
  const registrationStatus = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/utils/registrationStatus.ts', {});
  const photoPrincipal = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/photoPrincipal.ts', {});
  const selectService = { isUnconfirmedCatalogId: (id) => id == null || id < 0 };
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
    markLocalSiteVerifiedByName: async (name) => { await orm.update(tb_sitio).set({ estado_validacion: 'verificado' }).where(eq(tb_sitio.nombre, name.trim())); },
    findLocalSpecieByName: async (name) => {
      const [row] = await orm.select({ id: tb_especie.id_e, familyId: tb_especie.idFamilia, familyName: tb_familia.nombre, estadoValidacion: tb_especie.estado_validacion, habilitado: tb_especie.habilitado })
        .from(tb_especie).leftJoin(tb_familia, eq(tb_especie.idFamilia, tb_familia.id_f)).where(eq(sql`lower(${tb_especie.nombre_cientifico})`, name.trim().toLowerCase())).limit(1);
      return row ? { ...row, habilitado: Boolean(row.habilitado) } : undefined;
    },
  };
  let codeCounter = 0;
  const localTreeService = loadTypescript(`${base}RegisterTree/data/localTreeService.ts`, {
    '../../../../../database/config': { getDb: () => orm }, '../../../../../../db/schema/local_drafts': schema['./schema/local_drafts'],
    '../../../../../../db/schema': { tb_especie, tb_familia }, '../types': {}, '../utils/registrationStatus': registrationStatus,
    './treeStatusService': { markServerTreeDisabledLocally: async () => {} }, './photoPrincipal': photoPrincipal,
    './registerService': registerService, '@utils/apiUtils': apiUtils, '@utils/apiErrorCodes': apiErrorCodes,
    '../../TreeList/data/TreeApiService': treeApiService, './localSelectService': localSelectService, './selectService': selectService,
    '@services/treeSyncRetryService': { deriveSyncHealth: () => ({ state: 'ok' }) }, 'drizzle-orm': drizzleOrm,
    'expo-file-system/legacy': { documentDirectory: 'file:///doc/', getInfoAsync: async () => ({ exists: true }), makeDirectoryAsync: async () => {}, copyAsync: async () => {} },
    '@utils/storage': storage, '@utils/plusCode': { generatePlusCodeFromStrings: () => FRESH_CODE(++codeCounter).googleCode },
    '@utils/treeCodeResolver': { resolveLocalTreeCode: async () => FRESH_CODE(++codeCounter), SUFFIX_ORDER: [null, ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')] },
    '../../../../../../db/schema/arbol': schema['./schema/arbol'],
  });
  const classify = loadTypescript('src/utils/classifySyncError.ts', { './apiUtils': apiUtils, './apiErrorCodes': apiErrorCodes });

  const withGlobals = async (run) => {
    const previous = { fetch: globalThis.fetch, FormData: globalThis.FormData, dev: globalThis.__DEV__ };
    globalThis.fetch = backend.fetch; globalThis.FormData = FakeFormData; globalThis.__DEV__ = false;
    try { return await run(); } finally { globalThis.fetch = previous.fetch; globalThis.FormData = previous.FormData; globalThis.__DEV__ = previous.dev; }
  };
  const localRows = () => database.prepare('SELECT * FROM tb_arbol_local ORDER BY idInterno').all().map((row) => ({ ...row }));
  return { database, backend, localTreeService, classify, withGlobals, localRows, FRESH_CODE, TENANT_ID };
}

module.exports = { setupStorage, createBackend, QUALITY, RISK, MULTI, ENUM_KEYS, CATEGORY_BY_ID, SPECIES, FRESH_CODE, TENANT_ID };
