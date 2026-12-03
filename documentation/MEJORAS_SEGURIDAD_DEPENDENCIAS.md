# Mejoras de seguridad de las dependencias de ArbolEC

Fecha de documentación: 13 de octubre de 2026.

## Actualización del 17 de noviembre de 2026: auditoría previa a Play Store

Resumen en [AUDITORIA_SEGURIDAD_PLAYSTORE.md](AUDITORIA_SEGURIDAD_PLAYSTORE.md). Cambios que afectan a este documento:

- `node-forge` pasó al `1.4.3` oficial, que corrige el aviso de DigestAlgorithm que cubría el parche local y dos avisos nuevos (truncado del primer arco de OID en `asn1.oidToDer` y contaminación de prototipo en `forge.http`). Se retiraron `patches/node-forge+1.4.0.patch` y su entrada en `patch-manifest.json`; el override fija `1.4.3`. Las pruebas RSA de `dependency-patches.test.cjs` siguen pasando contra la versión oficial. Quedan los parches de `braces` y `@rnmapbox/maps`; el verificador comprueba cuatro archivos.
- El token de sesión dejó AsyncStorage: `secureStorage.ts` usa `expo-secure-store` (Keystore/Keychain) con migración única desde la clave antigua, y `StorageService` delega en él. Pendiente 2 de la sección 6 queda resuelto en el código.
- `test:security` incluye `tracked-secrets.test.cjs`: git no puede rastrear `.env*` (salvo `.env.example`), `google-services.json`, almacenes de firma ni archivos con tokens `sk.`, claves privadas, claves de API de Google o JWT.
- Módulos Expo actualizados a las versiones de parche del SDK 57 (`npx expo install --fix`).

## Actualización del 18 de octubre de 2026: corrección de Expo Doctor

La primera ejecución de esta revisión aprobó 21/22 comprobaciones y detectó la regresión de memoria de Hermes de Expo 56. Se migró al SDK 57 siguiendo la [guía oficial de Expo](https://expo.dev/changelog/sdk-57), que incorpora la corrección del motor.

| Componente | Estado después de la migración |
| --- | --- |
| Expo | 57.0.30 |
| React Native | 0.86.3 |
| Hermes compiler | 250829098.0.17 |
| React | 19.2.3 |
| Reanimated | 4.5.1 |
| Worklets | 0.10.1 |
| Gesture Handler | 2.32.0 |
| Keyboard Controller | 1.21.9 |
| babel-preset-expo | Rama 57, alineada con Expo |

Se actualizaron los módulos Expo a los rangos recomendados por el nuevo SDK y se conservó Mapbox 10.3.1 con su parche existente. Se verificó la reinstalación con `npm ci --no-audit`.

Metro 0.84.6 ya no depende de `image-size`. Por ello se retiraron su parche, override, entrada del manifest y pruebas específicas de la dependencia eliminada. Las pruebas actuales comprueban que no reaparezca en el lockfile y verifican el lector de imágenes de Metro. Permanecen los parches de `braces` y `node-forge`; el verificador comprueba cinco archivos.

El transformador personalizado de GeoJSON se corrigió para resolver `@expo/metro-config/babel-transformer` desde la instalación de Expo mediante `createRequire`. Esto permite que funcione cuando npm coloca esa dependencia dentro de `expo/node_modules`. Una prueba verifica que la transformación conserve geometría y propiedades.

`runtimeVersion` utiliza ahora la política `fingerprint`, para distinguir el nuevo runtime nativo de los binarios anteriores y evitar ofrecerles futuras actualizaciones OTA incompatibles. Se conservó el cambio de propietario que ya existía en app.json. La [documentación de runtime versions](https://docs.expo.dev/eas-update/runtime-versions/) explica esta separación entre binarios y actualizaciones.

La suite adaptada a la migración tiene 30 pruebas y pasó después de la instalación limpia. La introspección de los plugins de configuración pasó para Android e iOS. La ejecución final de Expo Doctor aprobó **21/21 comprobaciones**, sin incidencias. También pasaron TypeScript, `expo install --check` y `npm ls --all`.

Se corrigió además la configuración previa de la pantalla de arranque: Android estaba usando el fondo completo como un icono de 100 dp. Ahora utiliza el logotipo a 240 dp con `contain`, y el componente compartido `LaunchBackground` presenta el fondo completo con `cover` durante la preparación de la aplicación y la verificación de sesión. La pantalla nativa se mantiene hasta que la imagen y el layout están listos. Se conserva la configuración de imagen completa de iOS; `enableFullScreenImage_legacy` no se aplica a Android, como indica la [documentación de SplashScreen](https://docs.expo.dev/versions/v57.0.0/sdk/splash-screen/). La presentación visual en el teléfono debe comprobarse en un nuevo binario; las development builds no reproducen todas las propiedades del splash de una release.

Las exportaciones finales con la corrección de arranque se completaron en Android (2453 módulos) e iOS (2456 módulos), con 60 recursos. Se empleó un token sintético para el proceso de validación y se retiraron las exportaciones temporales. Expo Doctor volvió a aprobar 21/21 comprobaciones después de modificar el splash.

La auditoría npm de esta fase mostró 24 altas y ninguna crítica, moderada o baja. Los avisos de origen corresponden únicamente a `braces` y `node-forge`, cuyos parches locales siguen activos. El número incluye paquetes transitivos afectados y no mide por sí solo el efecto de los parches. La dependencia `image-size` dejó de formar parte del árbol.

**Para usar esta migración hay que compilar e instalar un nuevo development build o APK.** Reiniciar Metro o publicar solamente una actualización OTA no cambia el motor ni los módulos nativos de un binario existente. Las pruebas de empaquetado y configuración no sustituyen las pruebas físicas.

Los apartados siguientes conservan el registro histórico de la intervención inicial con Expo 56, incluidos sus conteos, versiones y pruebas de entonces. Para las versiones y los parches vigentes prevalece esta actualización.

## Objetivo y alcance

Se revisaron las advertencias de `npm audit` para corregir las dependencias vulnerables manteniendo la compatibilidad de Expo 56 y React Native 0.85.3. Esta intervención contribuye a la estabilidad del prototipo offline-first y al OE1: desarrollo de la aplicación y su sincronización colaborativa.

El trabajo comprende actualizaciones compatibles, tres parches locales, aplicación automática al instalar y pruebas de seguridad y regresión. También se revisaron credenciales, almacenamiento de sesión y transporte TCP para identificar pendientes. Los resultados corresponden a comprobaciones locales; la exportación de JavaScript no sustituye las pruebas del APK en dispositivos.

## Resultado de la auditoría

| Etapa | Críticas | Altas | Moderadas | Bajas | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Reporte inicial | 1 | 29 | 4 | 2 | 36 |
| Actualizaciones compatibles | 0 | 26 | 0 | 0 | 26 |
| Última auditoría después de fijar las versiones de los parches | 0 | 19 | 0 | 0 | 19 |

Los números son los observados durante esta intervención y pueden cambiar cuando npm actualice su base de avisos.

Las alertas restantes derivan de cuatro avisos en tres dependencias: `braces`, `image-size` y `node-forge`. npm también cuenta los paquetes superiores afectados por esas dependencias, como Metro y Expo; por eso no equivalen a 19 fallos independientes.

**La reducción de 26 a 19 refleja el recálculo de dependencias afectadas al fijar los overrides. No representa siete correcciones nuevas publicadas.** Los parches locales corrigen los comportamientos reproducidos en las pruebas, pero `npm audit` sigue evaluando las versiones y metadatos publicados y no reconoce estas modificaciones como versiones oficiales corregidas. Las alertas se mantienen visibles.

## 1. Actualizaciones compatibles

Se actualizaron las siguientes dependencias y se registraron las resoluciones en `package-lock.json`:

| Dependencia | Versión anterior | Versión instalada |
| --- | --- | --- |
| `@babel/core` | 7.29.0 | 7.29.7 |
| `@xmldom/xmldom` | 0.8.13 | 0.8.15 |
| `baseline-browser-mapping` | 2.10.21 | 2.11.28 |
| `brace-expansion` | 2.1.1 / 5.0.6 | 2.1.7 / 5.0.12 |
| `browserslist` | 4.28.2 | 4.29.3 |
| `@react-navigation/core` | 7.17.2 | 7.24.0 |
| `shell-quote` | 1.8.3 | 1.12.0 |
| `tsx` | 4.21.0 | 4.23.15 |
| `esbuild` utilizado por `tsx` | 0.27.7 | 0.28.2 |

La actualización de navegación retiró `query-string` y `decode-uri-component` de ese árbol de dependencias. Se añadió un override específico de `esbuild` para `tsx`, conservando el override existente de la rama 0.25 para las otras herramientas.

Se conservaron las actualizaciones de módulos Expo que ya estaban presentes al comenzar.

## 2. Protección de la compatibilidad

Los rangos abiertos permitían que npm intentara instalar Reanimated 4.7.1, que exigía React Native 0.86–0.88 y causaba un conflicto de dependencias. Se fijaron las versiones ya instaladas y recomendadas por `expo/bundledNativeModules.json`:

| Componente | Versión fijada |
| --- | --- |
| React | 19.2.3 |
| React Native | 0.85.3 |
| Reanimated | 4.3.1 |
| Worklets | 0.8.3 |
| Mapbox | 10.3.1 |

Mapbox se fijó a la versión correspondiente a su parche existente, `@rnmapbox+maps+10.3.1.patch`.

Se preservó el SDK actual. Durante esta intervención no se utilizó `npm audit fix --force` ni `--legacy-peer-deps`: la propuesta automática cambiaba Reanimated y no proporcionaba una versión corregida de las causas pendientes.

## 3. Parches locales aplicados

Los parches se guardan en el repositorio mediante `patch-package`. Modificar únicamente `node_modules` habría perdido las correcciones al reinstalar.

### braces 3.0.3: profundidad de patrones y AST

Se reprodujo agotamiento de pila mediante patrones profundamente anidados, por debajo del límite de longitud del parser, y mediante árboles de sintaxis entregados directamente a la API.

El parche añade un límite de profundidad en el parser y guardas en `compile`, `expand` y `stringify`. Cubre llaves, paréntesis y AST profundos o cíclicos. Las entradas que superan el límite generan un `SyntaxError` controlado antes de agotar la pila. Los consumidores que reciban patrones no confiables deben gestionar ese error.

Se comprobó que los patrones habituales, rangos, comillas y escapes conservan sus resultados. Este cambio atiende el problema de profundidad; no constituye una protección general contra cualquier expansión combinatoria.

Archivo: [braces+3.0.3.patch](../patches/braces+3.0.3.patch).

### image-size 1.2.1: avance y validación de longitudes

Se reprodujeron bloqueos con entradas ICNS de longitud cero y cajas JXLP de tamaño cero. Se mantuvo la rama 1 para conservar la API síncrona de rutas que utiliza Metro.

El parche:

- Exige cabeceras ICNS completas y entradas de al menos ocho bytes.
- Comprueba que las longitudes ICNS estén dentro del tamaño declarado del archivo.
- Exige una cabecera BMFF de ocho bytes.
- Normaliza una caja BMFF de tamaño cero como una caja hasta el final del buffer, garantizando el avance del lector.
- Comprueba que las cajas JXLP incluyan su campo de índice.

Se conservaron las APIs de buffer, ruta y callback, y la lectura de prefijos de archivos grandes. Las pruebas verificaron imágenes válidas ICNS, HEIF, JXL, PNG y WebP, además de la lectura de assets de Metro.

Archivo histórico: `patches/image-size+1.2.1.patch`, retirado el 18 de octubre al eliminarse esa dependencia durante la migración a Expo 57.

### node-forge 1.4.0: estructura RSA PKCS#1 v1.5

La validación ASN.1 aceptaba elementos adicionales dentro de `DigestAlgorithm`. Se reprodujo esa aceptación con firmas sintéticas y claves efímeras conocidas, con exponentes 3 y 65537. La reproducción demuestra el defecto de validación; no es una demostración de falsificación sin clave privada ni de compromiso del backend.

El parche comprueba que la secuencia interior contenga solamente el identificador del algoritmo y, si se capturó, el parámetro NULL opcional. El control sigue la propuesta de [forge PR #1152](https://github.com/digitalbazaar/forge/pull/1152/files), que estaba abierta al revisarla, y se validó con pruebas propias.

Las pruebas comprobaron rechazo de basura interior y exterior, compatibilidad con estructuras válidas, firmas y hashes, RSA-PSS y los certificados, CSR y firmas de buffer utilizados por las herramientas de Expo.

Archivo: [node-forge+1.4.0.patch](../patches/node-forge+1.4.0.patch).

## 4. Aplicación automática e integridad

`package.json` fija las versiones correspondientes a los parches:

```json
{
  "braces": "3.0.3",
  "image-size": "1.2.1",
  "node-forge": "1.4.0"
}
```

El script de instalación es:

```text
patch-package --error-on-fail && node scripts/security/verify-patches.cjs
```

`verify-patches.cjs` comprueba las versiones y los hashes SHA-256 de ocho archivos, en todas las copias de las tres dependencias registradas en el lockfile. Normaliza los finales de línea para mantener compatibilidad entre sistemas. La instalación falla si falta el código esperado o una versión cambia sin revisar su parche.

Archivos permanentes:

- [verify-patches.cjs](../scripts/security/verify-patches.cjs): verificación de integridad.
- [patch-manifest.json](../scripts/security/patch-manifest.json): versiones y hashes esperados.
- [dependency-patches.test.cjs](../scripts/security/dependency-patches.test.cjs): pruebas de seguridad y regresión, junto con sus fixtures.

## 5. Pruebas ejecutadas

| Comprobación | Resultado observado |
| --- | --- |
| Instalación limpia con `npm ci` | Aplica los tres parches de seguridad y el parche existente de Mapbox; verifica los ocho archivos |
| `npm run test:security` | 36 pruebas aprobadas; también se repitieron después de limpiar los temporales |
| `npx tsc --noEmit` | Sin errores |
| `npx expo install --check` | Dependencias compatibles con el SDK instalado |
| `npm ls --all` | Sin dependencias inválidas |
| Exportación Android desde caché vacía | Completada: 2426 módulos |
| Exportación iOS desde caché vacía | Completada: 2430 módulos |
| `npx expo-doctor` | 21/22 comprobaciones aprobadas; permanece la regresión de memoria de Hermes |
| `git diff --check` | Sin errores de espacios |

La suite incluye once entradas adversariales ejecutadas en procesos separados con timeout, para evitar que un parser defectuoso bloquee las pruebas. Después de aplicar los parches, todas terminaron con rechazo controlado. Las cuatro firmas RSA malformadas que antes se aceptaban fueron rechazadas.

También incluye 130 combinaciones de patrones comparadas con las salidas capturadas antes del cambio, selección de archivos con micromatch, límites de profundidad, AST cíclicos, casos válidos de imágenes y criptografía, integración con Metro y detección de un archivo sin parche.

Los dos mapas de fuentes exportados no contenían código de `braces`, `image-size` o `node-forge`. Esto respalda su uso como herramientas de desarrollo en esas exportaciones concretas; no evalúa código nativo ni todos los posibles caminos de compilación.

Las exportaciones utilizaron un token de Mapbox sintético únicamente dentro del proceso de prueba. Se comprobó que los bundles de validación no contuvieran la credencial secreta real. Esa comprobación no valida el servicio remoto de mapas.

## 6. Hallazgos que siguen pendientes

Estos hallazgos se identificaron durante el análisis, pero no quedaron corregidos por los parches de dependencias:

1. **Token secreto de Mapbox en el código móvil: corregido en el código el 30 de octubre de 2026.** `src/config/mapbox.ts` solo usa `MAPBOX_PUBLIC_TOKEN` y rechaza cualquier valor que no sea `pk.`, y `RNMAPBOX_MAPS_DOWNLOAD_TOKEN` ya no llega al bundle. Falta crear el token `pk.` y, con la versión nueva instalada, revocar los `sk.` distribuidos. Los pasos están en [PUBLICACION_SEGURA.md](PUBLICACION_SEGURA.md).
2. **Token de sesión en AsyncStorage: corregido en el código el 17 de noviembre de 2026.** `secureStorage.ts` guarda el token con `expo-secure-store` (sin `requireAuthentication`, para que la sincronización en segundo plano pueda leerlo; `AFTER_FIRST_UNLOCK` en iOS) y `StorageService` delega en él, así que los dos consumidores comparten el mismo almacén. La primera lectura migra el token de las instalaciones anteriores y borra la copia en claro; cerrar sesión limpia ambos. Pruebas en `scripts/optimization/secure-storage.test.cjs`. Falta la comprobación en un teléfono con sesión abierta antes de la actualización (debe seguir conectado sin volver a iniciar sesión).
3. **JWT offline sin verificación de firma.** `authService.ts` decodifica el payload y comprueba expiración cuando falla la verificación online. Esto no equivale a autenticación criptográfica y requiere una estrategia compatible con el funcionamiento offline-first y el backend.
4. **Buffers TCP y validación de mensajes.** `CollabManager.ts` acumula texto hasta el delimitador sin un límite explícito de buffer en ese gestor. Se deben revisar tamaños, autenticación, identidad y permisos de mensajes, además de fragmentación, fotografías y reconexión, antes de cambiar el protocolo P2P.
5. **HTTP permitido en Android: corregido en el código el 30 de octubre de 2026.** `usesCleartextTraffic` queda en `false` en el manifiesto principal y solo las variantes debug permiten HTTP. Fuera de `__DEV__`, `resolveBaseUrl` rechaza una `BASE_URL` sin https. Falta la prueba de conectividad en un teléfono. Detalle en [PUBLICACION_SEGURA.md](PUBLICACION_SEGURA.md).
6. **Contraseñas de cuentas expuestas en versiones anteriores.** Los APK anteriores y el historial de git llevan hashes de contraseñas. Las versiones nuevas ya no los incluyen y la purga única los borra de los teléfonos, pero siguen en los artefactos ya distribuidos: quienes no hayan cambiado su contraseña desde entonces deben hacerlo. Es una acción de administración en el backend, pendiente de decisión.
7. **Regresión de memoria de Hermes: corrección incorporada el 18 de octubre.** Se migró a Expo 57.0.30 y React Native 0.86.3; consultar la actualización al inicio de este documento. La comprobación del comportamiento en teléfonos requiere instalar el nuevo binario.

No se ha realizado una compilación e instalación nativa como parte de esta intervención. Quedan las pruebas físicas de mapas con token público real, navegación, animaciones, SQLite, sincronización P2P, reconexión, segundo plano y actualizaciones OTA.

## 7. Mantenimiento

Para reproducir la instalación y verificar las correcciones:

```bash
npm ci
npm run test:security
npx tsc --noEmit
npx expo install --check
npm audit
```

Conservar `package-lock.json`, los parches, el manifest, el verificador y los tests en el repositorio. La instalación definitiva necesita ejecutar `postinstall`; `--ignore-scripts` evita esa aplicación automática.

Al actualizar alguna dependencia parcheada:

1. Revisar si existe una corrección oficial y si conserva la API requerida por sus consumidores.
2. Retirar o adaptar el parche y su override correspondiente.
3. Revisar el manifest y el verificador; actualizar hashes sólo después de revisar el código.
4. Repetir las pruebas, la instalación limpia y las verificaciones de Expo.
5. Validar los flujos afectados en dispositivos antes de publicar.

La documentación anterior de mitigación contiene instrucciones históricas que no describen este estado. Para estas correcciones, usar el lockfile y el procedimiento de este documento.

## 8. Limpieza realizada

Se eliminaron informes y registros temporales, reproducciones guardadas, exportaciones de validación, respaldos temporales y scripts de análisis de uso puntual. Se conservaron las correcciones y las pruebas reutilizables que permiten comprobarlas en próximas instalaciones. Este Markdown es el registro permanente solicitado de la intervención.

## Referencias de los avisos

- [braces: agotamiento de pila por anidamiento](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm).
- [image-size: bucles infinitos JXL/HEIF](https://github.com/advisories/GHSA-5p2g-fcmc-qvqq).
- [image-size: bucle infinito ICNS](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr).
- [node-forge: elementos adicionales en DigestAlgorithm](https://github.com/advisories/GHSA-86w9-cpqp-85rv).
