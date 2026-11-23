'use strict';
/**
 * Integración de extremo a extremo (sin red): el payload que devuelve GET /tree/tenant-locations del
 * backend (contrato v14, con `inconveniences`) entra por el repositorio real de sincronización, aterriza
 * en el espejo SQLite real (tb_arbol, tb_caracteristica, tb_inconveniente) y los filtros reales de la
 * lista ("Problemas físicos", "Riesgos potenciales", "Nivel de riesgo") devuelven esos árboles.
 * Reproduce el fallo reportado en el teléfono: con tb_inconveniente vacía todo daba "Sin resultados".
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const drizzleOrm = require('drizzle-orm');
const sqliteCore = require('drizzle-orm/sqlite-core');
const { drizzle } = require('drizzle-orm/sqlite-proxy');
const { loadTypescript } = require('./load-typescript.cjs');

function loadSchema() {
  const base = { 'drizzle-orm': drizzleOrm, 'drizzle-orm/sqlite-core': sqliteCore };
  const load = (file, deps = {}) => loadTypescript(`src/db/schema/${file}.ts`, { ...base, ...deps });
  const familia = load('familia');
  const sitio = load('sitio');
  const especie = load('especie', { './familia': familia });
  const arbol = load('arbol', { './especie': especie, './sitio': sitio });
  const caracteristica = load('caracteristica', { './arbol': arbol });
  const categorias = load('categorias');
  const extras = load('extras', { './arbol': arbol, './especie': especie, './categorias': categorias });
  const geografia = load('geografia');
  const localDrafts = load('local_drafts');
  return {
    modules: { familia, sitio, especie, arbol, caracteristica, categorias, extras, geografia },
    schema: { ...familia, ...sitio, ...especie, ...arbol, ...caracteristica, ...categorias, ...extras, ...geografia },
    localDrafts,
  };
}

function createTables(db, tables) {
  for (const table of tables) {
    const { name, columns, indexes } = sqliteCore.getTableConfig(table);
    db.exec(`CREATE TABLE ${name} (${columns.map(c => `"${c.name}"${c.primary ? ' PRIMARY KEY' : ''}`).join(', ')})`);
    // Los upserts del sync hacen ON CONFLICT sobre índices únicos (tb_arbol.id_a): materializarlos.
    for (const { config } of indexes) {
      if (!config.unique) continue;
      const cols = config.columns.map(c => `"${c.name}"`).join(', ');
      db.exec(`CREATE UNIQUE INDEX "${config.name}" ON ${name} (${cols})`);
    }
  }
}

function setup() {
  const db = new DatabaseSync(':memory:');
  const { modules, schema, localDrafts } = loadSchema();
  createTables(db, [
    schema.tb_arbol, schema.tb_especie, schema.tb_familia, schema.tb_sitio, schema.tb_sitio_seccion,
    schema.tb_sitio_tenant, schema.tb_caracteristica, schema.tb_parroquia, schema.tb_inconveniente,
    schema.tb_tipo_categoria, schema.tb_categoria, schema.tb_meta_caracteristica, schema.tb_pseudonimo,
    localDrafts.tb_arbol_local, localDrafts.tb_sitio_local,
    localDrafts.tb_caracteristica_local, localDrafts.tb_inconveniente_local, localDrafts.tb_arbol_detalle_local,
  ]);
  const orm = drizzle(async (query, params, method) => {
    const stmt = db.prepare(query);
    stmt.setReturnArrays(true);
    if (method === 'run') { stmt.run(...params); return { rows: [] }; }
    const rows = stmt.all(...params);
    return { rows: method === 'get' ? rows[0] : rows };
  });
  const databaseConfig = { getDb: () => orm };
  const storage = { StorageService: { getSelectedTenantId: async () => 7 } };
  const { TenantTreeRepository } = loadTypescript('src/sync/repositories/TenantTreeRepository.ts', {
    '@modules/database/config': databaseConfig,
    '@db/schema/arbol': modules.arbol, '@db/schema/caracteristica': modules.caracteristica,
    '@db/schema/extras': modules.extras, '@db/schema/categorias': modules.categorias,
    '@db/schema/especie': modules.especie, '@db/schema/sitio': modules.sitio,
    'drizzle-orm': drizzleOrm, '../SyncableRepository': { SyncableRepository: class {} },
    '@config/apiConfig': { API_CONFIG: { TREE: { TENANT_LOCATIONS: 'https://example.test/app2/tree/tenant-locations' } } },
    '@utils/storage': storage,
    '../services/SyncSkipService': { SyncSkipService: { clearResolved: async () => {}, recordSkips: async () => {} } },
    '../LocalVersionStore': { LocalVersionStore: { requestTreeContractRepull: async () => true, completeTreeContractRepull: async () => false } },
    '../inventoryScope': { INVENTORY_SCOPE_QUERY: 'scope=canton', getInventoryTenantIds: async (id) => [id], rememberInventoryTenantIds: async () => {} },
  });
  const list = loadTypescript('src/modules/drawer/presentation/screens/TreeList/data/treeListService.ts', {
    '../../../../../database/config': databaseConfig,
    '../../../../../../db/schema': schema,
    '../../../../../../db/schema/local_drafts': localDrafts,
    'drizzle-orm': drizzleOrm,
    'drizzle-orm/sqlite-core': sqliteCore,
    '@utils/storage': storage,
    '@sync/inventoryScope': { INVENTORY_SCOPE_QUERY: 'scope=canton', getInventoryTenantIds: async (id) => [id], rememberInventoryTenantIds: async () => {} },
    '../../RegisterTree/utils/mirrorRecordFields': loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/utils/mirrorRecordFields.ts', {}),
  });
  // Catálogo tal como lo deja la preparación del tenant (ids reales del dump de producción).
  db.exec(`
    INSERT INTO tb_familia (id_f, nombre) VALUES (1, 'Fabaceae');
    INSERT INTO tb_especie (id_e, nombre_cientifico, idFamilia) VALUES (10, 'Inga edulis', 1);
    INSERT INTO tb_sitio (id_s, nombre) VALUES (1, 'Parque Jipiro');
    INSERT INTO tb_sitio_tenant (id_st, idSitio) VALUES (1, 1);
    INSERT INTO tb_sitio_seccion (id_ss, idSitioTenant, nombre) VALUES (1, 1, 'S1');
    INSERT INTO tb_tipo_categoria (id_ctgT, idCategoria, key, descripcion, enum, habilitado) VALUES
      (55, 6, 'probPodaInadecuada', 'Poda Inadecuada', NULL, 1),
      (59, 6, 'probDescortezamiento', 'Descortezamiento', NULL, 1),
      (60, 6, 'probAnillamiento', 'Anillamiento', NULL, 1),
      (90, 6, 'probFisicosOtros', 'Otros problemas físicos', NULL, 1),
      (62, 7, 'rsgoCaida', 'Caida', 'Alto', 1),
      (63, 7, 'rsgoCaida', 'Caida', 'Bajo', 1),
      (64, 7, 'rsgoCaida', 'Caida', 'Medio', 1),
      (65, 7, 'rsgoAfeccionConstr', 'Afectación a construcciones', 'Alto', 1),
      (66, 7, 'rsgoAfeccionConstr', 'Afectación a construcciones', 'Bajo', 1),
      (68, 7, 'rsgoInterfCirculacion', 'Inteferencia con la circulación', 'Alto', 1),
      (91, 7, 'riesgoOtros', 'Otros riesgos', NULL, 1),
      (95, 7, 'nivelRiesgoGeneral', 'Nivel de riesgo general', 'Bajo', 1),
      (97, 7, 'nivelRiesgoGeneral', 'Nivel de riesgo general', 'Alto', 1);
  `);
  return { db, repository: new TenantTreeRepository(), list };
}

/** Un árbol con la forma exacta del payload de getTenantLocations (tree/controller.js, contrato v14). */
const remoteTree = (id, inconveniences, extras = {}) => ({
  id_a: id, codigo: `LOJ-${id}`, photoUris: [], inconveniences,
  arbolVerificado: true, estadoRegistro: 'verificado', observacionesRevision: null, comentario: null,
  vivo: true, idEspecie: 10, idSitioSeccion: 1, tenantId: 7, colectorRegistro: 'c', idUsuarioHabilito: 'u',
  habilitado: true, fechaRegistro: '2026-10-01 10:00:00', fecha_actualizo: '2026-10-01 10:00:00',
  deleted_at: null, reason_deleted: null, biomasaCalculada: null, biomasaValida: false,
  lat: -3.99, lng: -79.2, dap: 30, ht: 12, googleCode: null, googleGodeSuffix: null, codeMode: 'PLUS_CODE',
  correccionAplicadaAt: null, correccionAplicadaPor: null, eventId: null, ...extras,
});

const codes = response => response.resultALL.map(t => t.code).sort();

test('pull v14 → espejo → filtros: problemas físicos, riesgos potenciales y nivel general devuelven resultados', async () => {
  const s = setup();
  try {
    await s.repository.upsertAll([
      remoteTree('a1', [{ idTipoCategoria: 60, inforExtra: null }, { idTipoCategoria: 62, inforExtra: null }, { idTipoCategoria: 97, inforExtra: null }]),
      remoteTree('b2', [{ idTipoCategoria: 59, inforExtra: null }, { idTipoCategoria: 66, inforExtra: 'muro colindante' }, { idTipoCategoria: 95, inforExtra: null }]),
      remoteTree('c3', []),
      // Tipo 999 no existe en el catálogo local: se omite sin abortar el resto de la página.
      remoteTree('d4', [{ idTipoCategoria: 999, inforExtra: null }, { idTipoCategoria: 64, inforExtra: null }]),
    ], { isFullSync: true });

    assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM tb_arbol').get().n, 4);
    assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM tb_inconveniente').get().n, 7, 'una fila por inconveniente conocido');

    // Opciones del panel desde el catálogo local, listas sin conexión.
    const options = await s.list.fetchTreeFilterOptions();
    assert.deepEqual(options.physicalProblems, ['Poda Inadecuada', 'Descortezamiento', 'Anillamiento']);
    assert.deepEqual(options.riskTypes.map(t => t.label), ['Caida', 'Afectación a construcciones', 'Inteferencia con la circulación', 'Nivel de riesgo general']);
    assert.deepEqual(options.riskTypes[0].levels, ['Alto', 'Bajo', 'Medio']);

    // Cada opción que muestra el panel, tal cual la pulsa el usuario, cuenta y lista árboles.
    for (const problem of options.physicalProblems) {
      const expected = { 'Poda Inadecuada': [], 'Descortezamiento': ['LOJ-b2'], 'Anillamiento': ['LOJ-a1'] }[problem];
      assert.equal(await s.list.countTrees({ problemasFisicos: [problem] }), expected.length, `conteo del botón: ${problem}`);
      assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { problemasFisicos: [problem] })), expected, problem);
    }
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { riesgos: [{ tipo: 'Caida' }] })), ['LOJ-a1', 'LOJ-d4']);
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { riesgos: [{ tipo: 'Caida', nivel: 'Alto' }] })), ['LOJ-a1']);
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { riesgos: [{ tipo: 'Caida', nivel: 'Medio' }] })), ['LOJ-d4']);
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { riesgos: [{ tipo: 'Afectación a construcciones', nivel: 'Bajo' }] })), ['LOJ-b2']);
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { riesgos: [{ tipo: 'Inteferencia con la circulación' }] })), []);
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { riesgos: [{ tipo: 'Nivel de riesgo general', nivel: 'Alto' }] })), ['LOJ-a1']);
    assert.equal(await s.list.countTrees({ riesgos: [{ tipo: 'Nivel de riesgo general', nivel: 'Bajo' }] }), 1);
    // Semántica de la web sobre el espejo: O dentro de problemas físicos, Y entre riesgos.
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { problemasFisicos: ['Anillamiento', 'Descortezamiento'] })), ['LOJ-a1', 'LOJ-b2']);
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { riesgos: [{ tipo: 'Caida', nivel: 'alto' }, { tipo: 'Nivel de riesgo general', nivel: 'Alto' }] })), ['LOJ-a1']);
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { riesgos: [{ tipo: 'Caida' }, { tipo: 'Afectación a construcciones' }] })), []);
    // El filtro rápido "Riesgo alto" y los contadores de sanidad de la tarjeta también salen del espejo.
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { riesgo: 'Alto' })), ['LOJ-a1']);
    const a1 = (await s.list.fetchTreeData(1, 20, {})).resultALL.find(t => t.code === 'LOJ-a1');
    assert.equal(a1.physicalCount, 1);
    assert.equal(a1.riskLevel, 'Alto');

    // Re-sincronizar un árbol con menos inconvenientes reemplaza el conjunto (sin duplicar filas).
    await s.repository.upsertAll([remoteTree('a1', [{ idTipoCategoria: 60, inforExtra: null }])]);
    assert.equal(s.db.prepare("SELECT COUNT(*) AS n FROM tb_inconveniente WHERE idArbol = 'a1'").get().n, 1);
    assert.deepEqual(codes(await s.list.fetchTreeData(1, 20, { riesgos: [{ tipo: 'Caida' }] })), ['LOJ-d4']);
  } finally { s.db.close(); }
});

test('backend sin el campo (anterior a v14): el pull no borra inconvenientes y los filtros siguen vacíos hasta el re-pull', async () => {
  const s = setup();
  try {
    const { inconveniences: _omit, ...oldPayload } = remoteTree('a1', []);
    await s.repository.upsertAll([oldPayload], { isFullSync: true });
    assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM tb_inconveniente').get().n, 0);
    assert.equal(await s.list.countTrees({ problemasFisicos: ['Anillamiento'] }), 0);
    // Llega el backend v14: el contrato fuerza el re-pull y el filtro empieza a contar.
    await s.repository.upsertAll([remoteTree('a1', [{ idTipoCategoria: 60, inforExtra: null }])], { isFullSync: true });
    assert.equal(await s.list.countTrees({ problemasFisicos: ['Anillamiento'] }), 1);
  } finally { s.db.close(); }
});
