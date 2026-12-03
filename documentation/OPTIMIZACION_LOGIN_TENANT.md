# Optimizacion login, tenant y primera carga offline

## Objetivo

Entender que endpoints se cargan al iniciar sesion y al seleccionar tenant, donde se persisten los datos localmente y que estrategia seguir antes de optimizar. El foco principal es modo offline, tenant Loja como caso de medicion y evitar cambios que mezclen responsabilidades.

Este documento es una auditoria estatica inicial. No reemplaza la medicion real de payloads.

## Flujo actual detectado

### 1. Login

Desde `src/modules/auth/presentation/screens/LoginScreen.tsx`:

1. `POST /auth/login`
   - Implementado en `src/modules/auth/data/authService.ts`.
   - Devuelve token y estado de cuenta.
2. `GET /auth/is-verify`
   - Valida token online; si falla por red, usa validacion offline del JWT.
3. `GET /app-user/:id`
   - Obtiene datos del usuario decodificando el id desde el token.
4. Persistencia local:
   - Token: `AsyncStorage` key `userToken` mediante `StorageService.saveToken`.
   - Usuario: `AsyncStorage` key `userData`.
   - Tenant id, solo si el token ya trae `tenantId`: `AsyncStorage` key `selectedTenantId`.
5. Tareas no bloqueantes:
   - `SyncCoordinator.sync().catch(() => {})`.
   - `registerForPushNotifications().catch(() => {})`.

Observacion: el login no bloquea por sync de catalogos. Eso esta bien para UX. La optimizacion principal no deberia mover catalogos pesados al camino bloqueante.

### 2. Pantalla de configuracion / lista de tenants

Desde `src/modules/drawer/presentation/screens/SettingsScreen.tsx`:

1. Lee estado local en paralelo:
   - `selectedTenantId`
   - `selectedTenant`
   - `tenantPreparationMeta`
   - conectividad
   - modo publico
2. Si hay internet:
   - `GET /user-tenants/me` via `fetchMyTenants()`.
   - Si responde, pinta tenants disponibles.
   - Luego llama `TenantLocalRepository.refreshCurrentUserAssignments()`, que internamente vuelve a ejecutar `fetchMyTenants()`.
3. Si no hay internet:
   - Lista tenants desde `tb_user_tenant_local`.

Hallazgo: en modo online, `/user-tenants/me` se puede llamar dos veces en el mismo foco de pantalla. Eso es optimizable sin cambiar contrato backend: reutilizar el resultado ya obtenido para refrescar `tb_user_tenant_local`.

### 3. Seleccion de tenant

Desde `SettingsScreen.handleSelectTenant()`:

1. `POST /auth/activate-tenant`
   - Devuelve JWT nuevo con `tenantId`.
   - Guarda token y `selectedTenantId`.
2. Limpia caches de mapa en AsyncStorage:
   - Prefijos `dashboard_data_cache_`
   - `locations_data_cache_`
3. Guarda el tenant activo mediante `TenantPreparationService.saveActiveTenant(tenant)`.
4. Navega a Inicio sin ejecutar la preparacion offline completa.

Decision implementada: activar tenant y preparar tenant para campo son flujos separados. La seleccion de tenant debe ser rapida; la descarga pesada de mapa/arboles solo ocurre cuando el usuario pulsa "Preparar tenant para campo".

### 4. Preparacion de tenant para campo

Desde `SettingsScreen.prepareTenantOffline()`:

1. `TenantPreparationService.prepareForField(tenant)` coordina la preparacion.
2. Valida conectividad.
3. Guarda `selectedTenant` en AsyncStorage, sanitizando `boundaryGeoJson` a `null`.
4. Resuelve config de mapa desde `getCurrentTenantMapConfig()`.
5. Prepara pack offline Mapbox con `OfflineMapService.prepareTenantOffline(...)`.
6. Ejecuta `preloadTenantLocationsForOffline(tenantId)`.
7. Guarda meta liviana por tenant en AsyncStorage:
   - `tenantPreparationMeta`
   - `tenantPreparationMeta:<tenantId>`

`preloadTenantLocationsForOffline(tenantId)`:
   - Ejecuta `SyncCoordinator.sync([...catalogos, trees])`.
   - Descarga arboles desde `GET /tree/tenant-locations`.
   - Persiste arboles, coordenadas, dap/ht y estado en SQLite.
   - El mapa y dashboard se generan desde SQLite, no desde cache grande en AsyncStorage.

Hallazgo resuelto: la seleccion de tenant ya no bloquea por `/feature/locations`, Mapbox offline ni sync de `trees`. El costo grande queda en una accion explicita de preparacion para modo campo.

#### Preparacion en segundo plano dentro de la app (2026-10-18)

La preparacion ya no retiene al usuario en Configuracion:

- `useTenantPreparationStore` (`src/store/slices/tenantPreparationSlice.ts`) es el unico punto que la
  lanza desde la UI (Configuracion y "Actualizar datos de campo" del modo prueba). Guarda estado,
  progreso, error y si el tenant ya tenia una preparacion previa. Una sola preparacion a la vez:
  pedir la del mismo tenant devuelve la que ya corre; otro tenant se rechaza con
  `TenantPreparationBusyError`.
- `TenantPreparationBanner` (franja inferior de todas las pantallas del Drawer salvo Configuracion)
  muestra el progreso; al tocarla abre Configuracion. Al terminar muestra "listo" unos segundos. Un
  error se avisa con modal en la pantalla en la que este el usuario.
- Registrar arbol: si el tenant **nunca** se habia preparado, `RegisterTreeScreen` muestra
  `TenantPreparationGate` hasta que termine (no hay catalogos). Si ya tenia preparacion previa, solo
  advierte. Un formulario ya abierto no se desmonta. `RegisterCatalogsProvider` recarga los catalogos
  al terminar si no estaban listos.
- Mientras se prepara no se puede activar otro tenant.
- `SyncCoordinator.sync` se ejecuta en una cola en serie (`src/sync/serialQueue.ts`): cada sync lee
  el mapa de versiones al empezar y lo guarda al final, asi que dos en paralelo (preparacion +
  refrescar "Por Corregir", login o notificacion) se pisaban.

Limites: es segundo plano dentro de la app. Si Android mata el proceso, la preparacion se pierde y
hay que relanzarla (el sync incremental retoma lo ya guardado y el pack de Mapbox se reutiliza si
quedo completo). `TestModeModal` sigue preparando de forma bloqueante antes de entrar a la app.
Pruebas: `scripts/optimization/tenant-preparation-store.test.cjs` y `serial-queue.test.cjs`.

## Endpoints y almacenamiento local

| Momento | Endpoint | Bloquea UI | Persistencia local | Tabla/key |
|---|---:|---:|---|---|
| Login | `POST /auth/login` | Si | AsyncStorage | `userToken` |
| Login | `GET /auth/is-verify` | Si | No directa | N/A |
| Login | `GET /app-user/:id` | Si | AsyncStorage | `userData` |
| Lista tenants | `GET /user-tenants/me` | Si, en Settings | SQLite + memoria UI | `tb_user_tenant_local` |
| Boundary tenant | `GET /tenants/:slug/boundary` | Solo cuando mapa/validacion lo necesita | SQLite | `tb_tenant.boundary_geojson` |
| Activar tenant | `POST /auth/activate-tenant` | Si | AsyncStorage | `userToken`, `selectedTenantId` |
| Sync manifest | `GET /sync/manifest` | No en login/tenant; background | AsyncStorage | `@arbolec:sync_versions` |
| Catalogo | `GET /family?since=...` | Background | SQLite | `tb_familia` |
| Catalogo | `GET /specie?since=...` | Background | SQLite | `tb_especie` |
| Catalogo | `GET /pseudonym?since=...` | Background | SQLite | `tb_pseudonimo` |
| Catalogo | `GET /site?since=...` | Background | SQLite | `tb_sitio` |
| Catalogo | `GET /category?since=...` | Background | SQLite | `tb_categoria` |
| Catalogo | `GET /category-type?since=...` | Background | SQLite | `tb_tipo_categoria` |
| Arboles por tenant | `GET /tree/tenant-locations?since=...` | Solo al preparar tenant para campo; luego background | SQLite | `tb_arbol`, `tb_caracteristica` |
| Mapa/dashboard | SQLite local | No red directa | SQLite | `tb_arbol`, `tb_caracteristica`, `tb_especie` |

## Tablas locales relevantes

- `tb_user_tenant_local`: snapshot local de tenants asignados al usuario. Tiene indices por `userId` y `cantonSlug`.
- `tb_tenant`: tenants asignados y el seleccionado, incluye bounds, center, `boundary_geojson`, `boundaryVersion` y `fecha_actualizo`.
- `tb_arbol`: arboles sincronizados por tenant, incluye `tenantId`, vivo, verificacion, biomasa, fechas y bajas.
- `tb_caracteristica`: lat/lng se guardan como meta 3/2; dap/ht como meta 5/6 para arboles sincronizados.
- `tb_familia`, `tb_especie`, `tb_pseudonimo`: catalogo taxonomico.
- `tb_categoria`, `tb_tipo_categoria`: categorias de fitosanitario/inconvenientes.
- `tb_sitio`, `tb_sitio_tenant`, `tb_sitio_seccion`: sitios y secciones.
- AsyncStorage `@arbolec:sync_versions`: versiones livianas de sync; `trees` se guarda por tenant con claves como `trees:tenant:<tenantId>`.

## Soporte backend existente

### Ya existe base para sync incremental

- `GET /sync/manifest` retorna `version`, `updatedAt` y `count` por recurso.
- Hay hooks backend para actualizar versiones de:
  - `species`
  - `families`
  - `pseudonyms`
  - `sites`
  - `categories`
  - `category_types`
  - `trees`
- En movil, `SyncCoordinator` compara version remota vs local y solo sincroniza recursos vencidos.
- Cada repository envia `?since=<local.updatedAt>` cuando existe version local.

### Riesgo importante en arboles

Implementado: `GET /tree/tenant-locations?since=...` filtra cambios por `fecha_actualizo`, `fechaRegistro` o `deleted_at`.

Implementado: el contrato devuelve `habilitado=false`, `deleted_at` y `reason_deleted` en deltas para que el movil aplique bajas locales sin depender de `/feature/locations`.

### Payload potencialmente pesado

`GET /user-tenants/me` no debe incluir `boundary_geojson`. El boundary del tenant tiene otra responsabilidad: alimentar mapa, validacion geografica y packs offline. Por eso debe descargarse bajo demanda desde `GET /tenants/:slug/boundary`, y persistirse en SQLite (`tb_tenant.boundary_geojson`) solo cuando haga falta.

Decision tomada: separar endpoints, no usar `includeBoundary=false` como contrato principal. `includeBoundary` seria util solo como puente de compatibilidad si existieran clientes antiguos que dependan de ese campo.

Siguiente mejora: usar `mapVersion` o una version especifica de boundary para descargarlo solo si cambio.

`GET /feature/locations?tenant=loja` queda como endpoint web/legacy. El movil ya no debe usarlo en preparacion offline, mapa ni dashboard.

## Estrategia recomendada

### Resultado medido con tenant Loja

Linea base antes de separar el boundary de `/user-tenants/me`.

Medicion reportada para `BASE_URL=http://localhost:4000/app2`, `TENANT_SLUG=loja`:

| Endpoint | Status | Tiempo | Raw | Gzip estimado | Count |
|---|---:|---:|---:|---:|---:|
| `auth.login` | 200 | 96 ms | 309 B | 280 B | - |
| `auth.verify` | 200 | 11 ms | 429 B | 239 B | - |
| `auth.user` | 200 | 4 ms | 453 B | 331 B | - |
| `tenants.me` | 200 | 11 ms | 637.9 KB | 230.8 KB | 2 |
| `auth.activateTenant` | 200 | 2 ms | 272 B | 250 B | - |
| `sync.manifest` | 200 | 3 ms | 685 B | 247 B | 7 |
| `catalog.families` | 200 | 3 ms | 7.8 KB | 545 B | 42 |
| `catalog.species` | 200 | 4 ms | 28.3 KB | 2.6 KB | 117 |
| `catalog.pseudonyms` | 200 | 6 ms | 33.3 KB | 2.3 KB | 161 |
| `catalog.sites` | 200 | 16 ms | 52.2 KB | 6.0 KB | 66 |
| `catalog.categories` | 200 | 3 ms | 1.4 KB | 281 B | 8 |
| `catalog.categoryTypes` | 200 | 2 ms | 20.4 KB | 1.7 KB | 94 |
| `trees.tenantLocations` | 200 | 207 ms | 1.73 MB | 211.2 KB | 6211 |
| `map.featureLocations` | 200 | 44 ms | 2.07 MB | 318.5 KB | 6210 |

Total medido: 4.57 MB raw, 775.3 KB gzip estimado.

Interpretacion:

- Login y usuario son despreciables en peso; no conviene optimizar ahi primero.
- `tenants.me` pesa demasiado para solo 2 tenants. La causa probable es `boundary_geojson`.
- Despues de la separacion, `tenants.me` debe bajar drasticamente y `tenant.boundary` debe mostrar el costo real del poligono por separado.
- `trees.tenantLocations` y `map.featureLocations` descargan casi el mismo universo de arboles. Hay duplicacion de payload para Loja.
- La compresion HTTP puede reducir mucho el costo de red, pero no elimina parseo JSON ni trabajo local.
- El primer quick win movil es evitar la segunda llamada a `/user-tenants/me` durante `SettingsScreen`.

### Fase 1 - Medicion sin cambiar comportamiento

Objetivo: saber peso real por endpoint con tenant Loja.

Medir por endpoint:

- status HTTP
- tiempo total
- `wireBody`, que es el body HTTP recibido realmente por red
- bytes raw decodificados, que es lo que parsea la app
- bytes gzip estimados localmente
- `content-encoding` real devuelto por el servidor
- `content-length` real devuelto por el servidor, cuando exista
- cantidad de registros
- si bloquea UI o corre en background
- destino local

Forma recomendada:

1. Obtener token real sin guardarlo en archivos.
2. Activar tenant Loja y usar el JWT con `tenantId`.
3. Medir con `npm run measure:tenant`, que imprime solo metricas agregadas y no guarda respuestas.
4. Revisar las columnas `wireBody`, `encoding` y `contentLength` para confirmar si la compresion HTTP esta activa realmente.
5. Guardar resultados agregados en documentacion, nunca tokens ni respuestas completas si contienen datos sensibles.

Comando base, usando variables de entorno:

```bash
BASE_URL="http://localhost:4000/app2" \
TOKEN="<jwt>" \
TENANT_SLUG="loja" \
npm run measure:tenant
```

Opcionalmente se puede medir login sin guardar credenciales:

```bash
BASE_URL="http://localhost:4000/app2" \
LOGIN_EMAIL="<email>" \
LOGIN_PASSWORD="<password>" \
TENANT_SLUG="loja" \
npm run measure:tenant
```

El script mide:

- `/auth/login` si se pasan `LOGIN_EMAIL` y `LOGIN_PASSWORD`
- `/auth/is-verify`
- `/app-user/:id` si el JWT contiene `user.id`
- `/auth/activate-tenant` si puede inferir `TENANT_ID` o se pasa explicitamente
- `/user-tenants/me`
- `/tenants/:slug/boundary`
- `/family`
- `/specie`
- `/pseudonym`
- `/site`
- `/category`
- `/category-type`
- `/tree/tenant-locations`
- `/feature/locations?tenant=loja` solo si `INCLUDE_LEGACY_FEATURE_LOCATIONS=true`

### Fase 2 - Quick wins de bajo riesgo

- Implementado: evitar doble llamada a `/user-tenants/me` en `SettingsScreen`, persistiendo localmente el resultado ya obtenido.
- Implementado: separar la preparacion de tenant en `TenantPreparationService`, para que `SettingsScreen` solo orqueste UI.
- Implementado: activar tenant ya no bloquea por mapa offline ni sync de arboles.
- Implementado: progreso visible de preparacion por etapas: conexion, tenant activo, mapa offline, manifest/sync, persistencia local y cierre.
- Implementado: si falla manifest o algun recurso durante la preparacion para campo, no se marca el tenant como preparado.
- Extraer estilos de `SettingsScreen` a `SettingsScreen.styles.ts`; hoy mezcla UI, flujo, API indirecta y estilos.
- No bloquear navegacion por sync de catalogos; mantenerlo background.

### Fase 3 - Reducir payload inicial

- Implementado: `/user-tenants/me` deja de enviar `boundary_geojson`.
- Implementado en movil: `syncTenantBoundaryFromApi()` usa `GET /tenants/:slug/boundary`.
- Implementado: mapa/dashboard/preparacion offline usan SQLite alimentado por `/tree/tenant-locations`.
- Implementado backend: Express usa compresion HTTP para respuestas mayores a 1 KB.
- Implementado movil: el pack offline de Mapbox se reutiliza si ya existe para el mismo tenant y version.
- Implementado movil: la UI muestra si esta preparando mapa offline, descargando/guardando cada recurso o si los datos ya estaban al dia.
- Implementado movil: el pack offline mantiene calidad de campo con satelite puro y descarga hasta `OFFLINE_MAX_ZOOM = 22`. La reduccion de tiempo debe venir por menor area descargada o preparacion por zona/sitio, no por bajar detalle visual por defecto.
- Implementado movil: `ensureTenantBoundaryCached` descarga el boundary solo si no existe localmente o si `mapVersion` cambio, y lo reemplaza cuando la descarga termina bien.
- Pendiente: decidir si `dashboard meta` necesita persistencia propia o si basta calcularlo desde SQLite al abrir Inicio.

### Fase 4 - Delta sync correcto para arboles

- Implementado backend: `since` usa `fecha_actualizo`, `fechaRegistro` y `deleted_at`.
- Implementado backend: contrato incluye `habilitado`, `deleted_at`, `reason_deleted`, vivo, biomasa, dap y ht.
- Implementado movil: `TenantTreeRepository` persiste campos extendidos y aplica bajas locales.
- Implementado movil: indice local `idx_arbol_tenant_habilitado`.
- Implementado movil: la version local de `trees` es tenant-scoped para no confundir datos offline entre tenants.

## Malas practicas descartadas

- Comprimir todo sin medir primero.
- Hacer que el login espere todos los catalogos.
- Guardar GeoJSON grande en AsyncStorage.
- Duplicar ubicaciones grandes en SQLite y AsyncStorage sin politica clara.
- Mezclar optimizacion de red con refactor visual en la misma tarea.
- Resolver el problema solo en frontend si el backend sigue enviando payloads demasiado grandes.
- Usar Loja como fallback silencioso para tenants distintos.
- Invalidar caches o borrar datos locales pendientes al cambiar tenant sin estrategia.

## Revision SRP

La estrategia respeta responsabilidad unica si se separa asi:

- `LoginScreen`: UI y orquestacion minima de login.
- `authService`: endpoints de auth/tenant, sin persistencia pesada ni sync.
- `TenantLocalRepository`: persistencia SQLite de tenants asignados.
- `TenantPreparationService`: preparar tenant para campo, coordinar mapa offline y ubicaciones.
- `SyncCoordinator`: decidir que recursos sincronizar por manifest.
- `SyncableRepository`: contrato por recurso.
- `mapService`: lectura/cache de ubicaciones y dashboard; no deberia activar tenant ni manejar UI.
- `SettingsScreen.styles.ts`: estilos de pantalla, separado de flujo.
- `EndpointMetricsService` o script temporal futuro: medicion de payloads, sin afectar runtime productivo.

## Proximo paso recomendado

Con la activacion rapida separada de la preparacion offline y el progreso visible implementado, el siguiente paso es probar un tenant frio y anotar en que etapa se consume mas tiempo:

1. mapa offline,
2. manifest/catalogos,
3. arboles recibidos,
4. arboles persistidos en SQLite,
5. cierre de meta local.

Si la espera se concentra en `árboles`, conviene hacer que `trees` sea paginado/resumible para tenants frios. Aunque el wire body ya bajo mucho con compresion, el parseo JSON y la escritura SQLite siguen siendo el costo que el usuario percibe durante la preparacion inicial.

Si la espera se concentra en `mapa offline`, mantener `OFFLINE_MAX_ZOOM = 22` para trabajo de campo y optimizar cobertura:

1. descargar solo zonas/sitios de trabajo con buffer,
2. permitir paquetes offline por sitio o parroquia,
3. mostrar peso/tiempo estimado antes de descargar,
4. ofrecer perfiles secundarios como balanceado/rapido solo si el usuario acepta menor detalle.
