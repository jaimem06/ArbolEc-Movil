const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const orm = require('drizzle-orm');
const core = require('drizzle-orm/sqlite-core');
const { drizzle } = require('drizzle-orm/sqlite-proxy');
const { loadTypescript } = require('./load-typescript.cjs');

function setup() {
  const db = new DatabaseSync(':memory:');
  const fields = ['idInterno', 'id_a', 'codigo', 'foto', 'arbolVerificado', 'estadoRegistro', 'observacionesRevision',
    'comentario', 'eventId', 'googleCode', 'googleCodeSuffix', 'codeMode', 'vivo', 'idEspecie', 'idSitioSeccion', 'tenantId',
    'habilitado', 'colectorRegistro', 'idUsuarioHabilito', 'fechaRegistro', 'fecha_actualizo', 'deleted_at', 'reason_deleted',
    'biomasaCalculada', 'biomasaValida'];
  const dates = ['fechaRegistro', 'fecha_actualizo'];
  const tb_arbol = core.sqliteTable('tb_arbol', Object.fromEntries(fields.map(name => [name,
    name === 'id_a' ? core.text(name).primaryKey()
      : dates.includes(name) ? core.integer(name, { mode: 'timestamp' })
      : ['arbolVerificado', 'vivo', 'habilitado', 'biomasaValida'].includes(name) ? core.integer(name, { mode: 'boolean' })
      : ['idInterno', 'idEspecie', 'idSitioSeccion', 'tenantId'].includes(name) ? core.integer(name) : core.text(name),
  ])));
  const tb_caracteristica = core.sqliteTable('tb_caracteristica', {
    idArbol: core.text('idArbol'), idMetaCaracteristica: core.integer('idMetaCaracteristica'), valor: core.text('valor'), habilitado: core.integer('habilitado'),
  });
  const tb_especie = core.sqliteTable('tb_especie', { id_e: core.integer('id_e') });
  const tb_sitio_seccion = core.sqliteTable('tb_sitio_seccion', { id_ss: core.integer('id_ss') });
  for (const table of [tb_arbol, tb_caracteristica, tb_especie, tb_sitio_seccion]) {
    const { name, columns } = core.getTableConfig(table);
    db.exec(`CREATE TABLE ${name} (${columns.map(c => `"${c.name}"${c.primary ? ' PRIMARY KEY' : ''}`).join(', ')})`);
  }
  db.exec('INSERT INTO tb_especie VALUES (1); INSERT INTO tb_sitio_seccion VALUES (1)');
  const proxy = drizzle(async (query, params, method) => {
    const stmt = db.prepare(query); stmt.setReturnArrays(true);
    if (method === 'run') { stmt.run(...params); return { rows: [] }; }
    const rows = stmt.all(...params); return { rows: method === 'get' ? rows[0] : rows };
  });
  const { TenantTreeRepository } = loadTypescript('src/sync/repositories/TenantTreeRepository.ts', {
    '@modules/database/config': { getDb: () => proxy }, '@db/schema/arbol': { tb_arbol },
    '@db/schema/caracteristica': { tb_caracteristica }, '@db/schema/especie': { tb_especie }, '@db/schema/sitio': { tb_sitio_seccion },
    'drizzle-orm': orm, '../SyncableRepository': { SyncableRepository: class {} },
    '@config/apiConfig': { API_CONFIG: { TREE: { TENANT_LOCATIONS: 'https://example.test/tree/tenant-locations' } } },
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => 7 } },
    '../services/SyncSkipService': { SyncSkipService: { clearResolved: async () => {} } },
  });
  return { db, repository: new TenantTreeRepository() };
}
const tree = extras => ({ id_a: 'remote-1', codigo: 'LOJ-001', idEspecie: 1, idSitioSeccion: 1,
  tenantId: 7, habilitado: true, vivo: true, arbolVerificado: false, biomasaValida: false, ...extras });

test('la sincronización guarda fotos al insertar y actualiza la galería existente sin crear borradores', async () => {
  const s = setup();
  const photos = ['https://example.test/app2/tree-photos/proxy/trees/0_100.webp'];
  try {
    await s.repository.upsertAll([tree({ photoUris: photos })]);
    assert.deepEqual(JSON.parse(s.db.prepare('SELECT foto FROM tb_arbol').get().foto), photos);
    const updated = [...photos, 'https://example.test/app2/tree-photos/proxy/trees/1_101.webp'];
    await s.repository.upsertAll([tree({ photoUris: updated })]);
    assert.deepEqual(JSON.parse(s.db.prepare('SELECT foto FROM tb_arbol').get().foto), updated);
    assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM tb_arbol').get().n, 1);
  } finally { s.db.close(); }
});

test('backend anterior sin photoUris conserva fotos; lista vacía explícita sí actualiza el espejo', async () => {
  const s = setup();
  try {
    const photos = ['https://example.test/tree.jpg'];
    await s.repository.upsertAll([tree({ photoUris: photos })]);
    await s.repository.upsertAll([tree({ comentario: 'Servidor anterior' })]);
    assert.deepEqual(JSON.parse(s.db.prepare('SELECT foto FROM tb_arbol').get().foto), photos);
    await s.repository.upsertAll([tree({ photoUris: [] })]);
    assert.deepEqual(JSON.parse(s.db.prepare('SELECT foto FROM tb_arbol').get().foto), []);
  } finally { s.db.close(); }
});
