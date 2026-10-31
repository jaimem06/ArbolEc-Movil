'use strict';
// Corta una publicación OTA antes de exportar si falta una variable explícita en el shell. Corre con
// node, no con Expo CLI, así que aquí no se carga el `.env`: la URL de desarrollo o el token de esa
// máquina nunca cuentan como configuración de publicación (ver documentation/PUBLICACION_SEGURA.md).
// Nunca imprime valores: solo el nombre de la variable.
const { resolveExpectedApiBaseUrl } = require('./verify-release-artifact.cjs');

const REQUIRED_RELEASE_VARIABLES = ['BASE_URL', 'QR_URL_PREFIXES', 'MAPBOX_PUBLIC_TOKEN'];
const PUBLIC_MAPBOX_TOKEN_PREFIX = 'pk.';

const EXIT_READY = 0;
const EXIT_NOT_READY = 2;

function findReleaseEnvProblems(environment) {
  const missing = REQUIRED_RELEASE_VARIABLES.filter((name) => !environment[name]?.trim());
  const problems = missing.map((name) => `Falta ${name} en el shell`);
  if (!missing.includes('BASE_URL')) {
    try {
      resolveExpectedApiBaseUrl(environment.BASE_URL);
    } catch (error) {
      problems.push(error.message);
    }
  }
  if (!missing.includes('MAPBOX_PUBLIC_TOKEN') && !environment.MAPBOX_PUBLIC_TOKEN.trim().startsWith(PUBLIC_MAPBOX_TOKEN_PREFIX)) {
    problems.push('MAPBOX_PUBLIC_TOKEN debe ser un token público (pk.)');
  }
  return problems;
}

function runReleaseEnvCheck(environment) {
  const problems = findReleaseEnvProblems(environment);
  if (problems.length === 0) return EXIT_READY;
  console.error(`PUBLICACIÓN DETENIDA (${problems.length}):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error('Define las variables en el comando; el .env no cuenta (documentation/PUBLICACION_SEGURA.md).');
  return EXIT_NOT_READY;
}

if (require.main === module) {
  process.exitCode = runReleaseEnvCheck(process.env);
}

module.exports = { findReleaseEnvProblems };
