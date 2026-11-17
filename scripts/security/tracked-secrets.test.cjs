'use strict';
// Nada privado versionado: ni archivos de entorno (salvo el ejemplo), ni credenciales de Google o de
// firma, ni tokens secretos o claves privadas dentro de los archivos que git rastrea.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');

function trackedFiles() {
  const git = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (git.error || git.status !== 0) return null;
  return git.stdout.split('\0').filter(Boolean);
}

const FORBIDDEN_FILES = [
  /^\.env$/,
  /^\.env\.(?!example$)[^/]+$/,
  /(^|\/)google-services\.json$/,
  /(^|\/)GoogleService-Info\.plist$/,
  /(^|\/)credentials\.json$/,
  /\.(jks|keystore|p8|p12|pem|key|mobileprovision)$/,
];

// Archivos de texto donde buscar secretos por contenido. Se excluyen las pruebas de seguridad, que
// usan tokens sintéticos para comprobar los filtros, y el lockfile.
const TEXT_EXTENSIONS = /\.(ts|tsx|js|cjs|mjs|json|md|yml|yaml|txt|env|example|gradle|properties|xml|plist)$/;
const CONTENT_EXEMPT = [/^scripts\/security\//, /^scripts\/optimization\/.*\.test\.cjs$/, /^package-lock\.json$/];
const SECRET_PATTERNS = [
  { name: 'token secreto de Mapbox', pattern: /sk\.eyJ[0-9A-Za-z_-]{10,}/ },
  { name: 'clave privada PEM', pattern: /-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/ },
  { name: 'clave de API de Google', pattern: /AIza[0-9A-Za-z_-]{30,}/ },
  { name: 'JWT real', pattern: /eyJhbGciOi[0-9A-Za-z_-]{20,}\.[0-9A-Za-z_-]{20,}\.[0-9A-Za-z_-]{20,}/ },
];

test('git no rastrea archivos de entorno ni credenciales', (t) => {
  const files = trackedFiles();
  if (!files) return t.skip('git no disponible: la comprobación corre sobre un checkout');
  const offenders = files.filter((file) => FORBIDDEN_FILES.some((rule) => rule.test(file)));
  assert.deepEqual(offenders, [], `archivos privados versionados: ${offenders.join(', ')}`);
  assert.ok(files.includes('.env.example'), '.env.example debe seguir versionado como plantilla');
});

test('los archivos versionados no contienen tokens secretos, claves privadas ni JWT', (t) => {
  const files = trackedFiles();
  if (!files) return t.skip('git no disponible');
  const findings = [];
  for (const file of files) {
    if (!TEXT_EXTENSIONS.test(file) || CONTENT_EXEMPT.some((rule) => rule.test(file))) continue;
    const absolute = path.join(root, file);
    if (!fs.existsSync(absolute)) continue;
    const source = fs.readFileSync(absolute, 'utf8');
    for (const { name, pattern } of SECRET_PATTERNS) {
      if (pattern.test(source)) findings.push(`${file}: ${name}`);
    }
  }
  assert.deepEqual(findings, [], findings.join('\n'));
});

test('.env.example no lleva valores', () => {
  const example = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  for (const line of example.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    assert.match(line, /^[A-Z0-9_]+=$/, `la plantilla no debe traer valores: ${line}`);
  }
});

test('.gitignore excluye todo .env salvo el ejemplo y las credenciales de Google', () => {
  const ignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8').split(/\r?\n/);
  for (const expected of ['.env', '.env.*', '!.env.example', 'google-services.json', 'GoogleService-Info.plist', '*.jks', '*.keystore']) {
    assert.ok(ignore.includes(expected), `.gitignore debe contener "${expected}"`);
  }
});
