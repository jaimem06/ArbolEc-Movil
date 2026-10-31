'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPT = path.resolve(__dirname, '../security/require-release-env.cjs');
const PACKAGE_JSON = path.resolve(__dirname, '../../package.json');
// Valores sintéticos con la forma de los reales: nunca tokens de verdad.
const PUBLIC_TOKEN = 'pk.eyJ1IjoiZWplbXBsbyJ9.sintetico';
const SECRET_TOKEN = 'sk.eyJ1IjoiZWplbXBsbyJ9.sintetico';
const READY_ENVIRONMENT = {
  BASE_URL: 'https://arbolec.unl.edu.ec/app2',
  QR_URL_PREFIXES: 'tree',
  MAPBOX_PUBLIC_TOKEN: PUBLIC_TOKEN,
};

function runCheck(overrides = {}) {
  const env = { PATH: process.env.PATH };
  for (const [name, value] of Object.entries({ ...READY_ENVIRONMENT, ...overrides })) {
    if (value !== undefined) env[name] = value;
  }
  const child = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', env, windowsHide: true });
  assert.ifError(child.error);
  return { status: child.status, output: `${child.stdout}${child.stderr}` };
}

test('con las tres variables explícitas la publicación sigue', () => {
  assert.equal(runCheck().status, 0);
});

test('cada variable que falta o viene vacía detiene la publicación', () => {
  for (const name of Object.keys(READY_ENVIRONMENT)) {
    for (const value of [undefined, '', '   ']) {
      const result = runCheck({ [name]: value });
      assert.equal(result.status, 2, `${name}: ${result.output}`);
      assert.match(result.output, new RegExp(`Falta ${name} en el shell`));
    }
  }
});

test('una API por http o un token que no es pk. detienen la publicación sin mostrar el valor', () => {
  const insecure = runCheck({ BASE_URL: 'http://192.168.0.10:4000/app2' });
  assert.equal(insecure.status, 2, insecure.output);
  assert.match(insecure.output, /BASE_URL debe usar https/);
  assert.ok(!insecure.output.includes('192.168.0.10'), 'el informe no muestra la IP');

  const secret = runCheck({ MAPBOX_PUBLIC_TOKEN: SECRET_TOKEN });
  assert.equal(secret.status, 2, secret.output);
  assert.match(secret.output, /debe ser un token público/);
  assert.ok(!secret.output.includes(SECRET_TOKEN), 'el informe nunca muestra el secreto');

  const placeholder = runCheck({ MAPBOX_PUBLIC_TOKEN: 'REEMPLAZAR_POR_TOKEN_PUBLICO_PK' });
  assert.equal(placeholder.status, 2, placeholder.output);
});

test('toda publicación OTA pasa por la guarda antes de exportar', () => {
  const { scripts } = JSON.parse(fs.readFileSync(PACKAGE_JSON, 'utf8'));
  const otaScripts = Object.entries(scripts).filter(([name]) => name.startsWith('update:'));
  assert.ok(otaScripts.length >= 2, 'hay scripts update:*');
  for (const [name, command] of otaScripts) {
    assert.ok(command.startsWith('node scripts/security/require-release-env.cjs && '), `${name} empieza por la guarda`);
    assert.ok(command.includes('--skip-bundler'), `${name} publica solo lo verificado`);
  }
});
