'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawnSync } = require('node:child_process');

const VERIFIER = path.resolve(__dirname, '../security/verify-release-artifact.cjs');
// Un artefacto sintético se revisa en milisegundos: si no termina, la prueba debe fallar, no bloquearse.
const VERIFIER_TIMEOUT_MS = 30_000;
const OFFICIAL_API = 'https://arbolec.unl.edu.ec/app2';
// Valores sintéticos con la forma de los reales: nunca tokens de verdad.
const PUBLIC_TOKEN = 'pk.eyJ1IjoiZWplbXBsbyJ9.sintetico';
const SECRET_TOKEN = 'sk.eyJ1IjoiZWplbXBsbyJ9.sintetico';
const LAN_API = 'http://192.168.0.10:4000/app2';
const SQLITE_HEADER = Buffer.from('SQLite format 3\0', 'latin1');
const BUNDLE_PATH = '_expo/static/js/android/index-0123abcd.hbc';
const PNG_ASSET = { path: 'assets/5f1c2e', ext: 'png' };
// En el bundle sigue el nombre de la base en ejecución y una URL http ajena pegada a la API https.
const CLEAN_STRINGS = ['http://www.w3.org/2000/svg', OFFICIAL_API, PUBLIC_TOKEN, 'arbolec.db', '/auth/login'];

// Los dos formatos reales del manifiesto compilado: XML binario en UTF-16 y proto en UTF-8.
const BACKUP_ATTRIBUTES = ['dataExtractionRules', 'fullBackupContent'];
const binaryManifest = (attributes = BACKUP_ATTRIBUTES) => Buffer.from(['allowBackup', ...attributes].join('\0'), 'utf16le');
const protoManifest = (attributes = BACKUP_ATTRIBUTES) => Buffer.from(['allowBackup', ...attributes].join('\n'), 'utf8');

/** Almacén de cadenas como el de Hermes: una tras otra, sin separadores. */
const hermesLikeBundle = (strings) => Buffer.concat([Buffer.from([0xc6, 0x1f, 0xbc, 0x03]), Buffer.from(strings.join(''), 'latin1')]);

function withTempDirectory(run) {
  const prefix = path.join(os.tmpdir(), 'arbolec-artifact-');
  const temp = fs.mkdtempSync(prefix);
  try {
    return run(temp);
  } finally {
    assert.ok(path.resolve(temp).startsWith(path.resolve(prefix)), 'limpieza limitada al directorio de la prueba');
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function writeFile(root, relativePath, content) {
  const target = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

/** Carpeta con la forma de `expo export`: bundle, assets con nombre hash y metadata.json. */
function writeExport(root, { strings = CLEAN_STRINGS, assets = [PNG_ASSET], extraFiles = {} } = {}) {
  writeFile(root, BUNDLE_PATH, hermesLikeBundle(strings));
  writeFile(root, 'metadata.json', JSON.stringify({ version: 0, bundler: 'metro', fileMetadata: { android: { bundle: BUNDLE_PATH, assets } } }));
  for (const asset of assets) writeFile(root, asset.path, Buffer.from('contenido del asset'));
  for (const [relativePath, content] of Object.entries(extraFiles)) writeFile(root, relativePath, content);
  return root;
}

/** ZIP mínimo (un APK es un ZIP) con entradas sin comprimir o deflate. */
function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const { name, content, deflate } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const storedBytes = deflate ? zlib.deflateRawSync(content) : content;
    const method = deflate ? 8 : 0;
    const crc = zlib.crc32(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(storedBytes.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(storedBytes.length, 20);
    central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    localParts.push(local, nameBytes, storedBytes);
    centralParts.push(central, nameBytes);
    offset += local.length + nameBytes.length + storedBytes.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function runVerifier(target, environment = {}) {
  const env = { ...process.env, ...environment };
  if (!Object.hasOwn(environment, 'BASE_URL')) delete env.BASE_URL;
  const child = spawnSync(process.execPath, [VERIFIER, target], { encoding: 'utf8', env, windowsHide: true, timeout: VERIFIER_TIMEOUT_MS });
  assert.ifError(child.error);
  return { status: child.status, output: `${child.stdout}${child.stderr}` };
}

test('un export limpio pasa: API https, token pk., sin base empaquetada ni secretos', () => {
  withTempDirectory((temp) => {
    const result = runVerifier(writeExport(temp));
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /Artefacto verificado/);
  });
});

test('un sk. en el bundle rechaza el export sin imprimir el token', () => {
  withTempDirectory((temp) => {
    const result = runVerifier(writeExport(temp, { strings: [...CLEAN_STRINGS, SECRET_TOKEN] }));
    assert.equal(result.status, 1, result.output);
    assert.match(result.output, new RegExp(`Token secreto de Mapbox \\(sk\\.\\) en ${BUNDLE_PATH}`));
    assert.ok(!result.output.includes(SECRET_TOKEN), 'el informe nunca muestra el secreto');
  });
});

test('una URL de la API por http rechaza el export aunque también esté la https', () => {
  withTempDirectory((temp) => {
    const result = runVerifier(writeExport(temp, { strings: [...CLEAN_STRINGS, LAN_API] }));
    assert.equal(result.status, 1, result.output);
    assert.match(result.output, /URL de la API por http/);
    assert.ok(!result.output.includes('192.168.0.10'), 'el informe no muestra la IP');
  });
});

test('la base o el seed empaquetados se detectan por nombre y por la extensión que deja expo export', () => {
  const cases = [
    { label: 'archivo arbolec.db', options: { extraFiles: { 'assets/arbolec.db': SQLITE_HEADER } }, expected: /Base o seed empaquetado: assets\/arbolec\.db/ },
    { label: 'seed data_sqlite', options: { extraFiles: { 'assets/src/assets/bd/data_sqlite.sql': 'INSERT INTO tb_arbol VALUES (1);' } }, expected: /data_sqlite/ },
    { label: 'asset .db con nombre hash', options: { assets: [PNG_ASSET, { path: 'assets/9a8b7c', ext: 'db' }] }, expected: /\(\.db\): assets\/9a8b7c/ },
    { label: 'asset .sql con nombre hash', options: { assets: [PNG_ASSET, { path: 'assets/6d5e4f', ext: 'sql' }] }, expected: /\(\.sql\): assets\/6d5e4f/ },
  ];
  for (const { label, options, expected } of cases) {
    withTempDirectory((temp) => {
      const result = runVerifier(writeExport(temp, options));
      assert.equal(result.status, 1, `${label}: ${result.output}`);
      assert.match(result.output, expected, label);
    });
  }
});

test('falta de la API https o del token pk. también rechaza el export', () => {
  withTempDirectory((temp) => {
    const result = runVerifier(writeExport(temp, { strings: CLEAN_STRINGS.filter((value) => value !== OFFICIAL_API) }));
    assert.equal(result.status, 1, result.output);
    assert.match(result.output, /Falta la URL https de la API esperada/);
  });
  withTempDirectory((temp) => {
    const result = runVerifier(writeExport(temp, { strings: CLEAN_STRINGS.filter((value) => value !== PUBLIC_TOKEN) }));
    assert.equal(result.status, 1, result.output);
    assert.match(result.output, /Falta el token público de Mapbox/);
  });
});

test('BASE_URL del entorno fija la API esperada y debe ser https', () => {
  const stagingApi = 'https://pruebas.example.test/app2';
  withTempDirectory((temp) => {
    const exportDirectory = writeExport(temp, { strings: [stagingApi, PUBLIC_TOKEN] });
    assert.equal(runVerifier(exportDirectory, { BASE_URL: `${stagingApi}/` }).status, 0);
    assert.equal(runVerifier(exportDirectory).status, 1, 'sin BASE_URL se exige la API oficial');
    const insecure = runVerifier(exportDirectory, { BASE_URL: LAN_API });
    assert.equal(insecure.status, 2);
    assert.match(insecure.output, /BASE_URL debe usar https/);
  });
});

test('un APK se inspecciona entrada a entrada, con o sin compresión', () => {
  withTempDirectory((temp) => {
    const apkWith = (name, entries) => {
      const apkPath = path.join(temp, name);
      fs.writeFileSync(apkPath, buildZip(entries));
      return apkPath;
    };
    const cleanBundle = { name: 'assets/index.android.bundle', content: hermesLikeBundle(CLEAN_STRINGS) };
    const manifest = { name: 'AndroidManifest.xml', content: binaryManifest(), deflate: true };

    assert.equal(runVerifier(apkWith('limpio.apk', [manifest, cleanBundle])).status, 0);

    const withSecret = runVerifier(apkWith('secreto.apk', [manifest, { ...cleanBundle, content: hermesLikeBundle([...CLEAN_STRINGS, SECRET_TOKEN]), deflate: true }]));
    assert.equal(withSecret.status, 1, withSecret.output);
    assert.match(withSecret.output, /Token secreto de Mapbox \(sk\.\) en assets\/index\.android\.bundle/);

    const withDatabase = runVerifier(apkWith('base.apk', [manifest, cleanBundle, { name: 'res/raw/assets_arbolec.db', content: SQLITE_HEADER }]));
    assert.equal(withDatabase.status, 1, withDatabase.output);
    assert.match(withDatabase.output, /Base o seed empaquetado: res\/raw\/assets_arbolec\.db/);

    const notAnApk = path.join(temp, 'roto.apk');
    fs.writeFileSync(notAnApk, 'no es un zip');
    const corrupt = runVerifier(notAnApk);
    assert.equal(corrupt.status, 1);
    assert.match(corrupt.output, /No se pudo inspeccionar el artefacto/);
  });
});

test('un AAB se inspecciona con su bundle y su manifiesto proto bajo base/', () => {
  withTempDirectory((temp) => {
    const aabPath = path.join(temp, 'limpio.aab');
    fs.writeFileSync(aabPath, buildZip([
      { name: 'base/manifest/AndroidManifest.xml', content: protoManifest() },
      { name: 'base/assets/index.android.bundle', content: hermesLikeBundle(CLEAN_STRINGS), deflate: true },
    ]));
    const result = runVerifier(aabPath);
    assert.equal(result.status, 0, result.output);
  });
});

test('un manifiesto sin comprimir en un offset impar del ZIP no cuelga la búsqueda', () => {
  withTempDirectory((temp) => {
    const manifest = binaryManifest(['fullBackupContent']);
    for (const alignmentPadding of [0, 1]) {
      const apkPath = path.join(temp, `offset-${alignmentPadding}.apk`);
      const paddingEntry = { name: 'x'.repeat(alignmentPadding + 1), content: Buffer.from('relleno') };
      fs.writeFileSync(apkPath, buildZip([paddingEntry, { name: 'AndroidManifest.xml', content: manifest }, { name: 'assets/index.android.bundle', content: hermesLikeBundle(CLEAN_STRINGS) }]));
      const result = runVerifier(apkPath);
      assert.equal(result.status, 1, result.output);
      assert.match(result.output, /Falta dataExtractionRules/);
    }
  });
});

test('un binario sin las reglas de copia de Android se rechaza; una OTA no las necesita', () => {
  withTempDirectory((temp) => {
    const cleanBundle = { name: 'assets/index.android.bundle', content: hermesLikeBundle(CLEAN_STRINGS) };
    const verifyApk = (name, entries) => {
      const apkPath = path.join(temp, name);
      fs.writeFileSync(apkPath, buildZip(entries));
      return runVerifier(apkPath);
    };

    const withoutRules = verifyApk('sin-reglas.apk', [{ name: 'AndroidManifest.xml', content: binaryManifest([]) }, cleanBundle]);
    assert.equal(withoutRules.status, 1, withoutRules.output);
    assert.match(withoutRules.output, /Falta dataExtractionRules en el manifiesto/);
    assert.match(withoutRules.output, /Falta fullBackupContent en el manifiesto/);

    const withOneRule = verifyApk('una-regla.apk', [{ name: 'AndroidManifest.xml', content: binaryManifest(['fullBackupContent']) }, cleanBundle]);
    assert.equal(withOneRule.status, 1, withOneRule.output);
    assert.match(withOneRule.output, /Falta dataExtractionRules/);
    assert.doesNotMatch(withOneRule.output, /Falta fullBackupContent/);

    const withoutManifest = verifyApk('sin-manifiesto.apk', [cleanBundle]);
    assert.equal(withoutManifest.status, 1, withoutManifest.output);
    assert.match(withoutManifest.output, /Falta AndroidManifest\.xml/);
  });
  withTempDirectory((temp) => {
    assert.equal(runVerifier(writeExport(temp)).status, 0, 'el export de una OTA no lleva manifiesto');
  });
});

test('sin ruta el verificador explica su uso', () => {
  const child = spawnSync(process.execPath, [VERIFIER], { encoding: 'utf8', windowsHide: true });
  assert.equal(child.status, 2);
  assert.match(child.stderr, /uso: node scripts\/security\/verify-release-artifact\.cjs/);
});
