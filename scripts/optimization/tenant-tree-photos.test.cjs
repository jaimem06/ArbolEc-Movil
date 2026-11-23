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
  const tb_tipo_categoria = core.sqliteTable('tb_tipo_categoria', { id_ctgT: core.integer('id_ctgT').primaryKey() });
  const tb_inconveniente = core.sqliteTable('tb_inconveniente', {
    id_i: core.integer('id_i').primaryKey({ autoIncrement: true }), idArbol: core.text('idArbol'),
    idTipoCategoria: core.integer('idTipoCategoria'), inforExtra: core.text('inforExtra'), habilitado: core.integer('habilitado'),
  });
  for (const table of [tb_arbol, tb_caracteristica, tb_especie, tb_sitio_seccion, tb_tipo_categoria, tb_inconveniente]) {
    const { name, columns } = core.getTableConfig(table);
    db.exec(`CREATE TABLE ${name} (${columns.map(c => `"${c.name}"${c.primary ? ' PRIMARY KEY' : ''}`).join(', ')})`);
  }
  db.exec('INSERT INTO tb_especie VALUES (1); INSERT INTO tb_sitio_seccion VALUES (1); INSERT INTO tb_tipo_categoria VALUES (60), (62)');
  const executed = [];
  const proxy = drizzle(async (query, params, method) => {
    executed.push(query.trim().toLowerCase());
    const stmt = db.prepare(query); stmt.setReturnArrays(true);
    if (method === 'run') { stmt.run(...params); return { rows: [] }; }
    const rows = stmt.all(...params); return { rows: method === 'get' ? rows[0] : rows };
  });
  const repullRequests = { count: 0 };
  const { TenantTreeRepository } = loadTypescript('src/sync/repositories/TenantTreeRepository.ts', {
    '@modules/database/config': { getDb: () => proxy }, '@db/schema/arbol': { tb_arbol },
    '@db/schema/caracteristica': { tb_caracteristica }, '@db/schema/especie': { tb_especie }, '@db/schema/sitio': { tb_sitio_seccion },
    '@db/schema/extras': { tb_inconveniente }, '@db/schema/categorias': { tb_tipo_categoria },
    'drizzle-orm': orm, '../SyncableRepository': { SyncableRepository: class {} },
    '@config/apiConfig': { API_CONFIG: { TREE: { TENANT_LOCATIONS: 'https://example.test/tree/tenant-locations' } } },
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => 7 } },
    '../services/SyncSkipService': { SyncSkipService: { clearResolved: async () => {} } },
    '../LocalVersionStore': { LocalVersionStore: {
      requestTreeContractRepull: async () => { repullRequests.count += 1; return true; },
      completeTreeContractRepull: async () => { repullRequests.completed = (repullRequests.completed ?? 0) + 1; return false; },
    } },
    '../inventoryScope': {
      INVENTORY_SCOPE_QUERY: 'scope=canton',
      // Lectura de AsyncStorage: se anota en la misma bitácora que las sentencias SQL para comprobar
      // que no ocurre con una transacción abierta.
      getInventoryTenantIds: async (id) => { executed.push('storage:inventory'); return [id]; },
      rememberInventoryTenantIds: async () => {},
    },
  });
  return { db, repository: new TenantTreeRepository(), repullRequests, executed };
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

test('los inconvenientes del árbol aterrizan en tb_inconveniente, se reemplazan al re-sincronizar y omiten tipos desconocidos', async () => {
  const s = setup();
  const rows = () => s.db.prepare('SELECT idTipoCategoria, inforExtra, habilitado FROM tb_inconveniente ORDER BY idTipoCategoria').all().map(row => ({ ...row }));
  try {
    await s.repository.upsertAll([tree({ inconveniences: [
      { idTipoCategoria: 60, inforExtra: null }, { idTipoCategoria: 62, inforExtra: 'cerca de la vía' },
      // Tipo ausente del catálogo local (FK activa en el teléfono): se omite sin abortar el resto.
      { idTipoCategoria: 999, inforExtra: null },
    ] })]);
    assert.deepEqual(rows(), [{ idTipoCategoria: 60, inforExtra: null, habilitado: 1 }, { idTipoCategoria: 62, inforExtra: 'cerca de la vía', habilitado: 1 }]);
    // Re-sincronizar reemplaza el conjunto (sin duplicar) y una lista vacía explícita lo limpia.
    await s.repository.upsertAll([tree({ inconveniences: [{ idTipoCategoria: 62 }] })]);
    assert.deepEqual(rows(), [{ idTipoCategoria: 62, inforExtra: null, habilitado: 1 }]);
    await s.repository.upsertAll([tree({ inconveniences: [] })]);
    assert.deepEqual(rows(), []);
    // Backend anterior (sin el campo): conserva lo que había y programa UNA descarga completa de
    // árboles (contrato pendiente) para cuando el backend se actualice; no se repite en la misma sesión.
    await s.repository.upsertAll([tree({ inconveniences: [{ idTipoCategoria: 60 }] })]);
    assert.equal(s.repullRequests.count, 0);
    await s.repository.upsertAll([tree({})]);
    assert.deepEqual(rows(), [{ idTipoCategoria: 60, inforExtra: null, habilitado: 1 }]);
    assert.equal(s.repullRequests.count, 1);
    await s.repository.upsertAll([tree({})]);
    assert.equal(s.repullRequests.count, 1, 'una sola vez por ejecución');
  } finally { s.db.close(); }
});

test('cada chunk se escribe en una transacción real (BEGIN IMMEDIATE … COMMIT) y los árboles existentes van en el mismo upsert', async () => {
  const s = setup();
  await s.repository.upsertAll([tree(), tree({ id_a: 'remote-2', codigo: 'LOJ-002' })]);
  s.executed.length = 0;
  // Re-pull con un árbol existente y uno nuevo: ni un UPDATE por fila ni sentencias fuera de transacción.
  await s.repository.upsertAll([tree({ codigo: 'LOJ-001-B' }), tree({ id_a: 'remote-3', codigo: 'LOJ-003' })]);
  const writes = s.executed.filter(q => /^(insert|update|delete)/.test(q));
  assert.ok(writes.length > 0);
  let open = false; let begins = 0;
  for (const q of s.executed) {
    if (q.startsWith('begin')) { assert.equal(open, false, 'transacciones anidadas'); open = true; begins += 1; }
    else if (q.startsWith('commit')) { assert.equal(open, true); open = false; }
    else if (/^(insert|update|delete)/.test(q)) assert.equal(open, true, `escritura fuera de transacción: ${q.slice(0, 60)}`);
  }
  assert.equal(open, false, 'transacción sin cerrar');
  assert.ok(begins >= 2, 'fase de reconcile y al menos un chunk');
  assert.equal(s.executed.filter(q => q.startsWith('update "tb_arbol" set "codigo" = ?, "foto"')).length, 0, 'sin UPDATE por árbol existente');
  assert.equal(s.executed.filter(q => q.startsWith('insert into "tb_arbol"')).length, 1, 'un solo upsert para nuevos y existentes');
  assert.deepEqual(s.db.prepare('SELECT id_a, codigo FROM tb_arbol ORDER BY id_a').all().map(r => `${r.id_a}:${r.codigo}`), ['remote-1:LOJ-001-B', 'remote-2:LOJ-002', 'remote-3:LOJ-003']);
});

test('la descarga completa lee el alcance del inventario (AsyncStorage) antes de abrir la transacción, nunca dentro', async () => {
  const s = setup();
  try {
    await s.repository.upsertAll([tree()], { isFullSync: true });
    const storageReads = s.executed.filter(q => q === 'storage:inventory');
    assert.equal(storageReads.length, 1, 'una sola lectura del alcance por descarga completa');
    let open = false;
    for (const q of s.executed) {
      if (q.startsWith('begin')) open = true;
      else if (q.startsWith('commit') || q.startsWith('rollback')) open = false;
      else if (q === 'storage:inventory') assert.equal(open, false, 'AsyncStorage con la transacción abierta: el hilo queda libre y un guardado del usuario rompería con "cannot start a transaction within a transaction"');
    }
    assert.ok(s.executed.indexOf('storage:inventory') < s.executed.findIndex(q => q.startsWith('begin')), 'se lee antes del primer BEGIN');
  } finally { s.db.close(); }
});
