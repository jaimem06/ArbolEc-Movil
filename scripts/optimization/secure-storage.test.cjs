'use strict';
// Token de sesión en el almacén cifrado (expo-secure-store) con migración desde AsyncStorage.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const KEY = 'user_session_data';

function setup({ legacyToken = null, secureFails = false } = {}) {
  const asyncStore = new Map();
  if (legacyToken) asyncStore.set(KEY, legacyToken);
  const secureStore = new Map();
  const calls = { secureSet: 0 };
  const failing = () => { throw new Error('Keystore no disponible'); };
  const mod = loadTypescript('src/modules/auth/data/secureStorage.ts', {
    '@react-native-async-storage/async-storage': {
      getItem: async (k) => asyncStore.get(k) ?? null,
      setItem: async (k, v) => { asyncStore.set(k, v); },
      removeItem: async (k) => { asyncStore.delete(k); },
    },
    'expo-secure-store': {
      AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
      getItemAsync: async (k) => (secureFails ? failing() : secureStore.get(k) ?? null),
      setItemAsync: async (k, v) => { if (secureFails) failing(); calls.secureSet++; secureStore.set(k, v); },
      deleteItemAsync: async (k) => { if (secureFails) failing(); secureStore.delete(k); },
    },
  });
  return { storage: mod.default, asyncStore, secureStore, calls };
}

test('guardar deja el token solo en el almacén cifrado', async () => {
  const s = setup();
  await s.storage.setToken('jwt-1');
  assert.equal(s.secureStore.get(KEY), 'jwt-1');
  assert.equal(s.asyncStore.has(KEY), false);
  assert.equal(await s.storage.getToken(), 'jwt-1');
});

test('una instalación anterior migra el token de AsyncStorage y borra la copia en claro', async () => {
  const s = setup({ legacyToken: 'jwt-legacy' });
  assert.equal(await s.storage.getToken(), 'jwt-legacy');
  assert.equal(s.secureStore.get(KEY), 'jwt-legacy', 'ahora vive en el almacén cifrado');
  assert.equal(s.asyncStore.has(KEY), false, 'la copia en claro desaparece');
  assert.equal(s.calls.secureSet, 1);
  await s.storage.getToken();
  assert.equal(s.calls.secureSet, 1, 'la migración corre una sola vez');
});

test('si ya hay token cifrado, la copia heredada se descarta sin pisarlo', async () => {
  const s = setup({ legacyToken: 'jwt-viejo' });
  s.secureStore.set(KEY, 'jwt-nuevo');
  assert.equal(await s.storage.getToken(), 'jwt-nuevo');
  assert.equal(s.asyncStore.has(KEY), false);
});

test('guardar un token nuevo elimina cualquier copia heredada en claro', async () => {
  const s = setup({ legacyToken: 'jwt-viejo' });
  await s.storage.setToken('jwt-nuevo');
  assert.equal(s.asyncStore.has(KEY), false);
  assert.equal(s.secureStore.get(KEY), 'jwt-nuevo');
});

test('cerrar sesión borra el token de los dos almacenes', async () => {
  const s = setup({ legacyToken: 'jwt-viejo' });
  s.secureStore.set(KEY, 'jwt-nuevo');
  await s.storage.removeToken();
  assert.equal(s.secureStore.has(KEY), false);
  assert.equal(s.asyncStore.has(KEY), false);
  assert.equal(await s.storage.getToken(), null);
});

test('si el almacén cifrado falla, leer devuelve null y guardar propaga el error (sin caer a texto claro)', async () => {
  const s = setup({ secureFails: true });
  assert.equal(await s.storage.getToken(), null);
  await assert.rejects(() => s.storage.setToken('jwt'), /Keystore/);
  assert.equal(s.asyncStore.has(KEY), false, 'nunca se escribe en claro como alternativa');
});
