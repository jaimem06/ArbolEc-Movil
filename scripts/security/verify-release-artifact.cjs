'use strict';
// Verifica un artefacto antes de distribuirlo: un .apk, un .aab o la carpeta que genera `expo export`.
// Es el último control de la publicación (ver documentation/PUBLICACION_SEGURA.md). Sin dependencias.
//
//   uso: node scripts/security/verify-release-artifact.cjs <ruta-al-apk-aab-o-dist>
//
// Falla si encuentra lo prohibido: un token secreto de Mapbox (sk.), una URL de la API por http o la
// base y el seed empaquetados. Falla también si falta lo obligatorio: la URL https de la API (BASE_URL
// del entorno, la misma del export, o la oficial si no está definida), un token público (pk.) y, en un
// .apk o .aab, las reglas que desactivan la copia de seguridad de Android.
// Nunca imprime valores encontrados: solo el archivo donde aparecen.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const OFFICIAL_API_BASE_URL = 'https://arbolec.unl.edu.ec/app2';
const HTTPS_URL_PATTERN = /^https:\/\/[^\s/]+/i;
const SECRET_MAPBOX_TOKEN_MARKER = 'sk.eyJ';
const PUBLIC_MAPBOX_TOKEN_MARKER = 'pk.eyJ';
// El bundle de Hermes guarda las cadenas una tras otra, sin separadores: el host y los segmentos no
// admiten '/' ni ':' sueltos, para no unir una URL ajena con el '/app2' de otra cadena.
const CLEARTEXT_API_URL_PATTERN = /http:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[A-Za-z0-9._~-]+){0,4}?\/app2/;
// Base y seed que nunca deben viajar en el artefacto. En un APK conservan el nombre (res/raw/...).
const FORBIDDEN_FILE_NAME_PATTERN = /arbolec\.db|data_sqlite|noviembre_20/i;
// `expo export` renombra cada asset con su hash: la extensión solo queda en metadata.json.
const EXPORT_METADATA_FILE = 'metadata.json';
const FORBIDDEN_EXPORTED_ASSET_EXTENSIONS = new Set(['db', 'sql', 'sqlite']);
// Reglas de plugins/withAndroidBackupRules.js. Se buscan en el manifiesto y no en res/xml porque el
// build de release puede acortar esas rutas. El manifiesto conserva el nombre del atributo: en UTF-16
// en el XML binario de un APK y en UTF-8 en el proto de un AAB. Si faltan, el binario salió de un
// android/ sin regenerar. Comprueba que están declaradas, no su contenido.
const ANDROID_MANIFEST_ENTRY_NAMES = new Set(['AndroidManifest.xml', 'base/manifest/AndroidManifest.xml']);
const REQUIRED_BACKUP_MANIFEST_ATTRIBUTES = ['dataExtractionRules', 'fullBackupContent'];
const MANIFEST_TEXT_ENCODINGS = ['utf16le', 'utf8'];

const EXIT_VERIFIED = 0;
const EXIT_REJECTED = 1;
const EXIT_USAGE = 2;
const USAGE = 'uso: node scripts/security/verify-release-artifact.cjs <ruta-al-apk-aab-o-dist>';

// Lectura mínima de ZIP (un APK es un ZIP): directorio central y entradas sin comprimir o deflate.
const ZIP_END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;
const ZIP_CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const ZIP_LOCAL_HEADER_SIGNATURE = 0x04034b50;
const ZIP_END_OF_CENTRAL_DIRECTORY_SIZE = 22;
const ZIP_MAX_COMMENT_LENGTH = 0xffff;
const ZIP_CENTRAL_HEADER_SIZE = 46;
const ZIP_LOCAL_HEADER_SIZE = 30;
const ZIP64_ENTRY_COUNT_MARKER = 0xffff;
const ZIP64_OFFSET_MARKER = 0xffffffff;
const ZIP_METHOD_STORED = 0;
const ZIP_METHOD_DEFLATED = 8;

function findEndOfCentralDirectory(archive) {
  const lowestOffset = Math.max(0, archive.length - ZIP_END_OF_CENTRAL_DIRECTORY_SIZE - ZIP_MAX_COMMENT_LENGTH);
  for (let offset = archive.length - ZIP_END_OF_CENTRAL_DIRECTORY_SIZE; offset >= lowestOffset; offset -= 1) {
    if (archive.readUInt32LE(offset) === ZIP_END_OF_CENTRAL_DIRECTORY_SIGNATURE) return offset;
  }
  throw new Error('no es un APK ni un ZIP válido');
}

function readZipEntryContent(archive, entry) {
  if (archive.readUInt32LE(entry.localHeaderOffset) !== ZIP_LOCAL_HEADER_SIGNATURE) {
    throw new Error(`cabecera dañada en ${entry.name}`);
  }
  const nameLength = archive.readUInt16LE(entry.localHeaderOffset + 26);
  const extraLength = archive.readUInt16LE(entry.localHeaderOffset + 28);
  const dataStart = entry.localHeaderOffset + ZIP_LOCAL_HEADER_SIZE + nameLength + extraLength;
  const storedBytes = archive.subarray(dataStart, dataStart + entry.compressedSize);
  if (entry.method === ZIP_METHOD_STORED) return storedBytes;
  if (entry.method === ZIP_METHOD_DEFLATED) return zlib.inflateRawSync(storedBytes);
  throw new Error(`compresión no soportada (${entry.method}) en ${entry.name}`);
}

function readZipEntries(archivePath) {
  const archive = fs.readFileSync(archivePath);
  const endOfCentralDirectory = findEndOfCentralDirectory(archive);
  const entryCount = archive.readUInt16LE(endOfCentralDirectory + 10);
  let headerOffset = archive.readUInt32LE(endOfCentralDirectory + 16);
  if (entryCount === ZIP64_ENTRY_COUNT_MARKER || headerOffset === ZIP64_OFFSET_MARKER) {
    throw new Error('los ZIP64 no están soportados');
  }
  const entries = [];
  for (let index = 0; index < entryCount; index += 1) {
    if (archive.readUInt32LE(headerOffset) !== ZIP_CENTRAL_DIRECTORY_SIGNATURE) {
      throw new Error('directorio central dañado');
    }
    const nameLength = archive.readUInt16LE(headerOffset + 28);
    const extraLength = archive.readUInt16LE(headerOffset + 30);
    const commentLength = archive.readUInt16LE(headerOffset + 32);
    const entry = {
      name: archive.toString('utf8', headerOffset + ZIP_CENTRAL_HEADER_SIZE, headerOffset + ZIP_CENTRAL_HEADER_SIZE + nameLength),
      method: archive.readUInt16LE(headerOffset + 10),
      compressedSize: archive.readUInt32LE(headerOffset + 20),
      localHeaderOffset: archive.readUInt32LE(headerOffset + 42),
    };
    entries.push({ name: entry.name, read: () => readZipEntryContent(archive, entry) });
    headerOffset += ZIP_CENTRAL_HEADER_SIZE + nameLength + extraLength + commentLength;
  }
  return entries;
}

function readDirectoryEntries(rootDirectory) {
  return fs.readdirSync(rootDirectory, { recursive: true, withFileTypes: true })
    .filter((dirent) => dirent.isFile())
    .map((dirent) => {
      const absolutePath = path.join(dirent.parentPath, dirent.name);
      return {
        name: path.relative(rootDirectory, absolutePath).split(path.sep).join('/'),
        read: () => fs.readFileSync(absolutePath),
      };
    });
}

function collectArtifactEntries(artifactPath) {
  return fs.statSync(artifactPath).isDirectory()
    ? readDirectoryEntries(artifactPath)
    : readZipEntries(artifactPath);
}

function findForbiddenExportedAssets(metadataText) {
  let metadata;
  try {
    metadata = JSON.parse(metadataText);
  } catch {
    return [`${EXPORT_METADATA_FILE} ilegible: no se pueden revisar los assets del export`];
  }
  return Object.values(metadata?.fileMetadata ?? {})
    .flatMap((platformMetadata) => platformMetadata?.assets ?? [])
    .filter((asset) => FORBIDDEN_EXPORTED_ASSET_EXTENSIONS.has(String(asset?.ext ?? '').toLowerCase()))
    .map((asset) => `Base de datos o SQL empaquetado (.${asset.ext}): ${asset.path}`);
}

function inspectArtifactEntries(entries, expectedApiBaseUrl) {
  const problems = [];
  let hasExpectedApiBaseUrl = false;
  let hasPublicMapboxToken = false;
  for (const entry of entries) {
    if (FORBIDDEN_FILE_NAME_PATTERN.test(entry.name)) problems.push(`Base o seed empaquetado: ${entry.name}`);
    // latin1 conserva cada byte: sirve igual para texto, bytecode de Hermes y binarios.
    const content = entry.read().toString('latin1');
    if (content.includes(SECRET_MAPBOX_TOKEN_MARKER)) problems.push(`Token secreto de Mapbox (sk.) en ${entry.name}`);
    if (CLEARTEXT_API_URL_PATTERN.test(content)) problems.push(`URL de la API por http (sin cifrar) en ${entry.name}`);
    if (entry.name === EXPORT_METADATA_FILE) problems.push(...findForbiddenExportedAssets(content));
    hasExpectedApiBaseUrl ||= content.includes(expectedApiBaseUrl);
    hasPublicMapboxToken ||= content.includes(PUBLIC_MAPBOX_TOKEN_MARKER);
  }
  if (!hasExpectedApiBaseUrl) problems.push(`Falta la URL https de la API esperada (${expectedApiBaseUrl})`);
  if (!hasPublicMapboxToken) problems.push('Falta el token público de Mapbox (pk.)');
  return problems;
}

// Se busca por bytes ya codificados: `includes(texto, 0, 'utf16le')` no termina si el texto existe y
// el manifiesto, sin comprimir, empieza en un offset impar del ZIP.
const isManifestAttributeDeclared = (manifestBytes, attribute) =>
  MANIFEST_TEXT_ENCODINGS.some((encoding) => manifestBytes.includes(Buffer.from(attribute, encoding)));

function findMissingBackupRules(entries) {
  const manifestEntry = entries.find((entry) => ANDROID_MANIFEST_ENTRY_NAMES.has(entry.name));
  if (!manifestEntry) return ['Falta AndroidManifest.xml: no parece un APK ni un AAB'];
  const manifestBytes = manifestEntry.read();
  return REQUIRED_BACKUP_MANIFEST_ATTRIBUTES
    .filter((attribute) => !isManifestAttributeDeclared(manifestBytes, attribute))
    .map((attribute) => `Falta ${attribute} en el manifiesto: la copia de seguridad de Android sigue activa (¿falta npx expo prebuild --clean?)`);
}

function resolveExpectedApiBaseUrl(environmentBaseUrl) {
  const expected = (environmentBaseUrl || OFFICIAL_API_BASE_URL).trim().replace(/\/+$/, '');
  if (!HTTPS_URL_PATTERN.test(expected)) {
    throw new Error('BASE_URL debe usar https: un APK o una OTA nunca se publica contra una API por http.');
  }
  return expected;
}

function runVerification(args, environment) {
  if (args.length !== 1) {
    console.error(USAGE);
    return EXIT_USAGE;
  }
  let expectedApiBaseUrl;
  try {
    expectedApiBaseUrl = resolveExpectedApiBaseUrl(environment.BASE_URL);
  } catch (error) {
    console.error(error.message);
    return EXIT_USAGE;
  }
  const [artifactPath] = args;
  let problems;
  try {
    const entries = collectArtifactEntries(artifactPath);
    problems = inspectArtifactEntries(entries, expectedApiBaseUrl);
    // Una OTA no cambia el manifiesto: las reglas de copia solo se exigen al binario.
    if (!fs.statSync(artifactPath).isDirectory()) problems.push(...findMissingBackupRules(entries));
    process.stdout.write(`Artefacto: ${artifactPath} (${entries.length} archivos). API esperada: ${expectedApiBaseUrl}\n`);
  } catch (error) {
    console.error(`No se pudo inspeccionar el artefacto ${artifactPath}: ${error.message}`);
    return EXIT_REJECTED;
  }
  if (problems.length > 0) {
    console.error(`ARTEFACTO RECHAZADO (${problems.length}):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error('No lo publiques: corrige el entorno y vuelve a construirlo (documentation/PUBLICACION_SEGURA.md).');
    return EXIT_REJECTED;
  }
  process.stdout.write('Artefacto verificado: sin sk., sin API por http y sin base empaquetada; con la API https esperada y un token pk.\n');
  return EXIT_VERIFIED;
}

if (require.main === module) {
  process.exitCode = runVerification(process.argv.slice(2), process.env);
}

module.exports = { runVerification, inspectArtifactEntries, collectArtifactEntries, resolveExpectedApiBaseUrl };
