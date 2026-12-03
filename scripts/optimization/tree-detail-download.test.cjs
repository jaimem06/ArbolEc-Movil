const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const base = 'src/modules/drawer/presentation/screens/';
// Módulo puro (sin imports): códigos estables de la API de permisos por asignación.
const apiErrorCodes = loadTypescript('src/utils/apiErrorCodes.ts', {});
const fullDetail = () => ({ properties: {
  _dataType: 'full', id: 'remote-1', code: 'LOJ-001', alive: true,
  attributes: [
    { value: '-3.99', metaFeature: { key: 'latY' } },
    { value: '-79.20', metaFeature: { key: 'longX' } },
    { value: '32', metaFeature: { key: 'dap' } },
  ],
  inconveniences: [{ name: 'Estado fitosanitario', type: { key: 'calidadRaiz', value: 'Bueno' } }],
} });

function fixture({ payload = fullDetail(), online = true, status = 200, photosFail = false, writeFail = false } = {}) {
  const calls = [], writes = [], photoCalls = [];
  const api = loadTypescript(`${base}TreeList/data/TreeApiService.ts`, {
    '../../../../../../config/apiConfig': { API_CONFIG: { TREE: { FEATURE_GET: id => `https://example.test/feature/${id}` } } },
    '@modules/auth/data/secureStorage': { getToken: async () => 'session-token' },
    '../../../../../../utils/networkService': { hasInternetConnection: async () => online },
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => 7 } },
    '../../RegisterTree/utils/registrationStatus': {}, '../../RegisterTree/data/registerService': {},
    '@utils/apiErrorCodes': apiErrorCodes,
    '@services/sessionGuard': { handleAccountDisabledResponse: () => false },
  });
  const detail = loadTypescript(`${base}RegisterTree/data/treeDetailService.ts`, {
    'drizzle-orm': { eq: () => ({}), sql: () => ({}) },
    '../utils/mapFormToRecordFields': loadTypescript(`${base}RegisterTree/utils/mapFormToRecordFields.ts`, {}),
    '../../../../../database/config': { getDb: () => ({
      select: () => ({ from: () => ({ where: async () => [{ updatedAt: 1700000000 }] }) }),
      insert: () => ({ values: row => ({ onConflictDoUpdate: async () => {
        if (writeFail) throw new Error('SQLite write failed');
        writes.push(row);
      } }) }),
    }) },
    '../../../../../../db/schema/arbol': { tb_arbol: { id_a: 'id_a' } },
    '../../../../../../db/schema/local_drafts': { tb_arbol_detalle_local: { id_a: 'id_a' } },
    '../../TreeList/data/TreeApiService': api,
    './registerService': { getTreePhotos: async id => {
      photoCalls.push(id);
      if (photosFail) throw new Error('HTTP 503');
      return [{ url: 'https://example.test/a.jpg' }, { url: 'https://example.test/b.jpg', es_principal: 1 }];
    } },
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => 7 } },
  });
  return {
    ...api, ...detail, calls, writes, photoCalls,
    async run(action) {
      const previous = global.fetch;
      global.fetch = async (url, options) => {
        calls.push({ url, ...options });
        return { ok: status === 200, status, json: async () => payload };
      };
      try { return await action(); } finally { global.fetch = previous; }
    },
  };
}

test('descarga real de detalle válido: completa la cache con datos y fotos, sin adoptar el árbol', async () => {
  const s = fixture();
  assert.deepEqual(await s.run(() => s.prepareTreeDetail('remote-1')), { success: true });
  assert.equal(s.calls[0].headers.Authorization, 'Bearer session-token');
  // La API (nov. 2026) ya no lee x-tenant-id: el permiso se decide por el tenant del árbol en la BD.
  assert.equal(s.calls[0].headers['x-tenant-id'], undefined);
  assert.deepEqual(s.photoCalls, ['remote-1']);
  assert.equal(s.writes.length, 1);
  const row = s.writes[0], form = JSON.parse(row.detalleForm);
  assert.equal(row.id_a, 'remote-1');
  assert.equal(row.tenantId, 7);
  assert.equal(row.detailComplete, true);
  assert.equal(row.photosLoaded, true);
  assert.equal(row.detailUpdatedAt, 1700000000000);
  assert.equal(form.diametro, '32');
  assert.equal(form.lat, '-3.99');
  assert.equal(form.lng, '-79.20');
  assert.equal(form.fitosanitario.raiz, 'Bueno');
  assert.equal(form.principalPhotoIndex, 1);
  assert.deepEqual(form.photoUris, JSON.parse(row.photoUris));
  assert.equal(Object.hasOwn(row, 'syncStatus'), false);
});

test('la ficha conserva taxonomía, estado, medidas cero y campos fuera del resumen', async () => {
  const payload = fullDetail(), p = payload.properties;
  Object.assign(p, { alive: false, estadoRegistro: 'en_revision', locationReference: 'Frente al parque',
    prioridadAtencion: 'alta', specie: { id: 8, name: 'Inga edulis', family: { id: 3, name: 'Fabaceae' }, pseudonym: [{ id: 2, name: 'Guaba' }] },
    site: { id: 4, name: 'Jipiro', zoneType: 'Parque', siteType: 'Jardinera' },
  });
  for (const [key, value] of [['cap', '100'], ['hc', 0], ['altitud', 0], ['bifurcaciones', '2'], ['inclArbol', '15'], ['compInclArbol', 'Norte']]) {
    p.attributes.push({ value, metaFeature: { key } });
  }
  const s = fixture({ payload });
  await s.run(() => s.prepareTreeDetail('remote-1'));
  const form = JSON.parse(s.writes[0].detalleForm);
  for (const [key, value] of Object.entries({ familia: 'Fabaceae', familiaId: 3, especie: 'Inga edulis', especieId: 8,
    nombreComun: 'Guaba', sitio: 'Jipiro', sitioId: 4, estadoActual: 'Muerto', estadoRegistro: 'en_revision',
    circunferencia: '100', alturaComercial: '0', altitud: '0', bifurcaciones: '2', inclArbol: '15', compInclArbol: 'Norte',
    referencia_ubicacion: 'Frente al parque', prioridadAtencion: 'alta', ejeVerde: 'Parque', emplazamiento: 'Jardinera',
  })) assert.equal(form[key], value, key);
});

test('usa el ID remoto en HTTP y conserva el ID local de cache cuando son diferentes', async () => {
  const s = fixture();
  await s.run(() => s.prepareTreeDetail('remote-1', 'local-uuid'));
  assert.equal(s.calls[0].url, 'https://example.test/feature/remote-1');
  assert.deepEqual(s.photoCalls, ['remote-1']);
  assert.equal(s.writes[0].id_a, 'local-uuid');
});

test('acepta colecciones vacías y la respuesta plana heredada sin confundirlas con datos faltantes', async () => {
  for (const flat of [false, true]) {
    const props = { id: 'remote-1', attributes: [], inconveniences: [] };
    const s = fixture({ payload: flat ? props : { properties: props } });
    const result = await s.run(() => s.getTreeById('remote-1'));
    assert.equal(result.success, true);
    assert.equal(result.complete, true);
  }
});

for (const [label, change] of [
  ['árbol inexistente con HTTP 200', p => { p.attributes = null; p.inconveniences = null; }],
  ['respuesta de popup', p => { p._dataType = 'popup'; }],
  ['ID de otro árbol', p => { p.id = 'remote-other'; }],
  ['inconvenientes ausentes', p => { delete p.inconveniences; }],
]) {
  test(`no marca listo ni sobrescribe la cache: ${label}`, async () => {
    const payload = fullDetail(); change(payload.properties);
    const s = fixture({ payload });
    assert.equal((await s.run(() => s.prepareTreeDetail('remote-1'))).error, 'DETAIL_INCOMPLETE');
    assert.equal(s.writes.length, 0);
    assert.equal(s.photoCalls.length, 0);
  });
}

test('un JSON nulo también se rechaza como detalle incompleto', async () => {
  const s = fixture({ payload: null });
  assert.equal((await s.run(() => s.prepareTreeDetail('remote-1'))).error, 'DETAIL_INCOMPLETE');
  assert.equal(s.writes.length, 0);
});

test('sin internet no hace peticiones ni altera datos locales', async () => {
  const s = fixture({ online: false });
  assert.equal((await s.run(() => s.prepareTreeDetail('remote-1'))).error, 'NO_CONNECTION');
  assert.equal(s.calls.length, 0);
  assert.equal(s.writes.length, 0);
});

test('si falla el servidor o las fotos no guarda un detalle editable incompleto', async () => {
  for (const options of [{ status: 500 }, { photosFail: true }]) {
    const s = fixture(options);
    assert.equal((await s.run(() => s.prepareTreeDetail('remote-1'))).success, false);
    assert.equal(s.writes.length, 0);
  }
});

test('un fallo al guardar en SQLite se propaga para mostrar el error en pantalla', async () => {
  const s = fixture({ writeFail: true });
  await assert.rejects(s.run(() => s.prepareTreeDetail('remote-1')), /SQLite write failed/);
});

test('la API de fotos distingue una lista vacía válida de una respuesta incompleta', async () => {
  const { getTreePhotos } = loadTypescript(`${base}RegisterTree/data/registerService.ts`, {
    '../../../../../../config/apiConfig': { API_CONFIG: { TREE: { PHOTO_LIST: id => `https://example.test/photos/${id}` } } },
    '@utils/storage': { StorageService: { getSelectedTenantId: async () => 7 } },
    '@modules/auth/data/secureStorage': { getToken: async () => 'session-token' },
    '@modules/database/config': {}, '@utils/apiUtils': {}, '@db/schema/sitio': {}, 'drizzle-orm': {},
    './photoPrincipal': {}, '../utils/registrationStatus': {}, './selectService': {}, '@utils/multipartUpload': {},
    '@utils/apiErrorCodes': apiErrorCodes,
    '@services/sessionGuard': { handleAccountDisabledResponse: () => false },
  });
  const previous = global.fetch;
  try {
    for (const payload of [{}, { photos: null }, { photos: [null] }, { photos: [{ url: '' }] }]) {
      global.fetch = async () => ({ ok: true, json: async () => payload });
      await assert.rejects(getTreePhotos('remote-1'), /lista válida/);
    }
    global.fetch = async () => ({ ok: true, json: async () => ({ photos: [] }) });
    assert.deepEqual(await getTreePhotos('remote-1'), []);
  } finally { global.fetch = previous; }
});
