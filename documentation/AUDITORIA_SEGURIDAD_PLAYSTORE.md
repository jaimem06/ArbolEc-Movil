# Auditoría de seguridad previa a la publicación en Google Play

Fecha: 17 de noviembre de 2026. Rama `epic/app-migration`. Complementa a [PUBLICACION_SEGURA.md](PUBLICACION_SEGURA.md) (procedimiento de build/OTA) y a [MEJORAS_SEGURIDAD_DEPENDENCIAS.md](MEJORAS_SEGURIDAD_DEPENDENCIAS.md) (dependencias y parches).

## Alcance y método

Se revisó, componente por componente, lo que viaja en el APK, lo que el repositorio versiona, cómo se guarda la sesión, el transporte de red, los permisos de Android, las copias de seguridad, los registros de depuración, la entrada de datos externos (QR, enlaces, mensajes P2P, SQL) y las dependencias. Comprobaciones ejecutadas en esta auditoría:

| Comprobación | Resultado |
| --- | --- |
| `npm test` (seguridad + optimización + `tsc`) | 34 + 332 pruebas en verde, sin errores de tipos |
| `npx expo-doctor` | 21/21 |
| `npx expo config --type introspect` (permisos resueltos) | `CAMERA`, `READ/WRITE_EXTERNAL_STORAGE`, `INTERNET`, `ACCESS_COARSE/FINE_LOCATION`; `RECORD_AUDIO` bloqueado |
| `git ls-files` + patrones de secretos | Sin `.env`, credenciales ni tokens en archivos versionados |
| `npm audit` | 31 avisos (26 altos, 5 moderados), **todos en herramientas de desarrollo**; ninguno en código que entre al bundle |
| SQL con interpolación de cadenas | Ninguna: todo pasa por `sql\`\`` de Drizzle o parámetros |
| `Linking.openURL` | Solo URLs fijas del equipo y `mailto:`/`tel:` construidos a partir de un correo validado o solo dígitos |

## Hallazgos y estado

| # | Hallazgo | Riesgo | Estado |
| --- | --- | ---: | --- |
| 1 | El APK incluía `arbolec.db` y `data_sqlite.sql` con usuarios (hashes de contraseña) y todo el inventario | Alto | **Ya corregido** (commit `74080c9`, 31-oct): el APK no lleva datos; los catálogos públicos se descargan en el primer arranque y `purgeBundledData` limpia una vez las instalaciones antiguas. `verify:artifact` rechaza binarios con base o seed; `release-guards` comprueba que no vuelvan al repositorio |
| 2 | Token de sesión (JWT) en AsyncStorage, en claro | Alto | **Corregido hoy**: `expo-secure-store` (Keystore/Keychain), migración automática desde la clave antigua y borrado de la copia en claro; cerrar sesión limpia los dos almacenes. 6 pruebas nuevas |
| 3 | `google-services.json` versionado en git (clave de API de Firebase) | Medio | **Corregido hoy**: fuera del índice y en `.gitignore`; `app.config.js` lo toma de `GOOGLE_SERVICES_JSON` (secreto de archivo de EAS) o del archivo local. Sigue en el historial: restringir la clave (acción pendiente, abajo) |
| 4 | Un `.env.production` o `.env.staging` se habría subido a git (`.gitignore` solo excluía `.env` y `.env*.local`) | Medio | **Corregido hoy**: `.env.*` ignorado salvo `.env.example`; también `GoogleService-Info.plist`, `credentials.json`, `*.keystore` |
| 5 | Sin control automático de secretos versionados | Medio | **Corregido hoy**: `scripts/security/tracked-secrets.test.cjs` en `test:security` (y por tanto en CI): falla si git rastrea archivos privados o contenido con `sk.`, claves privadas, claves de API de Google o JWT |
| 6 | Permiso `RECORD_AUDIO` en el manifiesto (lo añaden `expo-camera` y `expo-image-picker`); la app no graba audio | Medio | **Corregido hoy**: `android.blockedPermissions` en `app.json`. Menos permisos que justificar en la ficha y menos superficie |
| 7 | `node-forge` 1.4.0 con parche manual; la 1.4.3 oficial corrige ese aviso y dos nuevos | Medio | **Corregido hoy**: override a 1.4.3, parche y entrada del manifiesto retirados; pruebas RSA en verde contra la versión oficial |
| 8 | 15 módulos Expo por debajo de la versión de parche del SDK 57 | Bajo | **Corregido hoy**: `npx expo install --fix`; Expo Doctor 21/21 |
| 9 | `console.log` de depuración en código de producción (esquema SQL, IP del teléfono, payload de validación de límites) | Bajo | **Corregido hoy**: retirados; quedan solo `warn`/`error` |
| 10 | Token secreto de Mapbox (`sk.`) en el bundle | Alto | **Ya corregido en código** (commit `543217b`): solo se acepta un `pk.`; `verify:artifact` rechaza `sk.`. **Pendiente del equipo**: crear el `pk.`, ponerlo en `eas.json`/`.env` (hoy sigue el marcador `REEMPLAZAR_POR_TOKEN_PUBLICO_PK` y el `.env` local no tiene `MAPBOX_PUBLIC_TOKEN`) y revocar los `sk.` cuando la versión nueva esté instalada |
| 11 | HTTP en claro | Alto | **Ya corregido** (`usesCleartextTraffic: false`; `resolveBaseUrl` rechaza http fuera de `__DEV__`) |
| 12 | Copias de seguridad de Android (token, SQLite, AsyncStorage) | Medio | **Ya corregido** (`allowBackup: false` + `dataExtractionRules`/`fullBackupContent` que excluyen todo) |
| 13 | JWT validado sin firma cuando no hay red | Bajo | **Aceptado**: solo decide si la app muestra la sesión offline; toda operación con el servidor exige el token real y el servidor lo verifica. Con el token en Keystore, manipularlo requiere root |
| 14 | Sesión colaborativa P2P sin autenticación: cualquier equipo en la misma red puede unirse al puerto 8888 | Medio | **Mitigado**: límite de buffer de 64 MB por socket y relay solo del líder; el uso previsto es sobre el hotspot del líder, con su contraseña. **Recomendación**: código de sesión de 6 dígitos en el `JOIN` (ver abajo) |
| 15 | Contraseñas (hashes) de cuentas en APK antiguos y en el historial de git | Alto (residual) | **Pendiente de administración**: obligar cambio de contraseña a las cuentas creadas antes del 31-oct-2026 |

## Qué cambió hoy en el código

- `src/modules/auth/data/secureStorage.ts`: token en `expo-secure-store`, migración única desde AsyncStorage, sin `requireAuthentication` (la sincronización en segundo plano debe poder leerlo). `src/utils/storage.ts` delega en él y `clearAll` lo borra.
- `.gitignore`, `app.config.js`, `.env.example`: credenciales de Google y cualquier `.env` fuera de git; `google-services.json` quitado del índice (sigue en disco).
- `app.json`: `android.blockedPermissions: ["android.permission.RECORD_AUDIO"]`.
- `package.json`: override `node-forge@1.4.3`, `test:security` con el escáner de secretos; `patches/node-forge+1.4.0.patch` y su entrada en `scripts/security/patch-manifest.json` eliminados; módulos Expo al parche actual.
- `scripts/security/tracked-secrets.test.cjs` y `scripts/optimization/secure-storage.test.cjs` (nuevos).
- Sin `console.log` en `runtimeMigration.ts`, `networkService.ts`, `backgroundSyncTask.ts`, `MapModal.tsx`, `selectService.ts`.

Estos cambios tocan configuración nativa (`app.json`, `app.config.js`, módulos Expo): hace falta un **build nativo nuevo**; una OTA no basta.

## Acciones pendientes del equipo antes de publicar

1. ~~Secreto de EAS para Firebase~~ **Hecho el 17-nov-2026**: `GOOGLE_SERVICES_JSON` creado como secreto de archivo en `production`, `preview` y `development` (`eas env:list --environment <entorno>` lo muestra como `*****`). Si se regenera `google-services.json`, volver a subirlo con `eas env:update`.
2. **Restringir la clave de API de Android** del proyecto Firebase `arbolec-movil` en Google Cloud Console (aplicación Android `ec.arbolec.app` + SHA-1 del certificado de firma de Play).
3. ~~Mapbox: token público~~ **Hecho el 17-nov-2026**: el `pk.` está en las variables de EAS (`production`, `preview`, `development`) y en el `.env` local. Las variables de build (`BASE_URL`, `QR_URL_PREFIXES`, `MAPBOX_PUBLIC_TOKEN`) salieron de `eas.json`; `BASE_URL_WEB`, `INITIAL_LNG/LAT`, `DATABASE_URL/NAME` y el `sk.` de descarga se eliminaron del `.env` por no usarse: cada perfil declara `"environment"` y EAS las inyecta; `release-guards` falla si vuelven a quemarse ahí. **Pendiente**: revocar los dos `sk.` antiguos cuando la versión nueva esté instalada en los teléfonos (detalle en PUBLICACION_SEGURA.md).
4. **Contraseñas**: desde el backend, forzar `contrasena_temporal` o el cambio de contraseña a las cuentas anteriores al 31-oct-2026 (sus hashes viajaron en los APK antiguos).
5. **Historial de git**: `google-services.json` y los `sk.` antiguos siguen en commits anteriores. Si el repositorio es o será público, valorar `git filter-repo` coordinado con todo el equipo; si es privado, bastan la restricción de la clave y la revocación de los tokens.
6. **Ficha de Play Console**: política de privacidad publicada (la app recoge ubicación precisa, fotos, correo del usuario y, en reportes ciudadanos, nombre y contacto opcionales) y formulario *Seguridad de los datos* coherente con ello; justificar `ACCESS_FINE_LOCATION` (georreferenciación de árboles) y `CAMERA` (fotos y QR).
7. **Prueba en dispositivo con el binario de release** (`npm run build:production` genera el AAB; `npm run verify:artifact -- <archivo>` antes de subirlo):
   - sesión abierta desde una versión anterior sigue activa tras actualizar (migración del token) y cerrar sesión la elimina;
   - login, descarga de catálogos del primer arranque, preparación de tenant, mapa con el `pk.`, registro con fotos y sincronización;
   - push de reportes ciudadanos (el `google-services.json` llega por el secreto de EAS);
   - la cámara funciona sin pedir micrófono.

## Recomendaciones (no bloquean la publicación)

- **Código de sesión en el modo colaborativo**: que el líder genere un código de 6 dígitos, lo incluya en la invitación (QR) y rechace cualquier `JOIN` sin él. Exige subir `COLLAB_PROTOCOL_VERSION` y actualizar `collab-session.test.cjs`, `collab-queue.test.cjs` y el fuzz.
- **Firma de actualizaciones OTA** (`expo-updates` code signing): hoy EAS Update se sirve por HTTPS sin firma propia; firmarlas protege frente a un compromiso de la cuenta de EAS.
- **R8/ProGuard** (`enableProguardInReleaseBuilds` y `enableShrinkResourcesInReleaseBuilds` en `expo-build-properties`): reduce tamaño y dificulta la ingeniería inversa. Probar el APK `preview` después, porque la ofuscación puede romper módulos que usan reflexión.
- **Cifrado de la base SQLite**: `expo-sqlite` no incluye SQLCipher. Los datos locales (inventario público y borradores) quedan en el sandbox de la app, sin copia de seguridad; el token, que es lo sensible, ya está cifrado.
- **Dependencias**: los 31 avisos restantes de `npm audit` están en `@expo/cli`, Metro, Babel, `patch-package`, `glob`/`picomatch` y `zod` (solo bajo `@expo/cli`): herramientas de compilación que no entran en el bundle. Revisarlos en cada cambio de SDK; no usar `npm audit fix --force`.
