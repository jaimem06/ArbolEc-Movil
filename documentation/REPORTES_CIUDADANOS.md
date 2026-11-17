# Reportes ciudadanos

> Actualizado el 19 de octubre de 2026. Backend: `ArbolEc-B.v1`, commit `b9e233f` (módulo
> `src/apiServices/citizenReport`). Reemplaza al borrador de `origin/develop` (`eee3385`,
> `docs/REPORTES_CIUDADANOS.md`), del que se portó el módulo con los cambios indicados abajo.
>
> **Estado:** `npm test` en verde (incluye `scripts/optimization/citizen-report.test.cjs`). Falta la
> verificación en dispositivo físico y, para el push, la clave FCM V1 y un build nativo nuevo.

Un ciudadano **sin cuenta** reporta un problema de un árbol registrado (problemas del catálogo,
descripción, contacto opcional y 3–5 fotos). Los administradores del tenant del árbol reciben un push,
asignan el reporte a un técnico con una prioridad y el técnico lo atiende desde la app.

```
Ciudadano (sin sesión)            Admin del tenant                  Técnico asignado
QR / mapa público
POST /citizen-reports  ───────▶   push "citizen_report_new"
201 · estado pendiente            PUT /:id/assign {userId,prioridad} ─▶ push "citizen_report_assigned"
                                  (reasignar = misma llamada)          PUT /:id/status en_atencion
                                  PUT /:id/discard {motivo}            PUT /:id/status resuelto {nota}
```

Estados: `pendiente → asignado → en_atencion → resuelto`, y `descartado` (admin) desde cualquier
estado abierto. Asignar es válido en cualquier estado abierto y **siempre** deja el reporte en
`asignado` y vuelve a notificar (la app lo advierte al reasignar).

## Contrato del backend

Base `API_CONFIG.CITIZEN_REPORTS` (`${BASE_URL}/citizen-reports`; `BASE_URL` ya incluye `/app2`).

| Endpoint | Acceso | Uso en la app |
|---|---|---|
| `GET /problem-catalog` | público | Chips del formulario (`{catalog:[{idCategoria, categoria, tipos:[{id, descripcion}]}]}`) |
| `POST /` multipart | público + antispam | Envío del reporte |
| `GET /my-assigned?estado=&page=&limit=` | sesión | Pestaña "Asignados a mí" y "Cerrados" (técnico); de **todos** los tenants |
| `GET /?estado=&tenantId=&page=&limit=` | admin | Pestañas "Por asignar", "En curso" y "Cerrados" del tenant activo |
| `GET /:id` | admin o asignado | Detalle (403 `notAssignee` a terceros) |
| `PUT /:id/status` | asignado o admin | `{estado: en_atencion\|resuelto, notaResolucion ≤2000}` |
| `PUT /:id/assign` | admin | `{userId, prioridad: baja\|media\|alta\|urgente}` |
| `PUT /:id/discard` | admin | `{motivo ≤255}` |
| `GET /user-tenants?tenantId=N` | admin | Responsables asignables (la app deduplica por `userId`) |
| `GET /tree/resolve/:identifier` | público | Respaldo del QR; un **409** también trae `found: true` y `tree` |
| `PATCH /app-user/push-token` | sesión | Registro del token Expo (`API_CONFIG.SYNC.PUSH_TOKEN`) |

`POST /` (multipart): `treeId` (UUID `id_a`), `deviceId` (UUID), `problemas` (**JSON string**, p. ej.
`"[22,57]"`, ≤20), `descripcion` ≤1000, `nombreReportante` y `contactoReportante` ≤100, `photos` 3–5
(jpeg/png/webp, ≤5 MB c/u). Exige al menos un problema **o** una descripción. Respuesta 201
`{action:'created', report:{id, estado, createdAt}}`.

Antispam del backend: reporte abierto del mismo dispositivo y árbol → 409 `duplicateOpenReport`;
mismo dispositivo y árbol en 24 h → 429 `treeCooldown`; 5 por día por dispositivo → 429
`deviceRateLimitExceeded`; 20 por día por IP → 429 `ipRateLimitExceeded`.

Errores: validación 400 `{validation:false, errors:[{msg}]}`; servicio `{error, message}`
(`photosRequired`, `invalidPhotos`, `invalidImage`, `invalidProblemTypes`, `treeNotFound`,
`treeNotAvailable`, `notAssignee`, `invalidTransition`, `reportClosed`, `userNotFound`, `notFound`);
token vencido 403 `{auth:false}`; no admin 403 `{isAdmin:false}`. `mapReportError`
(`domain/reportRules.ts`) los traduce a español y los clasifica (`offline`, `retryable`, `terminal`,
`refresh`, `session`, `forbidden`).

Push (`reportNotificationService.js`): canal `citizen-reports`; `data` =
`{type:'citizen_report_new', reportId, treeId}` para admins y
`{type:'citizen_report_assigned', reportId, screen:'AssignedReports'}` para el asignado.

Las URLs de fotos se arman con el `API_BASE_URL` del backend (en desarrollo `http://localhost:4000`,
que en el teléfono es el propio teléfono): la app reemplaza solo el origen con el de su `BASE_URL`
(`rebaseToApiHost`).

## Módulo en la app

```
src/modules/citizenReport/
├── domain/reportRules.ts        # Puro (probado en Node): estados, transiciones, permisos,
│                                #   validación del formulario, mapeo de errores, historial local
├── data/citizenReportService.ts # Cliente de la API, preparación de fotos, historial de envíos
└── presentation/
    ├── components/              # reportUi (paleta clara, colores de estado/prioridad, fechas),
    │                            #   ReportCard (+ badges), ReportActionSheets (nota, motivo, asignar)
    ├── hooks/useReportSession.ts # Rol, usuario y tenant del JWT; salida por sesión vencida
    └── screens/                 # CitizenReportScreen (público), AssignedReportsScreen,
                                 #   AssignedReportDetailScreen (+ *.styles.ts)
```

Infraestructura compartida: `src/utils/multipartUpload.ts` (`postMultipart`, ver abajo),
`src/utils/deviceId.ts`, `src/store/slices/citizenReportBadgeSlice.ts` (badge del menú),
`TREE.RESOLVE`, `CITIZEN_REPORTS` y `USER_TENANTS` en `apiConfig.ts`, `getUserIdFromRawToken` en
`authService.ts`.

### Subida multipart: XHR, no `fetch`

Expo reemplaza el `fetch` global por `expo/fetch` (`node_modules/expo/src/winter/runtime.native.ts`)
salvo con `EXPO_PUBLIC_USE_RN_FETCH=1`, y su serializador de FormData
(`expo/src/winter/fetch/convertFormData.ts`) rechaza el descriptor de archivo por URI de RN
(`{uri, name, type}`) con `Unsupported FormDataPart implementation`. Toda subida de archivos va por
`postMultipart` (XMLHttpRequest, sin `Content-Type` manual: RN pone el boundary). Resuelve con
cualquier respuesta HTTP y rechaza con `ApiError(0)` reintentable ante red o timeout.
`registerService.registerTreePhotos` (fotos del inventario) también se migró: la red o el timeout
ahora se reportan como `PendingPhotoUploadError` con `status: 0` (reintentable), timeout de 5 min.

### Formulario ciudadano (`CitizenReport`, stack raíz, sin sesión)

Parámetros: `{treeId, treeCode?, specieName?, treeLat?, treeLng?}`.

- Requiere conexión (decisión de diseño: sin cola offline). Sin red avisa y conserva el formulario.
- Catálogo en chips por categoría (caché en memoria de 15 min, reintento si falla). Si el backend
  responde `invalidProblemTypes`, se recarga el catálogo y se descartan las selecciones que ya no existen.
- Fotos con `services/treePhotoPicker.ts` (owner `citizenReport`, para que la recuperación de fotos
  tras recrear la Activity no las entregue a Registrar árbol, y viceversa) y `photoProcessingService`.
  Antes de enviar, `ensureUploadablePhoto` comprueba que cada archivo exista, y recodifica a JPEG lo
  que no sea jpg/png/webp o pese más de ~4,5 MB (nunca agranda la imagen). Nombres `reporte_n.<ext>`.
  `prepareTreePhoto` ahora solo omite el procesamiento si la extensión es jpg/png/webp (un HEIC
  pequeño se recodifica; beneficia también al inventario).
- Validación (`validateCitizenForm`): al menos un problema o descripción ≥10 caracteres; descripción
  ≤1000; nombre solo letras (se filtra al escribir, ≤100); contacto opcional, correo o teléfono de 7 a
  15 dígitos; 3–5 fotos. Los errores se muestran en línea tras el primer intento y la vista se desplaza
  a la sección con el primer error.
- Antes de subir: historial local de envíos (AsyncStorage `@arbolec:citizenReport:sentHistory`) que
  bloquea el mismo árbol durante 24 h y más de 5 reportes por día, para no subir hasta 25 MB y recibir
  un 409/429. El servidor sigue siendo la autoridad.
- Si un envío termina por red o timeout (resultado incierto) y el reintento recibe
  `duplicateOpenReport`, se informa "ya había llegado" en vez de un error.
- Distancia al árbol: solo si llegan coordenadas (desde el mapa) y el permiso de ubicación **ya** está
  concedido (no lo pide); aviso informativo a más de 200 m.
- Salir con datos sin enviar pide confirmación; durante el envío no se puede salir. Botón con progreso
  de subida y bloqueo de doble toque. Éxito: número de reporte y vuelta a la pantalla anterior.
- `deviceId` (`citizen_report_device_id`) **no** está en `StorageService.clearAll()`: sobrevive al
  logout para que el antispam por dispositivo funcione.

### Puntos de entrada

- `QRInfoScreen`: se eliminó el formulario falso (tipos fijos, foto sin acción, éxito simulado). El
  botón "Reportar un problema" abre el formulario; se oculta en modo prueba, para ids que no sean UUID
  y cuando se abre desde la bandeja (`hideReport`).
- `TreeDetailBottomSheet`: prop `onReport`; el botón muerto "Ver más" se reemplazó por "Reportar"
  (solo si llega `onReport`; navega después de cerrar el Modal).
- `MapScreen` (mapa público): pasa `onReport` salvo en modo prueba o para árboles con `eventId`, con
  las coordenadas de `publicLocations`. Con `selectForReport` muestra el aviso "Toca en el mapa el
  árbol que quieres reportar".
- `QRScannerScreen`: acceso "¿El QR no se lee? Reportar desde el mapa". `qrService.processQRCode`
  busca primero en `tb_arbol` y, si no está, consulta `GET /tree/resolve/:code` (acepta 200 y 409
  con `found`).

- Escáner (17-nov-2026): al leer un QR ya no abre la ficha `QRInfo`; valida el árbol con
  `fetchTreeDetailById`, navega a la pestaña Mapa con `targetId` y `centerLat`/`centerLng`, y el mapa
  centra la cámara en el árbol y abre su tarjeta inferior. `QRInfo` sigue en uso desde la bandeja de
  reportes (`hideReport`).
- `QRInfoScreen` (17-nov-2026): ficha rediseñada (identidad, métricas, ubicación y salud en bloques
  separados) con el carbono real: `GET /feature/:id` entrega la biomasa válida en
  `properties.carbon.value` (kg/árbol) y el espejo la tiene en `tb_arbol.biomasaCalculada`;
  `utils/carbonEstimate.ts` aplica el factor IPCC del backend (carbono = biomasa × 0,47) y
  `fetchTreeDetailById` ya no devuelve "Sin estimar" fijo. Botón **Ver detalle completo**: con sesión
  abre `AppDrawer › TreeList` con `focusTreeId`/`focusCode` (búsqueda por código y tarjeta desplegada);
  sin sesión guarda la intención con `setPendingNavigationIntent` y abre el Login, que la consume igual
  que las de push. Oculto en modo prueba.

- **Etiqueta QR** (`components/TreeQrLabel`): la ficha por QR y la tarjeta del mapa tienen "Generar
  etiqueta QR". El backend no genera imágenes de QR: la etiqueta física codifica la URL pública del
  árbol, `https://<host de BASE_URL>/<primer prefijo de QR_URL_PREFIXES>/<código>` (lo mismo que lee
  `extractTreeCodeFromUrl`). `TreeQrLabel` pinta nombre común, científico, QR (`react-native-qrcode-svg`)
  y código sobre `assets/plantilla_qr.png` (825 × 1150) en porcentajes medidos de la plantilla; el modal
  se monta solo al pulsar y "Compartir PNG" captura la vista a 2× con `react-native-view-shot` y la
  entrega con `expo-sharing`.

### Bandeja y detalle (Drawer, con sesión)

- Menú "Reportes Ciudadanos" (no en modo prueba; requiere tenant activo como el resto). Badge =
  asignados abiertos + pendientes del tenant si es admin; se pide con red después de los contadores
  locales, con TTL de 60 s, y un fallo conserva el último valor.
- `AssignedReports` (`initialTab?`): técnico → "Asignados a mí" (`asignado,en_atencion`, ordenados
  por prioridad en el backend) y "Cerrados"; admin → además "Por asignar" (`pendiente`) y "En curso"
  del tenant activo, y "Cerrados" del tenant. Paginación de 20 con unión sin duplicados, refresco al
  volver del detalle, estados de carga/vacío/sin conexión/error. Los reportes asignados de otro
  cantón se marcan con el nombre del tenant (`fetchMyTenants`).
- `AssignedReportDetail` (`{reportId}`): fotos (`md`, visor a pantalla completa), problemas por
  categoría, descripción, ciudadano (toque para llamar o escribir), seguimiento y "Ver árbol"
  (`fetchTreeDetailById` → `QRInfo`). Acciones según `getReportActions`: Iniciar atención, Marcar
  resuelto (nota opcional), Asignar/Reasignar (responsable del tenant del reporte + prioridad) y
  Descartar (motivo opcional). Tras cada acción se recarga y se actualiza el badge; un 409 de estado
  recarga el detalle y un 403 `auth:false` lleva al login.

### Notificaciones push (`services/NotificationService.ts`)

- `setupNotificationHandlers()` se instala una vez en `App.tsx`, antes de montar la navegación.
- Canales Android `catalog-updates` y `citizen-reports` (alta), creados **antes** de pedir el permiso
  (Android 13+ no muestra el diálogo sin canales).
- Token con `getExpoPushTokenAsync({ projectId })` (`extra.eas.projectId`), una vez por sesión, tras el
  login y en el auto-login del Splash; nunca en modo prueba.
- Toque: con la app abierta navega a `AppDrawer › AssignedReportDetail` (`initial: false`, Inicio queda
  debajo). En arranque en frío (`getLastNotificationResponse` + `clear…`) la intención queda pendiente
  y el Splash la consume al entrar al Drawer. Sin sesión abre el Login y la consume el Login.
- En primer plano, un push `citizen_report_*` sin sesión no se muestra y, con sesión, refresca el badge.

## Configuración y despliegue

1. **Backend primero:** desplegar `b9e233f` con sus migraciones
   (`20260726001-create-citizen-report-tables.js`, `20260726002-alter-notifications-type-enum.js`)
   antes de distribuir la app. Correr `db:migrate` **antes** de arrancar la versión nueva: el servidor
   hace `sequelize.sync({ alter: false })` al iniciar, que crea las tablas del reporte desde los
   modelos (sin los índices del antispam, sin las FK ni el UNIQUE de problemas) pero no modifica
   `notifications`. Resultado: la `20260726001` luego falla porque las tablas ya existen, y cada
   notificación falla con `Data truncated for column 'type'` porque el ENUM sigue siendo
   `('event_ended')`. Pasó en la base local el 2026-10-19.
2. **JS (fases sin push):** funciona por OTA o reiniciando Metro sobre el dev client actual.
3. **Push:** `google-services.json` (proyecto Firebase `arbolec-movil`, package `ec.arbolec.app`) y
   `android.googleServicesFile` en `app.json` cambian el fingerprint: hace falta **build nativo** (dev
   client o EAS). Desde el 17-nov-2026 el archivo **no está en git**: en local se deja junto a
   `app.json` y en EAS llega como secreto de archivo `GOOGLE_SERVICES_JSON` (`app.config.js` lo
   resuelve; ver [PUBLICACION_SEGURA.md](PUBLICACION_SEGURA.md)). Subir la clave de servicio **FCM V1** en expo.dev › Credentials › Android (o
   `eas credentials`). Sin ella `getExpoPushTokenAsync` falla y solo queda un `console.warn`.

### Probar contra el backend local

- Backend en `http://10.20.138.148:4000` (API en `/app2`); `npx sequelize-cli db:migrate` aplicado.
- `.env` de la app: `BASE_URL=http://10.20.138.148:4000/app2` y reiniciar Metro con `-c`
  (`react-native-dotenv` incrusta el valor). Teléfono en la misma red y puerto 4000 permitido en el
  firewall de Windows. `http://`, no `https://` (el backend local no tiene TLS).
- Ojo con el antispam: 5 reportes por día por dispositivo y 24 h por árbol. Para repetir pruebas con el
  mismo teléfono, borrar los datos de la app (cambia el `deviceId`) o limpiar las filas en la BD.

Casos: ciudadano sin sesión por QR y por mapa → 201; repetir → mensaje de 409; 2 fotos → bloqueado en
la app; sin red → aviso y formulario conservado; QR de un árbol fuera de la base local → resuelto por
el servidor. Admin: Por asignar → asignar → reasignar → descartar otro. Técnico (otro usuario): bandeja
→ Iniciar atención → Marcar resuelto; 403 al abrir un reporte ajeno. Push (build nativo + FCM): admin
recibe "Nuevo reporte"; técnico recibe la asignación; tocar con la app cerrada abre el detalle.
Inventario: un árbol con 5 fotos sincroniza sin quedar en "Fotos pendientes".

## Pendientes del backend (no bloquean)

- `validateProblemTypes` sobrescribe el `notIn` y no excluye los tipos "Otros" (86/88/90).
- No hay forma de borrar el token push al cerrar sesión (el `PATCH` rechaza token vacío): un teléfono
  sin sesión sigue recibiendo pushes del último usuario (la app los oculta en primer plano).
- `my-assigned` no filtra por tenant (la app etiqueta los de otro cantón).
- El antispam corre después de multer: las fotos se suben completas antes del 409/429 (la app
  mitiga con su historial local).
- `GET /user-tenants` incluye usuarios deshabilitados (asignarlos da 404 `userNotFound`).
