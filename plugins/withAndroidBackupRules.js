const fs = require('node:fs');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

// Copia de seguridad de Android DESACTIVADA del todo: ni la copia en la nube ni el traspaso entre
// dispositivos (D2D) pueden llevarse el token, la base SQLite (pendientes, espejo del tenant) ni
// AsyncStorage. `android.allowBackup: false` (app.json) corta la nube, pero con targetSdk >= 31 el
// D2D lo gobierna `android:dataExtractionRules`; `android:fullBackupContent` cubre Android 11 y anteriores.

const FULL_BACKUP_CONTENT_RESOURCE = 'arbolec_full_backup_content';
const DATA_EXTRACTION_RULES_RESOURCE = 'arbolec_data_extraction_rules';

// Todos los dominios que Android puede copiar, incluido el almacenamiento protegido del dispositivo.
const BACKUP_DOMAINS = [
  'root',
  'file',
  'database',
  'sharedpref',
  'external',
  'device_root',
  'device_file',
  'device_database',
  'device_sharedpref',
];

const excludeAllDomains = (indent) =>
  BACKUP_DOMAINS.map((domain) => `${indent}<exclude domain="${domain}" path="." />`);

function buildFullBackupContentXml() {
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<!-- Generado por plugins/withAndroidBackupRules.js. Android 11 y anteriores: no se copia nada. -->',
    '<full-backup-content>',
    ...excludeAllDomains('  '),
    '</full-backup-content>',
    '',
  ].join('\n');
}

function buildDataExtractionRulesXml() {
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<!-- Generado por plugins/withAndroidBackupRules.js. Android 12 y posteriores: ni nube ni traspaso. -->',
    '<data-extraction-rules>',
    '  <cloud-backup>',
    ...excludeAllDomains('    '),
    '  </cloud-backup>',
    '  <device-transfer>',
    ...excludeAllDomains('    '),
    '  </device-transfer>',
    '</data-extraction-rules>',
    '',
  ].join('\n');
}

function applyBackupRulesToManifest(androidManifest) {
  const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(androidManifest);
  mainApplication.$['android:fullBackupContent'] = `@xml/${FULL_BACKUP_CONTENT_RESOURCE}`;
  mainApplication.$['android:dataExtractionRules'] = `@xml/${DATA_EXTRACTION_RULES_RESOURCE}`;
  return androidManifest;
}

async function writeBackupRulesResources(platformProjectRoot) {
  const xmlDirectory = path.join(platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
  await fs.promises.mkdir(xmlDirectory, { recursive: true });
  await fs.promises.writeFile(
    path.join(xmlDirectory, `${FULL_BACKUP_CONTENT_RESOURCE}.xml`),
    buildFullBackupContentXml(),
  );
  await fs.promises.writeFile(
    path.join(xmlDirectory, `${DATA_EXTRACTION_RULES_RESOURCE}.xml`),
    buildDataExtractionRulesXml(),
  );
}

module.exports = function withAndroidBackupRules(config) {
  const configWithManifestRules = withAndroidManifest(config, (manifestConfig) => {
    manifestConfig.modResults = applyBackupRulesToManifest(manifestConfig.modResults);
    return manifestConfig;
  });
  return withDangerousMod(configWithManifestRules, [
    'android',
    async (dangerousConfig) => {
      await writeBackupRulesResources(dangerousConfig.modRequest.platformProjectRoot);
      return dangerousConfig;
    },
  ]);
};
