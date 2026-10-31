'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTypescript } = require('./load-typescript.cjs');

const { developerProfile, projectTeam, TEAM_PAGE_URL } = loadTypescript('src/modules/about/data/developerProfile.ts', { '@assets/me.jpg': 1 });

test('acredita a dirección, investigación y desarrollo, y enlaza al equipo completo', () => {
  assert.deepEqual(projectTeam.map(({ name }) => name), ['Andrés Armijos', 'Darwin Pucha', 'Wilman Chamba', 'Johnny González']);
  assert.ok(projectTeam.every(({ role }) => role.length > 0));
  assert.equal(developerProfile.role, 'Desarrollador móvil y tesista');
  assert.equal(TEAM_PAGE_URL, 'https://arbolec.unl.edu.ec/equipo');
});

test('no publica teléfonos ni correos personales', () => {
  const published = JSON.stringify({ ...developerProfile, portrait: undefined, projectTeam });
  assert.doesNotMatch(published, /\+?593|tel:|@[a-z0-9.-]+\.[a-z]{2,}/i);
  assert.ok(!Object.hasOwn(developerProfile, 'phone'));
});
