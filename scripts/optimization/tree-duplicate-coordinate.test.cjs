'use strict';
/**
 * Guard de punto ocupado (duplicateCoordinateService): detecta un árbol VIVO en la coordenada exacta
 * (espejo o borrador local) filtrando la coordenada en SQL, sin traer todo el tenant a JavaScript.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const drizzleOrm = require('drizzle-orm');
const { drizzle } = require('drizzle-orm/sqlite-proxy');
const { loadTypescript } = require('./load-typescript.cjs');
const { adaptToExpoSqlite, loadRuntimeMigration, loadSchemaModules } = require('./schema-harness.cjs');

function setup() {
  const database = new DatabaseSync(':memory:');
  const schema = loadSchemaModules();
  loadRuntimeMigration(schema).runSchemaSyncMigrations(adaptToExpoSqlite(database));
  const executed = [];
  const orm = drizzle(async (query, params, method) => {
    executed.push(query);
    const statement = database.prepare(query); statement.setReturnArrays(true);
    if (method === 'run') { statement.run(...params); return { rows: [] }; }
    const rows = statement.all(...params);
    return { rows: method === 'get' ? rows[0] : rows };
  });
  const { findLiveTreeAtCoordinate } = loadTypescript('src/modules/drawer/presentation/screens/RegisterTree/data/duplicateCoordinateService.ts', {
    '@modules/database/config': { getDb: () => orm }, '@db/schema/arbol': schema['./schema/arbol'],
    '@db/schema/caracteristica': schema['./schema/caracteristica'], '@db/schema/local_drafts': schema['./schema/local_drafts'],
    'drizzle-orm': drizzleOrm, '@utils/storage': { StorageService: { getSelectedTenantId: async () => 7 } },
  });
  const addServerTree = (id, { lat, lng, vivo = 1, tenantId = 7, codigo = id }) => {
    database.exec(`INSERT INTO tb_arbol (id_a, codigo, colectorRegistro, idEspecie, idSitioSeccion, idUsuarioHabilito, tenantId, habilitado, vivo)
      VALUES ('${id}', '${codigo}', 'x', 1, 1, 'u', ${tenantId}, 1, ${vivo});
      INSERT INTO tb_caracteristica (idArbol, idMetaCaracteristica, valor, habilitado) VALUES ('${id}', 3, '${lat}', 1), ('${id}', 2, '${lng}', 1);`);
  };
  const addLocalTree = (id, { lat, lng, vivo = 1, remoteTreeId = null, codigoFinal = null }) => {
    database.exec(`INSERT INTO tb_sitio_local (id_s, idArbol, nombre, acronimoSitio) VALUES (NULL, '${id}', 'Sitio', 'GPS');
      INSERT INTO tb_arbol_local (id_a, codigo, colectorRegistro, idEspecie, idSitio, tenantId, habilitado, vivo, remoteTreeId, codigoFinal)
      VALUES ('${id}', '${id}', 'x', 1, 1, 7, 1, ${vivo}, ${remoteTreeId ? `'${remoteTreeId}'` : 'NULL'}, ${codigoFinal ? `'${codigoFinal}'` : 'NULL'});
      INSERT INTO tb_caracteristica_local (idArbol, contenido, habilitado) VALUES ('${id}', '${JSON.stringify({ lat: String(lat), lng: String(lng) })}', 1);`);
  };
  return { database, executed, findLiveTreeAtCoordinate, addServerTree, addLocalTree };
}

test('detecta el árbol vivo del espejo en la coordenada exacta y deja pasar vecinos, muertos y otros tenants', async () => {
  const s = setup();
  try {
    s.addServerTree('vivo', { lat: -3.993001, lng: -79.204001, codigo: '67F9XQ8X+XXA' });
    s.addServerTree('muerto', { lat: -3.99, lng: -79.2, vivo: 0 });
    s.addServerTree('vecino', { lat: -3.99301, lng: -79.204001 });
    s.addServerTree('ajeno', { lat: -3.5, lng: -79.5, tenantId: 9 });
    assert.deepEqual(await s.findLiveTreeAtCoordinate('-3.993001', '-79.204001'), { id: 'vivo', code: '67F9XQ8X+XXA', source: 'server' });
    // Tolerancia ~1e-6°: misma lectura de GPS con otro redondeo.
    assert.equal((await s.findLiveTreeAtCoordinate(-3.9930015, -79.2040005))?.id, 'vivo');
    assert.equal(await s.findLiveTreeAtCoordinate(-3.99, -79.2), null, 'un árbol muerto no ocupa el punto');
    assert.equal(await s.findLiveTreeAtCoordinate(-3.99302, -79.204001), null, 'vecino a más de la tolerancia');
    assert.equal(await s.findLiveTreeAtCoordinate(-3.5, -79.5), null, 'árbol de otro tenant');
    assert.equal(await s.findLiveTreeAtCoordinate('', '-79.2'), null);
    assert.equal(await s.findLiveTreeAtCoordinate(-3.993001, -79.204001, { excludeTreeIds: ['vivo'] }), null, 'editar el propio árbol no se bloquea');
  } finally { s.database.close(); }
});

test('la coordenada se filtra en SQL: sin GROUP BY ni JOIN, con la tolerancia en la consulta', async () => {
  const s = setup();
  try {
    for (let i = 0; i < 50; i++) s.addServerTree(`t-${i}`, { lat: -4 + i / 1000, lng: -79.2 });
    s.executed.length = 0;
    assert.equal((await s.findLiveTreeAtCoordinate(-4 + 7 / 1000, -79.2))?.id, 't-7');
    const query = s.executed.find(q => q.includes('"tb_arbol"') && !q.includes('tb_arbol_local'));
    assert.ok(query, 'consulta al espejo');
    assert.doesNotMatch(query, /group by/i);
    assert.doesNotMatch(query, /left join/i);
    assert.match(query, /between \? and \?/i);
  } finally { s.database.close(); }
});

test('un borrador local vivo también ocupa el punto y se identifica por su id remoto cuando lo tiene', async () => {
  const s = setup();
  try {
    s.addLocalTree('local-1', { lat: -3.1, lng: -79.1, codigoFinal: '67F9XQ8X+XXB' });
    s.addLocalTree('local-2', { lat: -3.2, lng: -79.2, remoteTreeId: 'srv-2' });
    s.addLocalTree('local-3', { lat: -3.3, lng: -79.3, vivo: 0 });
    assert.deepEqual(await s.findLiveTreeAtCoordinate(-3.1, -79.1), { id: 'local-1', code: '67F9XQ8X+XXB', source: 'local' });
    assert.equal((await s.findLiveTreeAtCoordinate(-3.2, -79.2))?.id, 'srv-2');
    assert.equal(await s.findLiveTreeAtCoordinate(-3.2, -79.2, { excludeTreeIds: ['srv-2'] }), null);
    assert.equal(await s.findLiveTreeAtCoordinate(-3.3, -79.3), null);
  } finally { s.database.close(); }
});
