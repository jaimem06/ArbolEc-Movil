'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

// Valores sintéticos con la forma de los tokens de Mapbox: nunca tokens reales.
const PUBLIC_TOKEN = 'pk.eyJ1IjoiZWplbXBsbyJ9.sintetico';
const SECRET_TOKEN = 'sk.eyJ1IjoiZWplbXBsbyJ9.sintetico';
const EAS_PLACEHOLDER = 'REEMPLAZAR_POR_TOKEN_PUBLICO_PK';
const flush = () => new Promise((resolve) => setImmediate(resolve));

function loadMapboxConfig({ token, dev = false, setAccessToken }) {
  const fixedTokens = [];
  globalThis.__DEV__ = dev;
  const config = loadTypescript('src/config/mapbox.ts', {
    '@rnmapbox/maps': {
      setAccessToken: setAccessToken ?? (async (value) => { fixedTokens.push(value); return value; }),
    },
    '@env': { MAPBOX_PUBLIC_TOKEN: token },
  });
  return { config, fixedTokens };
}

for (const dev of [false, true]) {
  test(`token pk. se fija y habilita los mapas (${dev ? 'desarrollo' : 'release'})`, () => {
    const { config, fixedTokens } = loadMapboxConfig({ token: `  ${PUBLIC_TOKEN}\n`, dev });
    assert.deepEqual(fixedTokens, [PUBLIC_TOKEN]);
    assert.equal(config.MAPBOX_TOKEN_STATUS, 'configured');
    assert.equal(config.isMapboxAvailable, true);
  });

  for (const token of [undefined, '', '   ']) {
    test(`sin token no se fija nada ni se rompe el arranque (${dev ? 'desarrollo' : 'release'}, ${JSON.stringify(token)})`, () => {
      const { config, fixedTokens } = loadMapboxConfig({ token, dev });
      assert.deepEqual(fixedTokens, []);
      assert.equal(config.MAPBOX_TOKEN_STATUS, 'missing');
      assert.equal(config.isMapboxAvailable, false, 'sin token no se monta ningún MapView');
    });
  }
}

for (const token of [SECRET_TOKEN, EAS_PLACEHOLDER]) {
  test(`release rechaza un valor que no es pk. sin romper la app: ${token.slice(0, 3)}…`, () => {
    const { config, fixedTokens } = loadMapboxConfig({ token, dev: false });
    assert.deepEqual(fixedTokens, [], 'un sk. nunca llega a Mapbox.setAccessToken');
    assert.equal(config.MAPBOX_TOKEN_STATUS, 'rejected');
    assert.equal(config.isMapboxAvailable, false);
  });
}

test('en desarrollo un sk. corta el arranque para corregir el .env', () => {
  const fixedTokens = [];
  assert.throws(
    () => loadMapboxConfig({ token: SECRET_TOKEN, dev: true, setAccessToken: async (value) => { fixedTokens.push(value); } }),
    /no es un token público \(pk\.\)/,
  );
  assert.deepEqual(fixedTokens, []);
});

test('un fallo nativo al fijar el token se registra sin rechazo sin manejar', async () => {
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);
  try {
    const { config } = loadMapboxConfig({ token: PUBLIC_TOKEN, setAccessToken: () => Promise.reject(new Error('nativo no disponible')) });
    await flush();
    await flush();
    assert.equal(config.MAPBOX_TOKEN_STATUS, 'configured');
    assert.deepEqual(unhandled, []);
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});
