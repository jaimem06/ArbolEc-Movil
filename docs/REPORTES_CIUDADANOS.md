# Módulo de Reportes Ciudadanos de Incidencias en Árboles

> **Fecha:** 2026-07-27
> **Repos involucrados:** `ArbolEc-B.v1` (backend Express/Sequelize/MySQL 8) y `ArbolEc-Movil` (Expo 56 / React Native 0.85)
> **Estado:** Backend verificado end-to-end con curl + MySQL; móvil compila sin errores de TypeScript y consume los endpoints verificados.
> **Última actualización:** 2026-07-27 — incluye validaciones del formulario, manejo de teclado, botón minimalista en el escáner y la corrección del bug de `expo/fetch` en la subida multipart (§3.4).

Permite que **cualquier ciudadano, sin cuenta**, reporte problemas de un árbol registrado (enfermedades, plagas, daños físicos) adjuntando fotos. Los administradores del tenant del árbol reciben la notificación, asignan el reporte a un técnico con una prioridad, y el técnico lo gestiona desde una bandeja en la app hasta resolverlo.

---

## 1. Flujo completo

```
Ciudadano (anónimo)                    Admin                        Técnico asignado
────────────────────                   ─────                        ────────────────
Escanea QR / elige árbol en mapa
        │
POST /citizen-reports                  Push + notificación in-app
(3–5 fotos, problemas, descripción) ──▶ "Nuevo reporte ciudadano"
        │                                     │
   201 created                        PUT /:id/assign
   estado: pendiente                  {userId, prioridad} ────────▶ Push "Reporte asignado
                                      estado: asignado              (prioridad alta)"
                                                                          │
                                                                    Bandeja → detalle
                                                                    PUT /:id/status
                                                                    en_atencion → resuelto
```

Estados del reporte: `pendiente → asignado → en_atencion → resuelto`, con `descartado` disponible para el admin en cualquier estado no final. La prioridad (`baja | media | alta | urgente`) la define el admin al asignar — usa el mismo dominio de valores que `tb_arbol.prioridadAtencion`.

---

## 2. BACKEND (`ArbolEc-B.v1`)

### 2.1 Esquema de base de datos (migraciones nuevas)

**`migrations/20260726001-create-citizen-report-tables.js`** crea 3 tablas:

| Tabla | Propósito |
|---|---|
| `tb_reporte_ciudadano` | El reporte: árbol (FK), tenant desnormalizado, estado, prioridad, descripción, reportante opcional, `deviceId` + `ipAddress` (antispam), asignación (`asignadoA`, `asignadoPor`, `fechaAsignacion`), resolución (`fechaResolucion`, `notaResolucion`, `motivoDescarte`) |
| `tb_reporte_ciudadano_problema` | Unión N:M reporte ↔ `tb_tipo_categoria` (catálogo de problemas ya existente), con UNIQUE `(idReporte, idTipoCategoria)` |
| `tb_reporte_ciudadano_foto` | Fotos del problema: `filename` (key bajo `UPLOADS_ROOT`), `originalName`, `size`, `orden` |

Detalles críticos de la migración:
- Los FKs a `tb_arbol.id_a` y `tb_usuario.id_u` se declaran `CHAR(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_bin` — la collation debe coincidir con la de las tablas destino o MySQL rechaza el FK.
- Índices por patrón de consulta: `(deviceId, createdAt)` límite diario por dispositivo, `(deviceId, idArbol, createdAt)` cooldown/dedup, `(ipAddress, createdAt)` límite por IP, `(tenantId, estado)` listado admin, `(asignadoA, estado)` bandeja.

**`migrations/20260726002-alter-notifications-type-enum.js`** extiende el ENUM de `notifications.type` con `'citizen_report_new'` y `'citizen_report_assigned'` (agregar valores al final del ENUM es metadata-only en MySQL 8, no reescribe filas).

Se aplican con `npx sequelize-cli db:migrate` (dev) o `--env production`.

### 2.2 Módulo `src/apiServices/citizenReport/`

Sigue el patrón del proyecto pero **con capa `service.js`** (como pide el CLAUDE.md del backend): el controller es delgado y traduce errores tipados (`err.status` + `err.code`) al formato estándar `{error: '<slug>', message}`.

```
src/apiServices/citizenReport/
├── model.js          # CitizenReportModel (asociaciones: arbol, asignado, asignador, problemas, fotos)
├── problemModel.js   # CitizenReportProblemModel → belongsTo CategoryTypeModel (as 'tipo')
├── photoModel.js     # CitizenReportPhotoModel
├── service.js        # TODA la lógica: catálogo, antispam, creación transaccional, transiciones
├── controller.js     # export const methods = {...}; mapea errores del service a HTTP
└── routes.js         # Router + multer (memoryStorage, 5MB/archivo, máx 5, jpeg/png/webp)
```

Registro: los 3 modelos en `src/models/index.js`; el router montado como `/citizen-reports` en `src/routes/index.routes.js`. **Deliberadamente NO se agregaron las tablas a `syncVersionHooks.js`** — así no disparan el push broadcast de "catálogo actualizado" a todos los usuarios.

### 2.3 Endpoints (prefijo real: `/app2/citizen-reports`)

| Método y ruta | Auth | Descripción |
|---|---|---|
| `GET /problem-catalog` | Pública | Catálogo ciudadano agrupado por categoría |
| `POST /` | Pública + antispam | Crear reporte (multipart: campos + 3–5 fotos) |
| `GET /` | Admin | Listado con filtros `estado` (CSV), `tenantId`, `idArbol`, `asignadoA`, `desde/hasta` + paginación `{data, pagination}` |
| `GET /my-assigned` | JWT | Bandeja del asignado, orden `FIELD(prioridad, urgente→baja)` + `createdAt ASC` |
| `GET /:id` | Admin **o** asignado | Detalle completo con fotos (URLs + variantes md/th/mb) |
| `PUT /:id/assign` | Admin | Body `{userId, prioridad}` → estado `asignado` + notificación al asignado |
| `PUT /:id/status` | Asignado o admin | Body `{estado: en_atencion\|resuelto, notaResolucion?}` con transiciones validadas |
| `PUT /:id/discard` | Admin | Body `{motivo?}` → estado `descartado` |

**Catálogo ciudadano** — subconjunto de `tb_tipo_categoria`: categorías **2** (Presencia de enfermedades), **4** (Presencia de plagas) y **6** (Problemas físicos), solo tipos booleanos (`enum IS NULL`), excluyendo los tipos "Otros" (ids 86/88/90 — el texto libre del ciudadano va en `descripcion` del reporte). La categoría 7 (Riesgos) se excluyó a propósito: sus tipos llevan una escala técnica Alto/Medio/Bajo que el ciudadano no evalúa; un riesgo se reporta por texto libre.

**Contrato del `POST /` (multipart/form-data):**

| Campo | Tipo | Regla |
|---|---|---|
| `treeId` | UUID | requerido; el árbol debe existir, estar `habilitado` y no expirado |
| `deviceId` | UUID | requerido (generado y persistido por la app) |
| `problemas` | JSON string, ej. `"[22,57]"` | opcional; validado contra el catálogo ciudadano |
| `descripcion` | string ≤1000 | opcional |
| `nombreReportante` / `contactoReportante` | string ≤100 | opcionales (reporte anónimo) |
| `photos` | 3–5 archivos ≤5MB (jpeg/png/webp) | **obligatorio** |

Regla cruzada: al menos un problema seleccionado **o** descripción no vacía.

Códigos de error: `400` validación / `photosRequired` / `invalidPhotos` / `invalidProblemTypes` / `invalidImage` · `404` `treeNotFound` / `treeNotAvailable` · `409` `duplicateOpenReport` · `429` `treeCooldown` / `deviceRateLimitExceeded` / `ipRateLimitExceeded` · `201` `{action:'created', report:{id, estado, createdAt}}`.

### 2.4 Antispam (sin dependencias nuevas)

Se implementó con COUNTs sobre la propia tabla (no `express-rate-limit`), en orden del más específico al más general:

1. **Dedup**: mismo `deviceId` + mismo árbol con reporte abierto (`pendiente|asignado|en_atencion`) → `409`.
2. **Cooldown**: mismo `deviceId` + mismo árbol en 24h (aunque ya se haya resuelto) → `429`.
3. **Límite por dispositivo**: máx. **5 reportes/24h** por `deviceId` → `429`.
4. **Límite por IP**: máx. **20 reportes/24h** por `ipAddress` → `429` (más alto porque varias personas comparten NAT/WiFi público).

Constantes exportadas en `service.js`: `MIN_PHOTOS=3`, `MAX_PHOTOS=5`, `MAX_REPORTS_PER_DAY_PER_DEVICE=5`, `MAX_REPORTS_PER_DAY_PER_IP=20`, `TREE_COOLDOWN_HOURS=24`.

⚠️ **Cambio asociado en `src/app.js`**: `app.set('trust proxy', 'loopback')`. Sin esto, detrás del nginx de producción `req.ip` sería siempre `127.0.0.1` y el límite por IP bloquearía a todos los ciudadanos entre sí.

### 2.5 Creación transaccional de reporte + fotos

Orden exacto en `service.createReport`:

1. Validar conteo de fotos (3–5) → el árbol (existe/habilitado/no expirado) → los problemas contra el catálogo → antispam.
2. **Sharp en memoria (fail-fast)**: se procesan TODAS las fotos antes de tocar disco o BD (original 1920px WebP q70 + variantes `md` 800 / `th` 200 / `mb` 640, reutilizando `VARIANT_SPECS` de `treePhotoStorageService.js`). Imagen corrupta → `400 invalidImage` sin efectos secundarios.
3. Transacción Sequelize: crear reporte → bulkCreate de problemas → escribir archivos en `UPLOADS_ROOT/citizen-reports/{treeId}/{id_rc}/{orden}_{timestamp}.webp` → crear filas de fotos → commit.
4. En error: rollback + `fs.unlink` de todo archivo escrito. **Nunca queda un reporte sin sus 3+ fotos.**
5. **Post-commit, fire-and-forget**: notificaciones (el 201 no espera a Expo).

Las fotos se sirven por el estático `/uploads` existente (público, igual que las fotos de árboles).

### 2.6 Notificaciones — `src/services/reportNotificationService.js` (nuevo)

Servicio **dirigido** (el `catalogNotificationService` existente es broadcast a todos, no servía):

- `notifyNewCitizenReport(report, tree)`: destinatarios = usuarios con rol `administrador` asignados al tenant del árbol en `tb_usuario_tenant` (habilitados); **fallback a todos los admins** si el tenant no tiene o el árbol no tiene tenant. Crea filas in-app (`type: 'citizen_report_new'`, `referenceId: id_rc`) + push Expo por chunks.
- `notifyReportAssigned(report)`: un destinatario (el asignado), `type: 'citizen_report_assigned'`, título con la prioridad.
- Los mensajes push llevan `channelId: 'citizen-reports'` (canal Android de importancia alta) y `data` para que la app navegue: `{type: 'citizen_report_assigned', reportId, screen: 'AssignedReports'}`.
- Todo envuelto en try/catch con `consola.warn` — un fallo de notificación jamás rompe el request.

### 2.7 Otros cambios de backend

| Archivo | Cambio |
|---|---|
| `src/apiServices/notification/model.js` | ENUM `type` + 2 valores nuevos |
| `src/apiServices/userTenant/controller.js` | `GET /user-tenants?tenantId=N` — filtro para que el admin liste los usuarios asignables del tenant |
| `src/middleware/validators/citizenReport.validator.js` | express-validator para create/assign/status/discard; `problemas` llega como JSON string por el multipart y se parsea con un **centinela** para que un JSON malformado dé 400 explícito (no se pierda en silencio) |

### 2.8 Verificación ejecutada (backend)

Suite curl completa contra la BD Docker: creación válida (201, 12 archivos = 3 originales + 9 variantes, 5 admins notificados), duplicado → 409, cooldown → 429, límite por device → 429, 2 fotos → 400, 6 fotos → 400 (multer), árbol inexistente → 404, tipo técnico → 400, sin token → 401, no-admin → 403, tercero en detalle/status → 403, transición inválida → 409, foto servida como `image/webp`, asignación → notificación `citizen_report_assigned` en BD. Durante la verificación se corrigieron dos hallazgos: paginación con joins `hasMany` (refactor a carga batch en dos fases) y exposición de `deviceId`/`ipAddress` en respuestas de mutación (serializer `toPublicReport`).

---

## 3. FRONTEND MÓVIL (`ArbolEc-Movil`)

### 3.1 Módulo nuevo `src/modules/citizenReport/`

```
src/modules/citizenReport/
├── data/
│   └── citizenReportService.ts      # Cliente API + deviceId + mapeo de errores amigables
└── presentation/
    ├── components/
    │   └── reportUi.ts              # Colores/labels de prioridad y estado, formato de fecha
    └── screens/
        ├── CitizenReportScreen.tsx        # Formulario ciudadano (público)
        ├── AssignedReportsScreen.tsx      # Bandeja post-login (con drawer)
        └── AssignedReportDetailScreen.tsx # Detalle + acciones + asignación admin
```

**`citizenReportService.ts`:**
- `getDeviceId()`: UUID generado con `expo-crypto` en el primer uso y persistido en AsyncStorage (`citizen_report_device_id`) — es la clave del antispam.
- `submitCitizenReport()`: arma el `FormData` (campos + fotos con MIME por extensión) y lo envía con el helper `postMultipart` (XHR, ver §3.5). Timeout de 60 s.
- `getFriendlyReportError()`: traduce los slugs del backend (`duplicateOpenReport`, `treeCooldown`, `deviceRateLimitExceeded`, etc.) a mensajes en español para el usuario.
- Logs de diagnóstico bajo `[CitizenReport]` (solo en `__DEV__`): URL, campos, y por cada foto su URI, MIME y si el archivo existe con su tamaño (verificado con `expo-file-system`).
- Resto: `fetchProblemCatalog`, `fetchMyAssignedReports`, `fetchReportsByEstado` (admin), `fetchReportDetail`, `assignReport`, `updateReportStatus`, `fetchTenantUsers` (deduplicados por `userId`).

**`CitizenReportScreen`** (registrada en el **stack raíz**, accesible sin login):
- Recibe `{treeId, treeCode?, specieName?, treeLat?, treeLng?}`.
- Catálogo de problemas como chips agrupados por categoría (con reintento si falla la carga).
- Fotos 3–5 con `expo-image-picker` (cámara o galería, `quality: 0.5`), miniaturas con botón de eliminar.
- **Validación de ubicación**: con `expo-location` mide la distancia haversine del usuario al árbol y muestra *"Estás a ~X m del árbol"*; si supera **200 m** advierte *"Verifica que sea el correcto"* (informativo, no bloquea — el GPS urbano es impreciso).
- Éxito → `SuccessAlert` + volver; error → mensaje amigable del servicio.

**Validaciones de entrada del formulario:**

| Campo | Regla |
|---|---|
| Nombre | Solo letras (con tildes/ñ), espacios, apóstrofo y guion. Los dígitos y símbolos se descartan **al escribir**; máx. 60 caracteres |
| Contacto | Si contiene `@` se valida como correo; si no, como teléfono ecuatoriano (`0` + 8-9 dígitos, o `+593…`). Borde rojo + mensaje inline y envío bloqueado mientras sea inválido |
| Descripción | Máx. **100 palabras** (contador en vivo que se pone ámbar al llegar al tope; el texto se recorta solo) y 1000 caracteres, alineado con el límite del backend. Obligatoria si no se marcó ningún problema (mín. 10 caracteres) |

**Manejo del teclado**: `ScrollView` con `ref` + `scrollToEnd` en el `onFocus` de los campos del final, envuelto en `KeyboardAvoidingView` y con padding inferior amplio. Se descartó `KeyboardAwareScrollView` de `react-native-keyboard-controller` porque corre sobre worklets de reanimated y en las versiones instaladas lanzaba `Tried to synchronously call a non-worklet function 'addListener' on the UI thread`.

**`AssignedReportsScreen`** (drawer, requiere sesión):
- Pestañas: **Asignados a mí** (`estado=asignado,en_atencion`, ya ordenados por prioridad desde el backend), **Resueltos**, y — solo si el token tiene rol admin (`isAdmin` de `authService`) — **Por asignar** (`GET /citizen-reports?estado=pendiente`).
- Cards con thumbnail de la primera foto, código del árbol, badge de prioridad coloreado (urgente rojo → baja verde), estado y fecha. Pull-to-refresh + recarga con `useFocusEffect`.

**`AssignedReportDetailScreen`:**
- Fotos en carrusel horizontal (variante `md`), problemas señalados, descripción y datos del ciudadano, "Ver en mapa" (navega al mapa con `targetId`).
- **Asignación (admin, reporte pendiente)**: modal selector de usuario (consume `GET /user-tenants?tenantId=` — el tenant sale del reporte o del token) + chips de prioridad + botón Asignar.
- **Gestión (asignado o admin)**: "Iniciar atención" (`asignado → en_atencion`) y "Marcar resuelto" con modal de nota de resolución. La identidad del asignado se compara decodificando el JWT (`decodeJWT(token).user.id`).

### 3.2 Puntos de entrada al reporte (3 caminos)

1. **QR escaneado** — `QRInfoScreen.tsx` **refactorizada**: se eliminó por completo el modal viejo que era un stub (tipos hardcodeados `ISSUE_TYPES`, botón de foto sin `onPress`, `handleSubmitReport` que no llamaba a ningún endpoint y mostraba una **confirmación falsa** al ciudadano). El botón "Reportar Incidencia" ahora navega a `CitizenReport` con id/código/especie/coordenadas del árbol.
2. **Árbol sin QR** — botón discreto **"Reportar"** en la esquina superior derecha de `QRScannerScreen.tsx` (píldora translúcida sobre la cámara, deliberadamente minimalista para no competir con el escaneo). Navega al mapa público con `selectForReport: true`; el mapa muestra la pista *"Toca el árbol que quieres reportar…"*.
3. **Desde el mapa** — `TreeDetailBottomSheet.tsx` ganó la prop opcional `onReport`; el botón "Ver más" del footer (que estaba muerto, sin `onPress`) se reemplazó por **"Reportar"**. `MapScreen.tsx` implementa el handler que navega a `CitizenReport` con los datos del árbol seleccionado.

Además, **`qrService.ts`** ganó `resolveTreeCodeRemote()`: si el código escaneado no está en la SQLite local (ciudadano anónimo sin sync, o árbol recién registrado), `processQRCode` ahora hace fallback a `GET /tree/resolve/:codigo` del backend. Antes ese caso moría con *"no corresponde a ningún árbol en los datos locales"* sin consultar el servidor.

### 3.3 Notificaciones push

**`NotificationService.ts`:**
- Canal Android nuevo **`citizen-reports`** con `AndroidImportance.HIGH` (las asignaciones pueden ser urgentes), junto al canal `catalog-updates` existente.
- `setupNotificationHandlers()` ahora registra **tres** mecanismos: el listener de recepción existente (catálogo), un `addNotificationResponseReceivedListener` (tap con la app abierta/en background) y `getLastNotificationResponseAsync()` (arranque en frío desde la notificación). Al tocar una notificación de tipo `citizen_report_*` navega vía `navigationRef` a `AppDrawer → AssignedReports` (o a Login si no hay sesión), con reintentos cortos si el NavigationContainer aún no está listo.

**`App.tsx` — corrección de un bug de arranque**: la configuración previa hacía `await registerForPushNotifications()` **antes** de `setIsDbReady(true)`; si `getExpoPushTokenAsync` lanzaba (Expo Go sin FCM, sin red), la promesa de `init()` rechazaba y **la app quedaba colgada en el splash para siempre**, además de pedir permiso de notificaciones a usuarios anónimos recién instalados. Ahora: los handlers se configuran primero, la app se marca lista, y el registro del token corre después, sin `await`, con `.catch`, y **solo si hay sesión guardada** (LoginScreen ya lo registra al iniciar sesión).

### 3.4 ⚠️ Subida multipart: NO usar `fetch` (bug de `expo/fetch`)

Este es el escollo técnico más importante del módulo y costó tres intentos localizarlo.

**Síntoma**: al enviar el reporte, `Network request failed` / `Unsupported FormDataPart implementation`, fallando en ~34 ms (sin llegar a abrir la conexión). Las fotos existían y el backend aceptaba el mismo multipart por curl sin problema.

**Causa**: Expo, en su runtime WinterCG ([`expo/src/winter/runtime.native.ts:53`](../node_modules/expo/src/winter/runtime.native.ts)), **reemplaza el `fetch` global** por `expo/fetch` salvo que se defina `EXPO_PUBLIC_USE_RN_FETCH=1`. El serializador de FormData de Expo (`expo/src/winter/fetch/convertFormData.ts:77`) solo admite `string`, `Blob` o `File`, y **rechaza el descriptor propietario de archivo por URI de React Native** (`{uri, type, name}`) — que es justamente lo que devuelve `expo-image-picker` y lo que usa toda la app para subir fotos.

**Solución aplicada**: el helper `postMultipart` de `citizenReportService.ts` usa **`XMLHttpRequest`** en lugar de `fetch`. XHR es la capa nativa sobre la que RN construye su propio fetch: sube archivos locales por URI sin cargarlos en memoria JS y genera el boundary automáticamente (por eso **no** se fija `Content-Type` a mano).

> **Regla para el futuro**: cualquier subida de archivos por URI en esta app debe ir por XHR, no por `fetch`. Si algún día se pasa todo a `fetch`, hay que definir `EXPO_PUBLIC_USE_RN_FETCH=1` en el `.env`.

**Deuda conocida**: [`registerService.registerTreePhotos`](../src/modules/drawer/presentation/screens/RegisterTree/data/registerService.ts) (subida de fotos del inventario) sigue usando `fetch` global con el mismo patrón, por lo que **está afectado por el mismo bug**. Pendiente de migrar al helper XHR.

### 3.5 Configuración FCM / expo.dev (validada)

- `google-services.json` en la raíz con `package_name: ec.arbolec.app` ✓ (coincide con `android.package`).
- `app.json` → `android.googleServicesFile: "./google-services.json"` ✓.
- `getExpoPushTokenAsync({ projectId })` con el projectId de EAS (`Constants.expoConfig.extra.eas.projectId`) ✓.
- Pendiente del lado de la consola: subir la **clave de servicio FCM V1** en expo.dev → proyecto → Credentials → Android (o vía `eas credentials`); para iOS, la APNs key.
- **El push NO funciona en Expo Go** — requiere development build (`npx expo run:android`) o build de EAS.

### 3.6 Archivos del móvil: creados vs modificados

**Creados:**
| Archivo | Qué es |
|---|---|
| `src/modules/citizenReport/data/citizenReportService.ts` | Cliente API del módulo + deviceId |
| `src/modules/citizenReport/presentation/screens/CitizenReportScreen.tsx` | Formulario ciudadano |
| `src/modules/citizenReport/presentation/screens/AssignedReportsScreen.tsx` | Bandeja con pestañas |
| `src/modules/citizenReport/presentation/screens/AssignedReportDetailScreen.tsx` | Detalle + asignación + estados |
| `src/modules/citizenReport/presentation/components/reportUi.ts` | Constantes de UI compartidas |

**Modificados:**
| Archivo | Cambio |
|---|---|
| `src/config/apiConfig.ts` | Grupos `CITIZEN_REPORTS`, `USER_TENANTS` y `TREE.RESOLVE` |
| `src/navigation/AppNavigator.tsx` | Ruta raíz `CitizenReport` + param `selectForReport` del mapa |
| `src/navigation/DrawerNavigator.tsx` | Rutas `AssignedReports` (con drawer) y `AssignedReportDetail` |
| `src/modules/drawer/presentation/components/Drawer.tsx` | Ítem de menú "Reportes Ciudadanos" |
| `src/modules/qr-infoTree/presentation/screens/QRInfoScreen.tsx` | Eliminado el modal stub; botón navega al formulario real |
| `src/modules/qr/presentation/screens/QRScannerScreen.tsx` | Botón "Reportar" (superior derecho) para árbol sin QR + mensaje de error actualizado |
| `src/modules/qr/data/qrService.ts` | Fallback de resolución contra el backend |
| `src/components/TreeDetailBottomSheet/TreeDetailBottomSheet.tsx` | Prop `onReport`; botón "Reportar" reemplaza al "Ver más" muerto |
| `src/modules/map/presentation/screens/MapScreen.tsx` | Handler de reporte + pista de selección |
| `src/services/NotificationService.ts` | Canal `citizen-reports`, tap-to-navigate, cold start |
| `App.tsx` | Registro de push no bloqueante y condicionado a sesión |
| `app.json` / `google-services.json` | Configuración FCM (aportada por el equipo, validada) |

---

## 4. Decisiones de diseño y por qué

| Decisión | Razón |
|---|---|
| Reporte **sin cuenta** con contacto opcional | La fricción de registro + aprobación de cuenta mataría la participación ciudadana |
| Antispam por `deviceId` + IP con queries a la propia tabla | Sin dependencias nuevas; funciona multi-instancia; el UUID de dispositivo persiste entre sesiones |
| POST multipart **atómico** (campos + fotos en un solo request) | El invariante "mínimo 3 fotos" nunca se viola; no hay reportes huérfanos ni carreras entre crear y subir |
| Rollback total con limpieza de archivos | Si falla la foto 4, no queda ni reporte ni fotos parciales en disco |
| Notificación a **admins del tenant** con fallback a todos | Escala multi-tenant sin ruido cruzado entre cantones |
| Prioridad en el reporte (no en el árbol) | `tb_arbol.prioridadAtencion` es del inventario técnico; el reporte tiene su propio ciclo de vida |
| Distancia GPS **informativa, no bloqueante** | El GPS urbano puede errar >50 m; bloquear generaría falsos rechazos |
| Descripción limitada a **100 palabras** | Suficiente para detallar el problema con claridad; evita textos inmanejables en la bandeja del técnico |
| Validación de contacto en un solo campo | El backend guarda `contactoReportante` como un único campo; separar teléfono y correo añadiría fricción sin ganancia |
| Subida multipart por **XHR y no `fetch`** | `expo/fetch` no soporta archivos por URI (§3.4) |
| Riesgo residual aceptado: carrera en el dedup | MySQL no soporta índices únicos parciales; dos POST simultáneos idénticos crearían 2 reportes y el admin descarta uno |

## 5. Cómo probar

1. **Backend**: contenedor `arbolec-mysql` arriba + `npm run dev` (migraciones ya aplicadas con `npx sequelize-cli db:migrate`).
2. **App**: `npm run android:dev`. El `BASE_URL` del `.env` debe ser **`http://`** (el backend local no tiene TLS; con `https://` falla con `SSLException: Unable to parse TLS packet header`). Tras cambiar el `.env` hay que reiniciar Metro con `-c`, porque `react-native-dotenv` incrusta las variables en el bundle. Push real solo en development build / EAS, no en Expo Go.
3. **Flujo ciudadano**: pestaña Escanear QR → escanear un árbol (o botón "Reportar" → mapa → tocar árbol → Reportar) → llenar formulario con 3 fotos → enviar. En consola deben verse los logs `[CitizenReport]` terminando en `✔ respuesta HTTP 201`. Repetir el envío para ver el 409 amigable.
4. **Validaciones**: escribir dígitos en el nombre (deben descartarse), un correo o teléfono mal formado (borde rojo + mensaje, envío bloqueado) y pasar de 100 palabras en la descripción (contador ámbar y recorte).
5. **Flujo admin**: login como admin → menú "Reportes Ciudadanos" → pestaña "Por asignar" → abrir el reporte → elegir usuario + prioridad → Asignar.
6. **Flujo técnico**: login como el usuario asignado (recibe el push) → bandeja ordenada por prioridad → Iniciar atención → Marcar resuelto con nota.
