# Publicación segura de APK y OTA

Fecha: 30 de octubre de 2026. Corresponde a la fase F0a (seguridad del APK).

Todo APK y toda OTA se construyen con variables explícitas y caché limpia, y se verifican antes de publicarse. Se publica exactamente el artefacto verificado.

## Por qué hace falta este procedimiento

- `react-native-dotenv` escribe como **literal** en el bundle cada valor importado de `@env`. El bundle viaja en cada APK y en cada OTA: lo que entra ahí es público.
- Prioridad real de los valores (`node_modules/react-native-dotenv/index.js:91-98`): una variable **no vacía** de `process.env` gana al `.env`; una vacía no lo pisa. Expo CLI además carga el `.env` en `process.env`, sin pisar las variables ya definidas en el shell. La nota antigua «react-native-dotenv lee solo el `.env` e ignora el `env` de `eas.json`» es falsa.
- La caché de Metro puede servir valores viejos: siempre se exporta con `--clear`.
- `eas update` sin `--skip-bundler` vuelve a empaquetar con el shell y el `.env` de la máquina, y descarta lo verificado.

## Qué puede llegar al bundle

- Solo `BASE_URL`, `QR_URL_PREFIXES` y `MAPBOX_PUBLIC_TOKEN`: allowlist en `babel.config.js`, declaradas en `src/env.d.ts`. Importar cualquier otra rompe el build.
- `RNMAPBOX_MAPS_DOWNLOAD_TOKEN` está además en la blocklist: no llega aunque alguien lo añada a la allowlist.
- El plugin sustituye `process.env.X` por su valor sin consultar la allowlist. Por eso `src`, `App.tsx` e `index.ts` no pueden usar `process.env` (lo comprueba `scripts/optimization/release-guards.test.cjs`).
- **El último control es el escaneo del artefacto** (`npm run verify:artifact`).

## Token de Mapbox

- En ejecución la app usa solo un token **público** (`pk.…`), creado en la cuenta dueña del estilo de `src/utils/mapStyles.ts` y solo con ámbitos públicos.
- `src/config/mapbox.ts` rechaza cualquier valor que no empiece por `pk.`. En desarrollo corta el arranque para que se corrija el `.env`; en release la app sigue sin mapa.
- Sin token válido no se monta ningún mapa: el SDK nativo cierra la app si se crea un `MapView` sin token. En su lugar aparece «Mapa no disponible». «Preparar tenant» termina igual, avisa de «Mapa offline no disponible en esta versión» y no borra el paquete existente. El registro y la sincronización siguen funcionando; sin mapa, la ubicación se fija con el GPS.
- Si Mapbox volviera a exigir un token de descarga para Gradle, iría solo como secreto del entorno de EAS o de Gradle, nunca en el `.env` ni importado de `@env`. Hoy es opcional (`@rnmapbox/maps/plugin/build/withMapbox.js`).
- `.env` local: añade `MAPBOX_PUBLIC_TOKEN=pk.…` y borra la línea del `sk.`.
- `MAPBOX_PUBLIC_TOKEN` está en las variables de entorno del proyecto en EAS (`production`, `preview`, `development`, visibilidad *sensitive*), no en `eas.json`. Sin él, el APK sale sin mapa y `verify:artifact` lo rechaza.

## `google-services.json` fuera de git

- El archivo de Firebase (push) ya no se versiona: `.gitignore` lo excluye y `tracked-secrets.test.cjs` falla si vuelve a entrar. Sigue en el historial anterior al 17-nov-2026; su clave de API de Android no da acceso a datos por sí sola, pero conviene **restringirla** en Google Cloud Console (Credenciales › clave de Android › restringir por paquete `ec.arbolec.app` y huella SHA-1 del certificado de firma).
- `app.config.js` resuelve `android.googleServicesFile` desde `GOOGLE_SERVICES_JSON` y, si no existe, desde `./google-services.json` junto a `app.json` (desarrollo local y `expo run:android`).
- En EAS el archivo se sube **una vez por entorno** como secreto de archivo; el build lo recibe en esa variable:

```bash
eas env:create --scope project --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret --environment production
eas env:create --scope project --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret --environment preview
eas env:create --scope project --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret --environment development
```

  Sin ese secreto, `eas build` falla al no encontrar el archivo (está ignorado y no se sube con el proyecto). Comprobación local: `GOOGLE_SERVICES_JSON=/ruta/google-services.json npx expo config --type public` debe mostrar esa ruta en `android.googleServicesFile`.
- Al lanzar `eas build` aparece la advertencia *"File specified via android.googleServicesFile field in your app.json is not checked in to your repository and won't be uploaded to the builder"*. Es **esperada e inofensiva**: el CLI evalúa `app.config.js` en la máquina local, donde los secretos de tipo *secret* no son legibles, así que la ruta cae a `./google-services.json` (ignorado por git) y el CLI avisa que no lo subirá. En el builder la variable sí existe y `app.config.js` resuelve la ruta que entrega EAS. Verificar que el build pasa *Prebuild* sin "google-services.json not found"; si falla ahí, revisar `eas env:list --environment <perfil>`.

## OTA (`eas update`)

```bash
BASE_URL=https://arbolec.unl.edu.ec/app2 \
QR_URL_PREFIXES=tree,loja,cuenca \
MAPBOX_PUBLIC_TOKEN=pk.… \
npm run update:production -- --message "Descripción de la actualización"
```

`update:preview` funciona igual, con la rama y el entorno `preview`. El script hace cuatro pasos y se detiene en el primero que falle:

1. `scripts/security/require-release-env.cjs` exige `BASE_URL` (https), `QR_URL_PREFIXES` y `MAPBOX_PUBLIC_TOKEN` (`pk.`) en el shell. El `.env` no cuenta, para que no se publique con la configuración de desarrollo.
2. `expo export --platform android --clear --output-dir dist`, con las variables del shell.
3. `verify:artifact` sobre `dist`. La URL esperada es la misma `BASE_URL` del export.
4. `eas update --skip-bundler --input-dir dist --platform android --environment <entorno> --branch <rama>`: publica exactamente el `dist` verificado.

Nunca ejecutes `eas update` sin `--skip-bundler`.

## APK y AAB (`eas build`)

- Las variables de la app (`BASE_URL`, `QR_URL_PREFIXES`, `MAPBOX_PUBLIC_TOKEN`; las únicas de la allowlist) **no están en `eas.json`**: cada perfil declara `"environment"` y EAS inyecta las variables de ese entorno (`eas env:list --environment production`; se cambian con `eas env:update`). Así el repositorio no lleva URLs ni tokens, y `release-guards.test.cjs` falla si alguien vuelve a escribirlos en `eas.json`. Solo queda ahí `ORG_GRADLE_PROJECT_reactNativeArchitectures` del perfil `preview`, que es configuración de compilación. El `.env` local no viaja a la nube porque está en `.gitignore`.
- `npm run build:preview` genera un APK. `npm run build:production` genera un AAB: el perfil `production` no fija `buildType` y ese es el valor por defecto de EAS.
- `eas build` también admite `--local`, por ejemplo `eas build --platform android --profile preview --local`.
- `android/` no está versionado: se genera desde `app.json` y los plugins. `eas build` lo regenera siempre. Si compilas con `expo run:android` o con Gradle, ejecuta antes `npx expo prebuild --clean`. Sin eso, un `android/` antiguo produce un binario sin las reglas de copia, y `verify:artifact` lo rechaza.
- Verifica siempre el binario final antes de distribuirlo:

```bash
npm run verify:artifact -- build-XXXX.apk
unzip -p build-XXXX.apk assets/index.android.bundle | LC_ALL=C grep -acF 'sk.eyJ'        # debe dar 0

npm run verify:artifact -- build-XXXX.aab
unzip -p build-XXXX.aab base/assets/index.android.bundle | LC_ALL=C grep -acF 'sk.eyJ'   # debe dar 0
```

## Qué comprueba `verify:artifact`

`scripts/security/verify-release-artifact.cjs` recibe un `.apk`, un `.aab` o la carpeta de `expo export`. No tiene dependencias y nunca imprime los valores que encuentra.

| Rechaza si encuentra | Rechaza si falta |
| --- | --- |
| Un token secreto de Mapbox (`sk.eyJ`) | La URL https de la API: `BASE_URL` del entorno o, si no está definida, `https://arbolec.unl.edu.ec/app2` |
| Una URL de la API por http (`http://…/app2`) | Un token público de Mapbox (`pk.eyJ`) |
| Archivos `arbolec.db`, `data_sqlite` o `noviembre_20` | |
| Assets `.db`, `.sql` o `.sqlite` en `metadata.json` (el export renombra los assets con su hash) | Solo en `.apk` y `.aab`: `dataExtractionRules` y `fullBackupContent` en el manifiesto |

Las reglas de copia se buscan en el manifiesto y no en `res/xml`, porque el build de release puede acortar esas rutas. El verificador confirma que están declaradas, no lo que excluyen. La carpeta de una OTA no las necesita: una OTA no cambia el manifiesto.

Códigos de salida: `0` verificado, `1` rechazado o ilegible, `2` uso incorrecto (sin ruta o `BASE_URL` sin https).

## Solo HTTPS en release

- `usesCleartextTraffic: false` (`expo-build-properties` en `app.json`) en el manifiesto principal. Las variantes debug siguen permitiendo http con su propio manifiesto: el cliente de desarrollo conecta por la LAN.
- Fuera de `__DEV__`, `resolveBaseUrl` (`src/config/apiConfig.ts`) rechaza cualquier `BASE_URL` que no sea https. La app no llama a la API y registra el error en vez de mandar el token en claro.
- Para probar contra un backend http de la LAN usa el cliente de desarrollo, no un APK preview.

## Copias de seguridad desactivadas

- `android.allowBackup: false` en `app.json` corta la copia en la nube.
- Con targetSdk ≥ 31 eso no corta el traspaso entre dispositivos. `plugins/withAndroidBackupRules.js` declara además:
  - `android:dataExtractionRules`, para Android 12 y posteriores. `<cloud-backup>` y `<device-transfer>` excluyen todos los dominios.
  - `android:fullBackupContent`, para Android 11 y anteriores, también sin nada incluido.
- Así no viajan ni el token, ni la base SQLite (pendientes y espejo del tenant), ni AsyncStorage.
- Si más adelante se añade el plugin de `expo-secure-store`, no reemplaza estas reglas: detecta que ya existen y solo avisa.
- `verify:artifact` rechaza un binario sin esas reglas. Para ver también `allowBackup` y a qué recurso apunta cada regla, mira el APK, no `dumpsys`, que no muestra el traspaso:
  - `apkanalyzer manifest print <apk> | grep -iE 'allowBackup|dataExtractionRules|fullBackupContent'`;
  - o el manifiesto fusionado de release, en `android/app/build/intermediates/merged_manifests/release/`.

## Entrega y rotación de los `sk.`

- Los cambios de `app.json` alteran el fingerprint (`runtimeVersion.policy: fingerprint`). Van en un APK nuevo, junto con la base vacía.
- El `pk.` llega con ese APK, no por OTA: el runtime instalado empaqueta la base y el seed, y subirlos otra vez a EAS volvería a publicar datos personales.
- Cuando la versión con `pk.` esté instalada en los teléfonos, revoca en Mapbox los dos `sk.`:
  - el actual, que estuvo en `eas.json` entre los commits `8071229` y `a659234` (presentes en origin), y que `c64339b` volvió a añadir en la rama `test/mode-offline-v2` del remoto `v1-source`;
  - el anterior, retirado en `94be4f7`.
- Revocarlos antes deja sin mapa a las apps instaladas, que hoy usan el `sk.` en ejecución.
