'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const load = (baseUrl, prefixes) => loadTypescript('src/utils/treeQrUrl.ts', {
  '@env': { QR_URL_PREFIXES: prefixes },
  '@config/apiConfig': { API_CONFIG: { BASE_URL: baseUrl } },
}).buildTreeQrUrl;

test('el QR codifica la URL pública del árbol en el host de la API con el primer prefijo configurado', () => {
  const build = load('https://arbolec.unl.edu.ec/app2', 'tree,loja,cuenca');
  assert.equal(build('CUNL.S6.12'), 'https://arbolec.unl.edu.ec/tree/CUNL.S6.12');
  assert.equal(build('  LOJ 01/2 '), 'https://arbolec.unl.edu.ec/tree/LOJ%2001%2F2', 'se recorta y se codifica');
  assert.equal(build('X', { prefixes: ' loja , tree' }), 'https://arbolec.unl.edu.ec/loja/X');
  assert.equal(build('X', { apiBaseUrl: 'http://10.0.0.5:4000/app2' }), 'http://10.0.0.5:4000/tree/X');
});

test('sin código, sin host o con prefijos vacíos usa "tree" o devuelve null', () => {
  assert.equal(load('https://arbolec.unl.edu.ec/app2', '')('ABC'), 'https://arbolec.unl.edu.ec/tree/ABC');
  assert.equal(load('https://arbolec.unl.edu.ec/app2', 'tree')(''), null);
  assert.equal(load('https://arbolec.unl.edu.ec/app2', 'tree')('   '), null);
  assert.equal(load('', 'tree')('ABC'), null);
});

test('la URL generada es la que el escáner de la app sabe leer', () => {
  const build = load('https://arbolec.unl.edu.ec/app2', 'tree,loja,cuenca');
  const { extractTreeCodeFromUrl } = loadTypescript('src/modules/qr/data/qrService.ts', {
    '../../database/config': {}, '../../../db/schema': {}, 'drizzle-orm': {},
    '@env': { QR_URL_PREFIXES: 'tree,loja,cuenca' }, '@config/apiConfig': {}, '@utils/apiUtils': {}, '@utils/networkService': {},
  });
  assert.equal(extractTreeCodeFromUrl(build('CUNL.S6.12')), 'CUNL.S6.12');
});

test('la etiqueta sitúa nombres, QR y código en las zonas libres de la plantilla', () => {
  const nodes = [];
  const react = {
    forwardRef: fn => fn,
    createElement: (type, props, ...children) => { const node = { type, props: { ...props, children } }; nodes.push(node); return node; },
  };
  const { default: TreeQrLabel, TEMPLATE_ASPECT } = loadTypescript('src/components/TreeQrLabel/TreeQrLabel.tsx', {
    react, 'react-native': { ImageBackground: 'ImageBackground', Text: 'Text', View: 'View', StyleSheet: { create: s => s, absoluteFill: {} } },
    'react-native-qrcode-svg': 'QRCode', '@styles/theme': { typography: { fontFamily: { primary: 'Roboto', elegant: 'serif' } } },
    '../../assets/plantilla_qr.png': 1,
  });
  const width = 330;
  const tree = TreeQrLabel({ commonName: 'Ficus', scientificName: 'Ficus benjamina L.', code: 'CUNL.S6.12', qrValue: 'https://x/tree/CUNL.S6.12', width }, null);
  assert.equal(tree.props.style.height, width * TEMPLATE_ASPECT);
  const qr = nodes.find(n => n.type === 'QRCode');
  assert.equal(qr.props.value, 'https://x/tree/CUNL.S6.12');
  const qrBox = nodes.find(n => n.props.children?.includes(qr));
  const box = Object.assign({}, ...qrBox.props.style);
  // Recuadro blanco medido en la plantilla (825 px de ancho): x 190–633, y 440–848.
  assert.ok(Math.abs(box.left / width - 190 / 825) < 0.001 && Math.abs(box.width / width - 443 / 825) < 0.001, 'el fondo cubre el recuadro');
  assert.ok(Math.abs(box.top / width - 440 / 825) < 0.001 && Math.abs(box.height / width - 408 / 825) < 0.001);
  assert.ok(qr.props.size < box.height && qr.props.size > box.height * 0.9, 'el QR llena la altura salvo la zona de silencio');
  assert.equal(box.alignItems, 'center', 'centrado en el recuadro');
  const texts = nodes.filter(n => n.type === 'Text').map(n => n.props.children[0]);
  assert.deepEqual(texts, ['Ficus', 'Ficus benjamina L.', 'CUNL.S6.12']);
});
