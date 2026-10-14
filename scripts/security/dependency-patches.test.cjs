'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const braces = require('braces');
const imageSize = require('image-size');
const forge = require('node-forge');
const certs = require('@expo/code-signing-certificates');
const { attacks, box, icns, icon, nestedAst } = require('./attack-fixtures.cjs');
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

test('ICNS válido simple/múltiple y entrada grande conservan dimensiones', () => {
  assert.deepEqual(imageSize(icns([icon('ic07')])), { width: 128, height: 128, type: 'ic07' });
  const multi = imageSize(icns([icon('ic07'), icon('ic08')]));
  assert.equal(multi.images.length, 2);
  assert.equal(multi.images[1].width, 256);
  // image-size reads a 512 KiB prefix for file paths. An entry may extend
  // beyond that prefix; its declared bounds still must fit the file header.
  const prefix = icns([icon('ic07', 600000)]);
  prefix.writeUInt32BE(600008, 4);
  assert.equal(imageSize(prefix).width, 128);
});

test('ICNS rechaza longitudes cortas, fuera de archivo y cabeceras truncadas', () => {
  for (const length of [0, 1, 7, 0xffffffff]) {
    assert.throws(() => imageSize(icns([icon('ic07', length)])), /Invalid ICNS/);
  }
  const truncated = Buffer.from('icns\x00\x00\x00\x10ic', 'binary');
  assert.throws(() => imageSize(truncated), /Invalid ICNS/);
});

function heif(zeroMeta = false) {
  const dimensions = Buffer.alloc(12);
  dimensions.writeUInt32BE(640, 4);
  dimensions.writeUInt32BE(480, 8);
  const properties = box('iprp', box('ipco', box('ispe', dimensions)));
  const metaPayload = Buffer.concat([Buffer.alloc(4), properties]);
  return Buffer.concat([box('ftyp', Buffer.from('heic\x00\x00\x00\x00heic', 'binary')),
    box('meta', metaPayload, zeroMeta ? 0 : metaPayload.length + 8)]);
}

test('HEIF normal y caja hasta EOF mantienen dimensiones', () => {
  for (const zero of [false, true]) assert.deepEqual(imageSize(heif(zero)),
    { width: 640, height: 480, type: 'heic' });
});

test('BMFF rechaza cabeceras cortas y normaliza caja de longitud cero', () => {
  const { findBox } = require('image-size/dist/types/utils');
  const eof = box('jxlp', Buffer.alloc(4), 0);
  assert.equal(findBox(eof, 'jxlp', 0).size, eof.length);
  for (const length of [1, 2, 7, 100]) {
    assert.equal(findBox(box('jxlp', Buffer.alloc(4), length), 'jxlp', 0), undefined);
  }
  assert.equal(findBox(Buffer.alloc(7), 'jxlp', 0), undefined);
});

test('JXL completo y parcial conservan dimensiones, incluido parcial hasta EOF', () => {
  // Header encodes a small 8x8 image. Fixture exercises container parsing.
  const stream = Buffer.from([0xff, 0x0a, 1, 0]);
  const header = [box('JXL ', Buffer.from([13, 10, 135, 10])),
    box('ftyp', Buffer.from('jxl \x00\x00\x00\x00jxl ', 'binary'))];
  const full = Buffer.concat([...header, box('jxlc', stream)]);
  const expected = imageSize(full);
  assert.deepEqual({ width: expected.width, height: expected.height }, { width: 8, height: 8 });
  const partial = Buffer.concat([Buffer.alloc(4), stream]);
  for (const length of [partial.length + 8, 0]) {
    assert.deepEqual(imageSize(Buffer.concat([...header, box('jxlp', partial, length)])), expected);
  }
  assert.throws(() => imageSize(Buffer.concat([...header, box('jxlp')])), /Invalid JXL/);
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

test('imágenes reales PNG/WebP del proyecto: buffer, ruta y callback equivalentes', async () => {
  for (const file of ['src/assets/logo-arbol-ec.png', 'src/assets/backgrounds/screen_home.webp']) {
    const buffer = fs.readFileSync(file);
    const expected = imageSize(buffer);
    assert.ok(expected.width > 0 && expected.height > 0);
    assert.deepEqual(imageSize(file), expected);
    const asyncSize = await new Promise((resolve, reject) => imageSize(file,
      (error, size) => error ? reject(error) : resolve(size)));
    assert.deepEqual(asyncSize, expected);
  }
});

test('Metro conserva lectura de ruta y dimensiones de assets', async () => {
  const metroAssets = require(path.join(path.dirname(require.resolve('metro/package.json')), 'src/Assets.js'));
  const file = path.resolve('src/assets/logo-arbol-ec.png');
  const expected = imageSize(file);
  const data = await metroAssets.getAssetData(file, 'src/assets/logo-arbol-ec.png', [], 'android', '/assets');
  assert.equal(data.width, expected.width);
  assert.equal(data.height, expected.height);
});
