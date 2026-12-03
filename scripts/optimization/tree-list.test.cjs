'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const drizzleOrm = require('drizzle-orm');
const sqliteCore = require('drizzle-orm/sqlite-core');
const { drizzle } = require('drizzle-orm/sqlite-proxy');
const { loadTypescript } = require('./load-typescript.cjs');

// Carga los módulos reales del esquema Drizzle en orden de dependencia.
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
    schema: { ...familia, ...sitio, ...especie, ...arbol, ...caracteristica, ...categorias, ...extras, ...geografia },
    localDrafts,
  };
}

// Tablas con todas las columnas del esquema; los tipos no importan para estas consultas.
function createTables(db, tables) {
  for (const table of tables) {
    const { name, columns } = sqliteCore.getTableConfig(table);
    db.exec(`CREATE TABLE ${name} (${columns.map(c => `"${c.name}"`).join(', ')})`);
  }
}

function setup(selectedTenantId, inventoryTenantIds) {
  const db = new DatabaseSync(':memory:');
  const { schema, localDrafts } = loadSchema();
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
  const service = loadTypescript('src/modules/drawer/presentation/screens/TreeList/data/treeListService.ts', {
    '../../../../../database/config': { getDb: () => orm },
    '../../../../../../db/schema': schema,
    '../../../../../../db/schema/local_drafts': localDrafts,
    'drizzle-orm': drizzleOrm,
    'drizzle-orm/sqlite-core': sqliteCore,
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => selectedTenantId } },
    '@sync/inventoryScope': { getInventoryTenantIds: async (id) => inventoryTenantIds ?? [id] },
    '../../RegisterTree/utils/mirrorRecordFields': loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/utils/mirrorRecordFields.ts', {}),
  });
  return { db, ...service };
}

function seed(db) {
  db.exec(`
    INSERT INTO tb_familia (id_f, nombre) VALUES (1, 'Fabaceae'), (2, 'Myrtaceae');
    INSERT INTO tb_especie (id_e, nombre_cientifico, idFamilia) VALUES (10, 'Inga edulis', 1), (11, 'Eucalyptus globulus', 2);
    INSERT INTO tb_pseudonimo (id_ps, nombre_comun, idEspecie, habilitado) VALUES (1, 'Guaba', 10, 1);
    INSERT INTO tb_sitio (id_s, nombre) VALUES (1, 'Parque Jipiro');
    INSERT INTO tb_sitio_tenant (id_st, idSitio) VALUES (1, 1);
    INSERT INTO tb_sitio_seccion (id_ss, idSitioTenant, nombre) VALUES (1, 1, 'S1');
    INSERT INTO tb_parroquia (id_pa, nombre) VALUES (1, 'El Valle');
    INSERT INTO tb_meta_caracteristica (id_mc, key, nombre, tipo_dato) VALUES (5, 'dap', 'DAP', 'num'), (6, 'ht', 'Altura', 'num'), (10, 'madurez', 'Madurez', 'str');
    INSERT INTO tb_categoria (id_ctg, nombre) VALUES (2, 'Presencia de enfermedades'), (4, 'Presencia de plagas'), (7, 'Riesgos potenciales');
    INSERT INTO tb_tipo_categoria (id_ctgT, idCategoria, key, descripcion, enum) VALUES
      (62, 7, 'rsgoCaida', 'Caida', 'Alto'),
      (63, 7, 'rsgoCaida', 'Caida', 'Bajo'),
      (90, 7, 'nivelRiesgoGeneral', 'Nivel de riesgo', 'Medio'),
      (65, 7, 'rsgoAfeccionConstr', 'Afectación a construcciones', 'Alto'),
      (66, 7, 'rsgoAfeccionConstr', 'Afectación a construcciones', 'Bajo'),
      (91, 7, 'riesgoOtros', 'Otros riesgos', NULL),
      (60, 6, 'probAnillamiento', 'Anillamiento', NULL),
      (59, 6, 'probDescortezamiento', 'Descortezamiento', NULL),
      (95, 6, 'probFisicosOtros', 'Otros problemas físicos', NULL),
      (20, 2, 'enfHongos', 'Hongos', NULL),
      (21, 2, 'enfExudados', 'Exudados', NULL),
      (40, 4, 'plgPulgon', 'Pulgón', NULL);

    -- tenantId como TEXT en un árbol: afinidad de columnas creadas en runtime.
    INSERT INTO tb_arbol (id_a, codigo, habilitado, tenantId, fechaRegistro, idEspecie, idSitioSeccion, idParroquia, estadoRegistro, vivo) VALUES
      ('srv-1', 'T1-SYNC', 1, 1, 100, 10, 1, 1, 'verificado', 1),
      ('srv-2', 'T2-SYNC', 1, 2, 200, 11, 1, 1, 'no_verificado', 1),
      ('srv-3', 'T1-TEXT', 1, '1', 300, 11, 1, 1, 'en_revision', 1),
      ('srv-4', 'T1-OFF', 0, 1, 400, 10, 1, 1, 'verificado', 1);
    UPDATE tb_arbol SET foto = '["http://localhost:4000/app2/tree-photos/proxy/trees/srv-1/1.webp","http://localhost:4000/app2/tree-photos/proxy/trees/srv-1/2.webp"]' WHERE id_a = 'srv-1';
    INSERT INTO tb_caracteristica (idArbol, idMetaCaracteristica, valor, habilitado) VALUES
      ('srv-1', 5, '35.5', 1), ('srv-1', 6, '12', 1), ('srv-1', 10, 'Adulto', 1),
      ('srv-3', 5, '80', 1);
    INSERT INTO tb_inconveniente (idArbol, idTipoCategoria, habilitado) VALUES
      ('srv-1', 90, 1), ('srv-1', 20, 1), ('srv-1', 21, 1), ('srv-1', 40, 1),
      ('srv-1', 60, 1), ('srv-1', 66, 1),
      ('srv-3', 62, 1), ('srv-3', 59, 0);

    INSERT INTO tb_sitio_local (id_s, idArbol, nombre, acronimoSitio) VALUES (1, 'loc-1', 'Campus UNL', 'GPS');
    INSERT INTO tb_arbol_local (idInterno, id_a, codigo, colectorRegistro, idEspecie, idSitio, habilitado, tenantId, remoteTreeId, syncStatus, fechaRegistro, nombre_comun, especie_nombre, familia_nombre) VALUES
      (7, 'loc-1', 'T1-DRAFT', 'c', 0, 1, 1, 1, NULL, 'pending_full', '2026-10-01 10:00:00', 'Arupo', 'Chionanthus pubescens', 'Oleaceae'),
      (8, 'loc-2', 'T2-DRAFT', 'c', 0, 1, 1, 2, NULL, 'pending_full', '2026-10-01 10:00:00', NULL, NULL, NULL),
      (9, 'loc-3', 'T1-SENT', 'c', 0, 1, 1, 1, 'srv-1', 'synced', '2026-10-01 10:00:00', NULL, NULL, NULL),
      (10, 'loc-4', 'T1-ADOPT-X', 'c', 0, 1, 1, 1, 'srv-2', 'pending_update', '2026-10-01 10:00:00', NULL, NULL, NULL);
    INSERT INTO tb_caracteristica_local (idArbol, contenido, habilitado) VALUES
      ('loc-1', '{"dap":"50","ht":"8","madurez":"Joven"}', 1);
    INSERT INTO tb_inconveniente_local (idArbol, contenido, habilitado) VALUES
      ('loc-1', '{"nivelRiesgoGeneral":"Alto","enfermedades":"Hongos, Tumores","plagas":"Ninguna","problemasFisicos":"Descortezamiento, Anillamiento","rsgoCaida":"Medio","rsgoAfeccionConstr":""}', 1);
  `);
}

test('filtros de problemas físicos y riesgos potenciales, en espejo y en borradores (offline)', async () => {
  const s = setup(1);
  try {
    seed(s.db);
    const list = async (filters) => [...codes(await s.fetchTreeData(1, 20, filters))].sort();
    // Problema físico: fila de tb_inconveniente del tipo (espejo) o valor del CSV local. "Caída"/"Caida" y
    // mayúsculas no importan; una fila deshabilitada (srv-3 Descortezamiento) no cuenta.
    assert.deepEqual(await list({ problemasFisicos: ['Anillamiento'] }), ['T1-DRAFT', 'T1-SYNC']);
    assert.deepEqual(await list({ problemasFisicos: ['descortezamiento'] }), ['T1-DRAFT']);
    assert.deepEqual(await list({ problemasFisicos: ['Poda Inadecuada'] }), []);
    // Riesgo potencial por tipo, con y sin nivel. El borrador guarda el nivel bajo la key del catálogo.
    assert.deepEqual(await list({ riesgos: [{ tipo: 'Caída' }] }), ['T1-DRAFT', 'T1-TEXT']);
    assert.deepEqual(await list({ riesgos: [{ tipo: 'Caida', nivel: 'Alto' }] }), ['T1-TEXT']);
    assert.deepEqual(await list({ riesgos: [{ tipo: 'Caida', nivel: 'Medio' }] }), ['T1-DRAFT']);
    assert.deepEqual(await list({ riesgos: [{ tipo: 'Afectación a construcciones' }] }), ['T1-SYNC'], 'vacío en el borrador no cuenta');
    assert.deepEqual(await list({ riesgos: [{ tipo: 'Afectación a construcciones', nivel: 'Bajo' }] }), ['T1-SYNC']);
    // "Nivel de riesgo general" como tipo: espejo por key, borrador por $.nivelRiesgoGeneral.
    assert.deepEqual(await list({ riesgos: [{ tipo: 'Nivel de riesgo', nivel: 'Medio' }] }), ['T1-SYNC']);
    assert.deepEqual(await list({ riesgos: [{ tipo: 'Nivel de riesgo', nivel: 'Alto' }] }), ['T1-DRAFT']);
    // Semántica de la web: varios problemas físicos se combinan con O; varios riesgos con Y; el nivel
    // no distingue mayúsculas.
    assert.deepEqual(await list({ problemasFisicos: ['Anillamiento', 'Poda Inadecuada'] }), ['T1-DRAFT', 'T1-SYNC']);
    assert.deepEqual(await list({ problemasFisicos: ['Descortezamiento', 'Poda Inadecuada'] }), ['T1-DRAFT']);
    assert.deepEqual(await list({ riesgos: [{ tipo: 'Caida', nivel: 'ALTO' }] }), ['T1-TEXT']);
    assert.deepEqual(await list({ riesgos: [{ tipo: 'Caida' }, { tipo: 'Afectación a construcciones' }] }), []);
    assert.deepEqual(await list({ riesgos: [{ tipo: 'Caida', nivel: 'Medio' }], problemasFisicos: ['Anillamiento'] }), ['T1-DRAFT']);
    // Combinado con otros filtros y con el conteo del panel.
    assert.deepEqual(await list({ problemasFisicos: ['Anillamiento'], source: 'synced' }), ['T1-SYNC']);
    assert.equal(await s.countTrees({ riesgos: [{ tipo: 'Caida' }] }), 2);
  } finally { s.db.close(); }
});

const codes = response => response.resultALL.map(t => t.code);

test('lista solo el tenant activo, sin duplicar el espejo ni adopciones cruzadas', async () => {
  const s = setup(1);
  try {
    seed(s.db);
    const response = await s.fetchTreeData(1, 20);
    assert.deepEqual([...codes(response)].sort(), ['T1-DRAFT', 'T1-SYNC', 'T1-TEXT']);
    assert.deepEqual(response.counts, { total: 3, synced: 2, local: 1 });
  } finally { s.db.close(); }
});

test('el otro tenant ve solo sus árboles y sin tenant la lista está vacía', async () => {
  const other = setup(2);
  try {
    seed(other.db);
    assert.deepEqual([...codes(await other.fetchTreeData(1, 20))].sort(), ['T2-DRAFT', 'T2-SYNC']);
  } finally { other.db.close(); }

  const none = setup(null);
  try {
    seed(none.db);
    const response = await none.fetchTreeData(1, 20);
    assert.deepEqual(response.resultALL, []);
    assert.equal(response.total, 0);
  } finally { none.db.close(); }
});

test('ordena y pagina en SQL', async () => {
  const s = setup(1);
  try {
    seed(s.db);
    const byDap = await s.fetchTreeData(1, 20, {}, 'dap');
    assert.deepEqual(codes(byDap), ['T1-TEXT', 'T1-DRAFT', 'T1-SYNC'], 'DAP 80, 50, 35.5');

    const page1 = await s.fetchTreeData(1, 2, {}, 'code');
    const page2 = await s.fetchTreeData(2, 2, {}, 'code');
    assert.deepEqual(codes(page1), ['T1-DRAFT', 'T1-SYNC']);
    assert.deepEqual(codes(page2), ['T1-TEXT']);
    assert.equal(page2.total, 3);
  } finally { s.db.close(); }
});

test('la búsqueda cubre código, especie, nombre común, familia y sitio', async () => {
  const s = setup(1);
  try {
    seed(s.db);
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { search: 'guaba' })), ['T1-SYNC'], 'pseudónimo del espejo');
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { search: 'arupo' })), ['T1-DRAFT'], 'nombre común local');
    assert.deepEqual([...codes(await s.fetchTreeData(1, 20, { search: 'myrta' }))], ['T1-TEXT'], 'familia');
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { search: 'campus' })), ['T1-DRAFT'], 'sitio local');
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { search: '100%' })), [], 'comodines escapados');
  } finally { s.db.close(); }
});

test('filtros de origen, estado y riesgo', async () => {
  const s = setup(1);
  try {
    seed(s.db);
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { source: 'local' })), ['T1-DRAFT']);
    assert.deepEqual([...codes(await s.fetchTreeData(1, 20, { source: 'synced' }))].sort(), ['T1-SYNC', 'T1-TEXT']);
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { registrationStatus: 'en_revision' })), ['T1-TEXT']);
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { riesgo: 'Medio' })), ['T1-SYNC'], 'riesgo desde tipo_categoria.enum');
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { riesgo: 'Alto' })), ['T1-DRAFT'], 'riesgo local');
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { madurez: 'Joven' })), ['T1-DRAFT']);
  } finally { s.db.close(); }
});

test('hidrata detalle, sanidad, riesgo y el id local que abre el editor', async () => {
  const s = setup(1);
  try {
    seed(s.db);
    const { resultALL } = await s.fetchTreeData(1, 20);
    const synced = resultALL.find(t => t.code === 'T1-SYNC');
    assert.equal(synced.commonName, 'Guaba');
    assert.equal(synced.familyName, 'Fabaceae');
    assert.equal(synced.siteParish, 'El Valle');
    assert.equal(synced.dap, 35.5);
    assert.equal(synced.madurez, 'Adulto');
    assert.equal(synced.riskLevel, 'Medio');
    assert.equal(synced.diseaseCount, 2);
    assert.equal(synced.pestCount, 1);
    assert.equal(synced.registrationStatus, 'verificado');
    assert.equal(synced.localId, null);
    // Galería y ficha para "Ver detalles" sin conexión: todas las fotos del espejo y los campos
    // legibles de tb_caracteristica (por key) y tb_inconveniente (por categoría/tipo).
    assert.deepEqual(synced.photoUris, [
      'http://localhost:4000/app2/tree-photos/proxy/trees/srv-1/1.webp',
      'http://localhost:4000/app2/tree-photos/proxy/trees/srv-1/2.webp',
    ]);
    assert.equal(synced.photoUri, synced.photoUris[0]);
    assert.deepEqual(synced.detail, {
      diametro: '35.5', alturaTotal: '12', madurez: 'Adulto',
      nivelRiesgoGeneral: 'Medio', riesgoConstrucciones: 'Bajo',
      enfermedades: 'Hongos, Exudados', plagas: 'Pulgón', problemasFisicos: 'Anillamiento',
    });

    const partialRisk = resultALL.find(t => t.code === 'T1-TEXT');
    assert.equal(partialRisk.riskLevel, 'Alto', 'sin nivel general: el mayor riesgo parcial');

    const local = resultALL.find(t => t.code === 'T1-DRAFT');
    assert.equal(local.localId, 7, 'idInterno, no el UUID');
    assert.equal(local.commonName, 'Arupo');
    assert.equal(local.dap, 50);
    assert.equal(local.diseaseCount, 2);
    assert.equal(local.pestCount, 0, '"Ninguna" no cuenta');
    assert.equal(local.syncStatus, 'pending_full');
    assert.deepEqual(local.photoUris, []);
    assert.deepEqual(local.detail, {
      diametro: '50', alturaTotal: '8', madurez: 'Joven',
      enfermedades: 'Hongos, Tumores', plagas: 'Ninguna', problemasFisicos: 'Descortezamiento, Anillamiento',
      nivelRiesgoGeneral: 'Alto', riesgoCaida: 'Medio',
    }, 'los campos vacíos del borrador no aparecen');
  } finally { s.db.close(); }
});

test('opciones de filtro con valores reales del tenant', async () => {
  const s = setup(1);
  try {
    seed(s.db);
    const options = await s.fetchTreeFilterOptions();
    assert.equal('families' in options, false, 'familia y sitio ya no se ofrecen en el panel');
    assert.deepEqual(options.parishes, ['El Valle']);
    // Catálogo local (offline), en el orden del catálogo y sin los tipos de texto libre "Otros…".
    assert.deepEqual(options.physicalProblems, ['Descortezamiento', 'Anillamiento']);
    assert.deepEqual(options.riskTypes, [
      { label: 'Caida', levels: ['Alto', 'Bajo'] },
      { label: 'Afectación a construcciones', levels: ['Alto', 'Bajo'] },
      { label: 'Nivel de riesgo', levels: ['Medio'] },
    ]);
  } finally { s.db.close(); }
});

test('alcance por cantón: la lista incluye los árboles de los tenants del alcance y los marca con su tenant', async () => {
  // El servidor decidió que el tenant 1 comparte cantón con el 2 (scopeTenantIds = [1, 2]).
  const s = setup(1, [1, 2]);
  try {
    seed(s.db);
    const { resultALL, counts } = await s.fetchTreeData(1, 20, { source: 'synced' });
    assert.deepEqual(codes({ resultALL }).sort(), ['T1-SYNC', 'T1-TEXT', 'T2-SYNC']);
    assert.equal(counts.synced, 3);
    assert.equal(resultALL.find(t => t.code === 'T2-SYNC').tenantId, 2, 'tenant del árbol para bloquear la edición');
    assert.equal(resultALL.find(t => t.code === 'T1-SYNC').tenantId, 1);
    // Los borradores locales siguen siendo solo del tenant activo.
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { source: 'local' })), ['T1-DRAFT']);
    // Los filtros de inconvenientes se aplican sobre todo el alcance.
    assert.deepEqual(codes(await s.fetchTreeData(1, 20, { riesgos: [{ tipo: 'Caida', nivel: 'Alto' }] })), ['T1-TEXT']);
    const options = await s.fetchTreeFilterOptions();
    assert.deepEqual(options.parishes, ['El Valle']);
  } finally { s.db.close(); }
});
