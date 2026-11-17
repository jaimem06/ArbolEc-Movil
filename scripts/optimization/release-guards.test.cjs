'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const babel = require('@babel/core');
const dotenvPlugin = require('react-native-dotenv');
const { AndroidConfig, compileModsAsync } = require('expo/config-plugins');
const { loadTypescript } = require('./load-typescript.cjs');

const root = path.resolve(__dirname, '../..');
const appConfig = require('../../app.json').expo;
const easConfig = require('../../eas.json');
const withAndroidBackupRules = require('../../plugins/withAndroidBackupRules.js');

const PUBLIC_ENV_KEYS = ['BASE_URL', 'MAPBOX_PUBLIC_TOKEN', 'QR_URL_PREFIXES'];
const SECRET_MAPBOX_ENV_KEY = 'RNMAPBOX_MAPS_DOWNLOAD_TOKEN';
const BACKUP_PLUGIN = './plugins/withAndroidBackupRules.js';
// Dominios que nunca deben copiarse: el token (AsyncStorage/SharedPreferences), la base SQLite y los archivos.
const DOMAINS_THAT_MUST_BE_EXCLUDED = ['root', 'file', 'database', 'sharedpref', 'external'];
// Valores sintéticos con la forma de los reales: nunca tokens de verdad.
const PUBLIC_TOKEN = 'pk.eyJ1IjoiZWplbXBsbyJ9.sintetico';
const SECRET_TOKEN = 'sk.eyJ1IjoiZWplbXBsbyJ9.sintetico';

const readRepoFile = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

function dotenvPluginOptions() {
  const babelConfig = require('../../babel.config.js')({ cache: () => {} });
  const entry = babelConfig.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'module:react-native-dotenv');
  assert.ok(entry, 'babel.config.js sigue configurando react-native-dotenv');
  return entry[1];
}

/** Transforma con el plugin real y un .env temporal; aísla las claves públicas del process.env del test. */
function transformWithDotenv(source, envFileContent, extraOptions = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'arbolec-dotenv-'));
  const isolatedKeys = [...PUBLIC_ENV_KEYS, SECRET_MAPBOX_ENV_KEY];
  const savedEnvironment = Object.fromEntries(isolatedKeys.map((key) => [key, process.env[key]]));
  try {
    for (const key of isolatedKeys) delete process.env[key];
    const envPath = path.join(temp, '.env');
    fs.writeFileSync(envPath, envFileContent);
    const options = { ...dotenvPluginOptions(), ...extraOptions, path: envPath };
    return babel.transformSync(source, {
      babelrc: false,
      configFile: false,
      filename: path.join(temp, 'entrada.js'),
      plugins: [[dotenvPlugin, options]],
    }).code;
  } finally {
    for (const [key, value] of Object.entries(savedEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function listSourceFiles(directory) {
  return fs.readdirSync(path.join(root, directory), { recursive: true })
    .filter((file) => /\.(ts|tsx|js|jsx)$/.test(file))
    .map((file) => path.join(directory, file));
}

const BUNDLED_SOURCE_FILES = [...listSourceFiles('src'), 'App.tsx', 'index.ts'];
const ENV_FILE = `${SECRET_MAPBOX_ENV_KEY}=${SECRET_TOKEN}\nMAPBOX_PUBLIC_TOKEN=${PUBLIC_TOKEN}\nBASE_URL=https://example.test/app2\nQR_URL_PREFIXES=tree\nINITIAL_LAT=-3.99\n`;

test('@env declara exactamente la allowlist pública y bloquea el token de descarga de Mapbox', () => {
  const options = dotenvPluginOptions();
  assert.deepEqual([...options.allowlist].sort(), PUBLIC_ENV_KEYS);
  assert.ok(options.blocklist.includes(SECRET_MAPBOX_ENV_KEY));
  const envModule = /declare module '@env' \{([\s\S]*?)\}/.exec(readRepoFile('src/env.d.ts'))[1];
  assert.deepEqual([...envModule.matchAll(/export const (\w+)/g)].map((match) => match[1]).sort(), PUBLIC_ENV_KEYS);
});

test('el plugin real rompe el build si se importa una variable fuera de la allowlist', () => {
  for (const key of [SECRET_MAPBOX_ENV_KEY, 'INITIAL_LAT']) {
    assert.throws(
      () => transformWithDotenv(`import { ${key} } from '@env';\nexport default ${key};`, ENV_FILE),
      /allowlist|blocklist/,
      `${key} no puede llegar al bundle`,
    );
  }
  const code = transformWithDotenv(
    "import { MAPBOX_PUBLIC_TOKEN, BASE_URL } from '@env';\nexport default [MAPBOX_PUBLIC_TOKEN, BASE_URL];",
    ENV_FILE,
  );
  assert.ok(code.includes(PUBLIC_TOKEN) && code.includes('https://example.test/app2'), 'lo público se inyecta como literal');
  assert.ok(!code.includes(SECRET_TOKEN));
});

test('la blocklist frena el token de descarga aunque alguien lo añada a la allowlist', () => {
  const allowlist = [...dotenvPluginOptions().allowlist, SECRET_MAPBOX_ENV_KEY];
  assert.throws(
    () => transformWithDotenv(`import { ${SECRET_MAPBOX_ENV_KEY} } from '@env';\nexport default ${SECRET_MAPBOX_ENV_KEY};`, ENV_FILE, { allowlist }),
    /blocklist/,
  );
});

test('el código del bundle no usa process.env, no lleva sk. y solo importa de @env lo público', () => {
  assert.ok(BUNDLED_SOURCE_FILES.length > 100, 'se revisa el árbol real de src');
  for (const file of BUNDLED_SOURCE_FILES) {
    const source = readRepoFile(file);
    // react-native-dotenv sustituye process.env.X por su valor sin consultar la allowlist.
    assert.doesNotMatch(source, /\bprocess\s*\.\s*env\b/, `${file} no puede leer process.env`);
    assert.ok(!source.includes('sk.eyJ'), `${file} contiene un token secreto de Mapbox`);
    for (const envImport of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]@env['"]/g)) {
      const importedKeys = envImport[1].split(',').map((specifier) => specifier.trim().split(/\s+as\s+/)[0]).filter(Boolean);
      for (const key of importedKeys) assert.ok(PUBLIC_ENV_KEYS.includes(key), `${file} importa ${key} de @env`);
    }
  }
});

test('.env.example documenta el token público y ya no la clave secreta', () => {
  const example = readRepoFile('.env.example');
  assert.match(example, /^MAPBOX_PUBLIC_TOKEN=/m);
  assert.doesNotMatch(example, new RegExp(`^${SECRET_MAPBOX_ENV_KEY}=`, 'm'));
  assert.ok(!example.includes('sk.eyJ'));
});

test('release solo admite HTTPS: sin tráfico en claro en el manifiesto ni en los perfiles de EAS', () => {
  const buildProperties = appConfig.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties')[1];
  assert.equal(buildProperties.android.usesCleartextTraffic, false);
  for (const profile of ['preview', 'production']) {
    const baseUrl = easConfig.build[profile].env?.BASE_URL;
    if (baseUrl !== undefined) assert.match(baseUrl, /^https:\/\//, `${profile} apunta a https`);
  }
});

// Los valores de build (BASE_URL, token público de Mapbox, etc.) viven en las variables de entorno del
// proyecto en EAS: eas.json solo referencia el entorno y no lleva URLs ni tokens versionados.
test('eas.json referencia entornos de EAS y no lleva valores de la app ni el secreto de Mapbox', () => {
  const easSource = readRepoFile('eas.json');
  const APP_ENV_KEYS = ['BASE_URL', 'MAPBOX_PUBLIC_TOKEN', 'QR_URL_PREFIXES', 'BASE_URL_WEB', 'INITIAL_LNG', 'INITIAL_LAT', 'DATABASE_URL', 'DATABASE_NAME'];
  for (const [profile, settings] of Object.entries(easConfig.build)) {
    assert.equal(settings.environment, profile, `${profile} declara su entorno de EAS`);
    assert.ok(!Object.hasOwn(settings.env ?? {}, SECRET_MAPBOX_ENV_KEY), `${profile} no declara ${SECRET_MAPBOX_ENV_KEY}`);
    for (const key of APP_ENV_KEYS) {
      assert.ok(!Object.hasOwn(settings.env ?? {}, key), `${profile} no quema ${key}: va en las variables de EAS`);
    }
  }
  assert.ok(!easSource.includes('sk.eyJ'));
  assert.ok(!easSource.includes('pk.eyJ'), 'ni siquiera el token público se versiona');
  assert.ok(!/https?:\/\//.test(easSource), 'sin URLs en eas.json');
});

for (const dev of [false, true]) {
  test(`resolveBaseUrl ${dev ? 'en desarrollo conserva http de la LAN' : 'en release rechaza http y acepta https'}`, () => {
    globalThis.__DEV__ = dev;
    const loadApiConfig = (baseUrl) => loadTypescript('src/config/apiConfig.ts', {
      '@env': { BASE_URL: baseUrl },
      'react-native': { Platform: { OS: 'android' } },
      'expo-constants': { expoConfig: {} },
    }).API_CONFIG;
    const lanApi = loadApiConfig('http://192.168.0.10:4000/app2');
    if (dev) {
      assert.equal(lanApi.BASE_URL, 'http://192.168.0.10:4000/app2');
    } else {
      assert.equal(lanApi.BASE_URL, '', 'con http no hay URL de API: el token nunca viaja en claro');
      assert.ok(!lanApi.AUTH.LOGIN.startsWith('http'));
    }
    assert.equal(loadApiConfig(' https://arbolec.unl.edu.ec/app2/ ').BASE_URL, 'https://arbolec.unl.edu.ec/app2');
  });
}

test('copias de seguridad desactivadas: el plugin real excluye todo en la nube, el traspaso y Android 11-', async () => {
  assert.equal(appConfig.android.allowBackup, false);
  assert.ok(appConfig.plugins.includes(BACKUP_PLUGIN), 'app.json aplica el plugin de reglas de copia');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'arbolec-backup-'));
  try {
    const mainDirectory = path.join(temp, 'android/app/src/main');
    fs.mkdirSync(mainDirectory, { recursive: true });
    fs.writeFileSync(path.join(mainDirectory, 'AndroidManifest.xml'),
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n'
      + '  <application android:name=".MainApplication" android:allowBackup="true"/>\n'
      + '</manifest>\n');
    let config = { name: appConfig.name, slug: appConfig.slug, android: { ...appConfig.android } };
    config = AndroidConfig.AllowBackup.withAllowBackup(config);
    config = withAndroidBackupRules(config);
    await compileModsAsync(config, { projectRoot: temp, platforms: ['android'], assertMissingModProviders: false });

    const application = /<application[^>]*>/.exec(fs.readFileSync(path.join(mainDirectory, 'AndroidManifest.xml'), 'utf8'))[0];
    assert.match(application, /android:allowBackup="false"/);
    const resourceFile = (attribute) => {
      const resource = new RegExp(`${attribute}="@xml/(\\w+)"`).exec(application)?.[1];
      assert.ok(resource, `el manifiesto declara ${attribute}`);
      return fs.readFileSync(path.join(mainDirectory, 'res/xml', `${resource}.xml`), 'utf8');
    };
    const assertExcludesEverything = (rules, label) => {
      assert.doesNotMatch(rules, /<include\b/, `${label} no incluye nada`);
      for (const domain of DOMAINS_THAT_MUST_BE_EXCLUDED) {
        assert.match(rules, new RegExp(`<exclude domain="${domain}" path="\\." />`), `${label} excluye ${domain}`);
      }
    };
    assertExcludesEverything(resourceFile('android:fullBackupContent'), 'full-backup-content (Android 11-)');
    const extractionRules = resourceFile('android:dataExtractionRules');
    for (const section of ['cloud-backup', 'device-transfer']) {
      const sectionRules = new RegExp(`<${section}>([\\s\\S]*?)</${section}>`).exec(extractionRules)?.[1];
      assert.ok(sectionRules, `data-extraction-rules declara <${section}>`);
      assertExcludesEverything(sectionRules, section);
    }
  } finally {
    assert.ok(path.resolve(temp).startsWith(path.resolve(os.tmpdir())), 'limpieza limitada al directorio de la prueba');
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

function listSourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listSourceFiles(entryPath);
    return /\.tsx?$/.test(entry.name) ? [entryPath] : [];
  });
}

test('el bundle no puede volver a empaquetar una base o un seed', () => {
  const metroConfig = fs.readFileSync(path.join(root, 'metro.config.js'), 'utf8');
  assert.doesNotMatch(metroConfig, /assetExts\.push\('(sql|db)'\)/);

  const databaseAssetRequire = /require\(['"][^'"]+\.(db|sql)['"]\)/;
  const offenders = listSourceFiles(path.join(root, 'src'))
    .filter((file) => databaseAssetRequire.test(fs.readFileSync(file, 'utf8')));
  assert.deepEqual(offenders, []);
});

test('la base, el seed y su generador ya no existen en el repositorio', () => {
  for (const relativePath of [
    'assets/arbolec.db',
    'src/assets/bd/data_sqlite.sql',
    'src/assets/bd/noviembre_20.sql',
    'scripts/generate-db.ts',
    'src/modules/database/services/SeedService.ts',
  ]) {
    assert.ok(!fs.existsSync(path.join(root, relativePath)), `${relativePath} debe seguir borrado`);
  }
  assert.equal(require('../../package.json').scripts['db:generate'], undefined);
});
