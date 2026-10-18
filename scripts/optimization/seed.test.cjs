'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { loadTypescript } = require('./load-typescript.cjs');

function setup(db, sqlContent = 'CREATE TABLE IF NOT EXISTS tb_arbol (id INTEGER); INSERT INTO tb_arbol VALUES (1);') {
  const calls = [];
  const { seedDatabase } = loadTypescript('src/modules/database/services/SeedService.ts', {
    'expo-asset': { Asset: { fromModule: () => ({ localUri: '/simulated/data.sql' }) } },
    'expo-file-system/legacy': { readAsStringAsync: async () => { calls.push('readAsset'); return sqlContent; } },
    '../../../assets/bd/data_sqlite.sql': 1,
  });
  const adapter = {
    getFirstSync: sql => db.prepare(sql).get(),
    execSync: sql => { calls.push(sql); db.exec(sql); },
    execAsync: async sql => { calls.push('execAsset'); db.exec(sql); },
  };
  return { run: () => seedDatabase(adapter), calls };
}

test('arranque con datos existentes no lee ni ejecuta el seed', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE tb_arbol (id INTEGER); INSERT INTO tb_arbol VALUES (5), (6);');
    const s = setup(db);
    await s.run();
    assert.deepEqual(s.calls, []);
    assert.deepEqual(db.prepare('SELECT id FROM tb_arbol').all().map(row => row.id), [5, 6]);
  } finally { db.close(); }
});

for (const initial of ['empty', 'missing']) {
  test(`arranque con tabla ${initial} conserva la siembra dentro de una transacción`, async () => {
    const db = new DatabaseSync(':memory:');
    try {
      if (initial === 'empty') db.exec('CREATE TABLE tb_arbol (id INTEGER);');
      const s = setup(db);
      await s.run();
      assert.deepEqual(s.calls, ['readAsset', 'BEGIN TRANSACTION;', 'execAsset', 'COMMIT;']);
      assert.deepEqual(db.prepare('SELECT id FROM tb_arbol').all().map(row => row.id), [1]);
      await s.run();
      assert.equal(s.calls.filter(call => call === 'readAsset').length, 1);
    } finally { db.close(); }
  });
}

test('un error del seed revierte inserciones parciales', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE tb_arbol (id INTEGER);');
    const s = setup(db, 'INSERT INTO tb_arbol VALUES (1); INSERT INTO missing VALUES (2);');
    await s.run();
    assert.equal(s.calls.at(-1), 'ROLLBACK;');
    assert.deepEqual(db.prepare('SELECT id FROM tb_arbol').all(), []);
    assert.doesNotThrow(() => db.exec('BEGIN; ROLLBACK;'));
  } finally { db.close(); }
});
