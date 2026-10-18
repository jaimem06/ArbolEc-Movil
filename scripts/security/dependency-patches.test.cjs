'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const braces = require('braces');
const forge = require('node-forge');
const certs = require('@expo/code-signing-certificates');
const { attacks, nestedAst } = require('./attack-fixtures.cjs');
const { keys, digestInfo, hash } = require('./rsa-fixtures.cjs');
const { snapshot } = require('./compatibility-fixtures.cjs');

for (const name of Object.keys(attacks)) {
  test(`input adversarial termina con rechazo controlado: ${name}`, () => {
    const child = spawnSync(process.execPath, [path.join(__dirname, 'attack-fixtures.cjs'), name], {
      timeout: 3000, encoding: 'utf8', windowsHide: true,
    });
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    const result = JSON.parse(child.stdout);
    assert.equal(result.outcome, 'rejected');
    assert.notEqual(result.message, 'Maximum call stack size exceeded');
    if (name.startsWith('braces.')) assert.match(result.message, /security limit/);
  });
}

test('130 combinaciones de glob conservan la salida anterior', () => {
  assert.deepEqual(snapshot(), require('./braces-compatibility.json'));
});

test('límite de profundidad no depende de maxLength; comillas y escapes siguen siendo literales', () => {
  assert.throws(() => braces.compile('{'.repeat(129) + 'x' + '}'.repeat(129),
    { maxLength: Infinity }), /security limit/);
  assert.throws(() => braces.compile('('.repeat(129) + 'x'), /security limit/);
  assert.equal(braces.stringify('"' + '{'.repeat(200) + '"'), '{'.repeat(200));
  assert.equal(braces.stringify('\\{'.repeat(200)), '{'.repeat(200));
  assert.doesNotThrow(() => braces.compile(nestedAst(128)));
  for (const method of ['compile', 'expand', 'stringify']) {
    assert.throws(() => braces[method](nestedAst(130)), /security limit/);
  }
});

test('micromatch mantiene selección de TypeScript y rangos de nombres', () => {
  const match = require('micromatch');
  assert.deepEqual(match(['src/a.ts', 'src/b.tsx', 'src/c.js'], 'src/*.{ts,tsx}'),
    ['src/a.ts', 'src/b.tsx']);
  assert.deepEqual(match(['tree1', 'tree2', 'tree3', 'tree4'], 'tree{1..3}'),
    ['tree1', 'tree2', 'tree3']);
});

for (const exponent of [3, 65537]) {
  const pair = keys(exponent);
  const h = hash();
  for (const parameters of [false, true]) {
    test(`RSA e=${exponent}, NULL=${parameters}: estructura normal válida`, () => {
      const signature = pair.privateKey.sign(digestInfo(h, { parameters }), 'NONE');
      assert.equal(pair.publicKey.verify(h, signature), true);
      assert.equal(pair.publicKey.verify(hash('altered'), signature), false);
    });
    test(`RSA e=${exponent}, NULL=${parameters}: rechaza basura interior`, () => {
      const signature = pair.privateKey.sign(digestInfo(h, { parameters, garbage: true }), 'NONE');
      assert.throws(() => pair.publicKey.verify(h, signature), /DigestInfo/);
    });
  }
  test(`RSA e=${exponent}: conserva rechazo de basura exterior y OID desconocido`, () => {
    for (const options of [{ outerGarbage: true }, { oid: '1.2.3.4' }]) {
      const signature = pair.privateKey.sign(digestInfo(h, options), 'NONE');
      assert.throws(() => pair.publicKey.verify(h, signature), /DigestInfo|identifier/);
    }
  });
}

test('RSA firma normal SHA-256 y RSA-PSS conservan interoperabilidad', () => {
  const pair = keys();
  const md = () => forge.md.sha256.create().update('normal signature');
  const signature = pair.privateKey.sign(md());
  assert.equal(pair.publicKey.verify(md().digest().getBytes(), signature), true);
  const pss = () => forge.pss.create({ md: forge.md.sha256.create(),
    mgf: forge.mgf.mgf1.create(forge.md.sha256.create()), saltLength: 20 });
  const pssSignature = pair.privateKey.sign(md(), pss());
  assert.equal(pair.publicKey.verify(md().digest().getBytes(), pssSignature, pss()), true);
});

test('RSA conserva SHA-1/224/384/512, MD5 y rechazo de parámetros obligatorios ausentes', () => {
  const pair = keys();
  for (const algorithm of ['sha1', 'sha224', 'sha256', 'sha384', 'sha512', 'md5']) {
    const digest = require('node:crypto').createHash(algorithm).update('hash compatibility').digest('latin1');
    const signature = pair.privateKey.sign(digestInfo(digest, { oid: forge.oids[algorithm] }), 'NONE');
    assert.equal(pair.publicKey.verify(digest, signature), true);
  }
  const h = forge.md.md5.create().update('missing NULL').digest().getBytes();
  const invalid = pair.privateKey.sign(digestInfo(h, { parameters: false, oid: forge.oids.md5 }), 'NONE');
  assert.throws(() => pair.publicKey.verify(h, invalid), /Missing algorithm identifier NULL/);
});

test('AST cíclico se rechaza sin agotar pila', () => {
  for (const method of ['compile', 'expand', 'stringify']) {
    const node = { type: 'root', nodes: [] };
    node.nodes.push(node);
    assert.throws(() => braces[method](node), /security limit/);
  }
});

test('certificado, CSR y firma de buffer de Expo conservan validación', () => {
  const pair = keys();
  const now = Date.now();
  const cert = certs.generateSelfSignedCodeSigningCertificate({ keyPair: pair,
    validityNotBefore: new Date(now - 60000), validityNotAfter: new Date(now + 86400000),
    commonName: 'ArbolEC synthetic test' });
  certs.validateSelfSignedCertificate(cert, pair);
  const pem = certs.convertCertificateToCertificatePEM(cert);
  const roundtrip = certs.convertCertificatePEMToCertificate(pem);
  assert.equal(roundtrip.verify(roundtrip), true);
  const data = Buffer.from('synthetic OTA content');
  const signature = certs.signBufferRSASHA256AndVerify(pair.privateKey, roundtrip, data);
  assert.equal(roundtrip.publicKey.verify(hash(data.toString()), forge.util.decode64(signature)), true);
  const csr = certs.generateCSR(pair, 'ArbolEC CSR test');
  assert.equal(certs.convertCSRPEMToCSR(certs.convertCSRToCSRPEM(csr)).verify(), true);
  roundtrip.signature = pair.privateKey.sign(digestInfo(hash(data.toString()), { garbage: true }), 'NONE');
  assert.throws(() => roundtrip.verify(roundtrip), /DigestInfo/);
});

test('verificación de integridad detecta un archivo sin parche', () => {
  const verifier = path.join(__dirname, 'verify-patches.cjs');
  const source = `
    const fs = require('node:fs');
    const original = fs.readFileSync;
    fs.readFileSync = function(file, ...args) {
      if (String(file).replace(/\\\\/g, '/').endsWith('/braces/lib/parse.js')) return 'unpatched';
      return original.call(this, file, ...args);
    };
    require(${JSON.stringify(verifier)});
  `;
  const child = spawnSync(process.execPath, ['-e', source], { encoding: 'utf8', windowsHide: true });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /Security patch missing or modified/);
});

const metroAssets = require(path.join(path.dirname(require.resolve('metro/package.json')), 'src/Assets.js'));

test('image-size vulnerable permanece fuera del lockfile', () => {
  const lock = require('../../package-lock.json');
  assert.equal(Object.keys(lock.packages).some(location =>
    location === 'node_modules/image-size' || location.endsWith('/node_modules/image-size')), false);
});

test('Metro lee PNG y WebP reales sin la dependencia image-size', () => {
  const png = fs.readFileSync('src/assets/logo-arbol-ec.png');
  assert.deepEqual(metroAssets.getAssetSize('png', png, 'logo-arbol-ec.png'), {
    width: png.readUInt32BE(16), height: png.readUInt32BE(20),
  });
  const webpFile = 'src/assets/backgrounds/screen_home.webp';
  const dimensions = metroAssets.getAssetSize('webp', fs.readFileSync(webpFile), webpFile);
  assert.ok(dimensions.width > 0 && dimensions.height > 0);
});

test('Metro rechaza imágenes vacías y no procesa ICNS/JXL/HEIF como assets soportados', () => {
  assert.throws(() => metroAssets.getAssetSize('png', Buffer.alloc(0), 'empty.png'), /empty file/);
  for (const type of ['icns', 'jxl', 'heif']) {
    assert.equal(metroAssets.isAssetTypeAnImage(type), false);
    assert.equal(metroAssets.getAssetSize(type, Buffer.alloc(16), `invalid.${type}`), null);
  }
});

test('Metro conserva dimensiones al empaquetar el asset de imagen', async () => {
  const file = path.resolve('src/assets/logo-arbol-ec.png');
  const png = fs.readFileSync(file);
  const data = await metroAssets.getAssetData(file, 'src/assets/logo-arbol-ec.png', [], 'android', '/assets');
  assert.equal(data.width, png.readUInt32BE(16));
  assert.equal(data.height, png.readUInt32BE(20));
});

test('el transformador GeoJSON de Expo conserva geometría y propiedades', async () => {
  const transformer = require('../geojson_trf');
  const feature = { type: 'Feature', geometry: { type: 'Point', coordinates: [-79.2, -4] },
    properties: { name: 'Árbol de prueba', active: true } };
  const result = await transformer.transform({
    src: JSON.stringify(feature), filename: path.resolve('security-fixture.geojson'),
    options: { dev: false, hot: false, platform: 'android', projectRoot: process.cwd(),
      type: 'module', experimentalImportSupport: false, inlineRequires: false,
      enableBabelRCLookup: false, customTransformOptions: {} },
  });
  const code = require('@babel/generator').default(result.ast).code;
  const module = { exports: {} };
  require('node:vm').runInNewContext(code, { module, exports: module.exports });
  assert.deepEqual(JSON.parse(JSON.stringify(module.exports)), feature);
});
