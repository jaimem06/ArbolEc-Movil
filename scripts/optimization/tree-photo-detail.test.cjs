'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

// Fotos de árboles en listas: variantes reducidas, origen de la API y campos de la ficha.
const BASE = 'https://arbolec.unl.edu.ec/app2';
const photoUrl = loadTypescript('src/utils/treePhotoUrl.ts', {
  '@config/apiConfig': { API_CONFIG: { BASE_URL: BASE } },
});
const utils = 'src/modules/drawer/presentation/screens/RegisterTree/utils/';
const { mapFormToRecordFields, mergeRecordDetailFields } = loadTypescript(`${utils}mapFormToRecordFields.ts`, {});
const { mapMirrorCharacteristics, mapMirrorInconveniences, mapLocalJsonToRecordFields } = loadTypescript(`${utils}mirrorRecordFields.ts`, {});

const proxy = (key, origin = 'http://localhost:4000') => `${origin}/app2/tree-photos/proxy/${key}`;

test('las variantes reducidas solo existen para fotos nuevas del proxy; el resto queda intacto', () => {
  assert.equal(photoUrl.treePhotoVariantUri(proxy('trees/abc/1.webp'), 'th'), proxy('trees/abc/1_th.webp', BASE.replace('/app2', '')));
  assert.equal(photoUrl.treePhotoVariantUri(proxy('trees/abc/1.webp'), 'md'), proxy('trees/abc/1_md.webp', BASE.replace('/app2', '')));
  // Ya es una variante, legacy sin variantes o no es webp: no se toca (salvo el origen).
  assert.equal(photoUrl.treePhotoVariantUri(proxy('trees/abc/1_md.webp'), 'th'), proxy('trees/abc/1_md.webp', BASE.replace('/app2', '')));
  assert.equal(photoUrl.treePhotoVariantUri(proxy('arbolec/x/trees/u/1_1.webp'), 'th'), proxy('arbolec/x/trees/u/1_1.webp', BASE.replace('/app2', '')));
  assert.equal(photoUrl.treePhotoVariantUri(proxy('trees/abc/1.jpg'), 'th'), proxy('trees/abc/1.jpg', BASE.replace('/app2', '')));
  // Rutas locales y otros hosts: sin cambios.
  assert.equal(photoUrl.treePhotoVariantUri('file:///tree/a.jpg', 'th'), 'file:///tree/a.jpg');
  assert.equal(photoUrl.treePhotoVariantUri('https://cdn.example.test/foto.webp', 'md'), 'https://cdn.example.test/foto.webp');
  assert.equal(photoUrl.treePhotoVariantUri('', 'th'), '');
});

test('el origen del backend (localhost en desarrollo) se cambia por el de la app y se conserva la ruta', () => {
  assert.equal(photoUrl.normalizeTreePhotoUri(proxy('trees/a/1.webp')), 'https://arbolec.unl.edu.ec/app2/tree-photos/proxy/trees/a/1.webp');
  assert.equal(photoUrl.normalizeTreePhotoUri('  ' + proxy('trees/a/1.webp') + '  '), 'https://arbolec.unl.edu.ec/app2/tree-photos/proxy/trees/a/1.webp');
  assert.equal(photoUrl.normalizeTreePhotoUri(proxy('trees/a/1.webp'), 'http://10.0.0.5:4000/app2'), proxy('trees/a/1.webp', 'http://10.0.0.5:4000'));
  assert.equal(photoUrl.normalizeTreePhotoUri(proxy('trees/a/1.webp'), ''), proxy('trees/a/1.webp'), 'sin base conocida se deja igual');
  assert.deepEqual(photoUrl.resolveTreePhotoSources(proxy('trees/a/1.webp'), 'th'), {
    preview: 'https://arbolec.unl.edu.ec/app2/tree-photos/proxy/trees/a/1_th.webp',
    full: 'https://arbolec.unl.edu.ec/app2/tree-photos/proxy/trees/a/1.webp',
  });
  assert.deepEqual(photoUrl.resolveTreePhotoSources('file:///a.jpg'), { preview: 'file:///a.jpg', full: 'file:///a.jpg' });
});

test('la ficha descargada se aplana para la tarjeta sin campos vacíos y sin pisar el espejo', () => {
  const fields = mapFormToRecordFields({
    nombreComun: ' Guaba ', lat: '-3.99', lng: '', diametro: '32', alturaTotal: undefined,
    fitosanitario: { raiz: 'Bueno', fuste: '' }, riesgos: { caida: 'Alto' }, acciones: 'Poda',
    codigoFinal: 'LOJ-1', especie: 'Inga edulis', photoUris: ['x'],
  });
  assert.deepEqual(fields, { nombreComun: 'Guaba', lat: '-3.99', diametro: '32', fitoRaiz: 'Bueno', riesgoCaida: 'Alto', acciones: 'Poda' });
  assert.deepEqual(mapFormToRecordFields(null), {});
  const merged = mergeRecordDetailFields({ id_a: 't', nombreComun: null, lat: '', prioridadAtencion: 'Alta' }, { nombreComun: 'Guaba', lat: '-3.99', prioridadAtencion: 'Baja' });
  assert.deepEqual(merged, { id_a: 't', nombreComun: 'Guaba', lat: '-3.99', prioridadAtencion: 'Alta' });
});

test('el espejo del servidor se traduce a los mismos campos: características por key y sanidad por categoría', () => {
  assert.deepEqual(mapMirrorCharacteristics([
    { key: 'latY', valor: '-3.99' }, { key: 'longX', valor: '-79.2' }, { key: 'dap', valor: '35.5' },
    { key: 'copaEW', valor: '4' }, { key: 'fusteRectitud', valor: 'Recto' }, { key: 'dap', valor: '99' },
    { key: 'desconocida', valor: '1' }, { key: null, valor: '2' }, { key: 'ht', valor: '' },
  ]), { lat: '-3.99', lng: '-79.2', diametro: '35.5', copaEO: '4', rectitud: 'Recto' });

  assert.deepEqual(mapMirrorInconveniences([
    { key: 'calidadRaiz', enumValue: 'Bueno', inforExtra: null, descripcion: 'Raíz', categoria: 'Estado fitosanitario' },
    { key: 'rsgoCaida', enumValue: 'Alto', inforExtra: null, descripcion: 'Caida', categoria: 'Riesgos potenciales' },
    { key: 'generalRiskLevel', enumValue: 'Medio', inforExtra: null, descripcion: 'Nivel', categoria: 'Riesgos potenciales' },
    { key: 'riesgoOtros', enumValue: null, inforExtra: 'Cerca de escuela', descripcion: 'Otros riesgos', categoria: 'Riesgos potenciales' },
    { key: 'enfHongos', enumValue: null, inforExtra: null, descripcion: 'Hongos', categoria: 'Presencia de enfermedades' },
    { key: 'enfHongos', enumValue: null, inforExtra: null, descripcion: 'Hongos', categoria: 'Presencia de enfermedades' },
    { key: 'ubiRaiz', enumValue: null, inforExtra: null, descripcion: 'Raíz', categoria: 'Ubicación de las enfermedades' },
    { key: 'plgPulgon', enumValue: null, inforExtra: null, descripcion: 'Pulgón', categoria: null, idCategoria: 4 },
    { key: 'probFisicosOtros', enumValue: null, inforExtra: 'Grafiti', descripcion: 'Otros problemas físicos', categoria: 'Problemas físicos' },
    { key: 'accPoda', enumValue: null, inforExtra: null, descripcion: 'Poda', categoria: 'Acciones recomendadas' },
    { key: 'x', enumValue: null, inforExtra: null, descripcion: 'Sin categoría', categoria: null, idCategoria: 99 },
  ]), {
    fitoRaiz: 'Bueno', riesgoCaida: 'Alto', nivelRiesgoGeneral: 'Medio', riesgoOtros: 'Cerca de escuela',
    enfermedades: 'Hongos', ubicEnfermedades: 'Raíz', plagas: 'Pulgón', problemasFisicos: 'Grafiti', acciones: 'Poda',
  });

  assert.deepEqual(mapLocalJsonToRecordFields(
    { dap: '50', ht: '', copaEW: '3', fusteRectitud: 'Recto' },
    { enfermedades: 'Hongos', rsgoCaida: 'Medio', rsgoAfeccionConstr: '', calidadCopa: 'Regular' },
  ), { diametro: '50', copaEO: '3', rectitud: 'Recto', enfermedades: 'Hongos', fitoCopa: 'Regular', riesgoCaida: 'Medio' });
});

test('RemotePhoto: variante primero, foto completa si la variante falla y error con reintento', () => {
  const slots = []; let cursor = 0; const effects = [];
  const react = {
    memo: fn => fn, createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], v => { slots[i] = typeof v === 'function' ? v(slots[i]) : v; }]; },
    useCallback: fn => { cursor++; return fn; },
    useEffect: fn => { cursor++; effects.push(fn); },
  };
  const Component = loadTypescript('src/components/RemotePhoto/RemotePhoto.tsx', {
    react, 'expo-image': { Image: 'ExpoImage' }, '@expo/vector-icons': { MaterialIcons: 'Icon' },
    'react-native': { ActivityIndicator: 'ActivityIndicator', Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: s => s, absoluteFill: { position: 'absolute' } } },
    '@styles/theme': { colors: { background: { input: '#eee' }, primary: { dark: '#000' } } },
    '@utils/treePhotoUrl': photoUrl,
  }).default;
  const find = (node, type) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(n => find(n, type)) : [...(node.type === type ? [node] : []), ...find(node.props?.children, type)];
  const render = () => { cursor = 0; return Component({ uri: proxy('trees/a/1.webp'), variant: 'th', style: {} }); };

  let tree = render();
  let image = find(tree, 'ExpoImage')[0];
  assert.match(image.props.source.uri, /1_th\.webp$/);
  assert.equal(find(tree, 'ActivityIndicator').length, 1, 'cargando: spinner visible');
  image.props.onError();
  tree = render(); image = find(tree, 'ExpoImage')[0];
  assert.match(image.props.source.uri, /1\.webp$/, 'sin variante: cae a la foto completa');
  image.props.onLoad();
  tree = render();
  assert.equal(find(tree, 'ActivityIndicator').length, 0);
  assert.equal(find(tree, 'Pressable').length, 0);
  find(tree, 'ExpoImage')[0].props.onError();
  tree = render();
  assert.equal(find(tree, 'ExpoImage').length, 0, 'error: se retira la imagen');
  const retry = find(tree, 'Pressable')[0];
  assert.ok(retry, 'error: aviso con reintento');
  retry.props.onPress();
  tree = render();
  image = find(tree, 'ExpoImage')[0];
  assert.match(image.props.source.uri, /1_th\.webp$/, 'reintento: vuelve a la variante');
  assert.match(image.props.key ?? '', /#1$/, 'clave nueva para forzar la recarga');
});
