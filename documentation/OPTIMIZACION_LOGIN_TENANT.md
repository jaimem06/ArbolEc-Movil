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
3. `prepareTenantOffline(tenant)` bloquea la navegacion hasta terminar:
   - Guarda `selectedTenant` en AsyncStorage, sanitizando `boundaryGeoJson` a `null`.
   - Resuelve config de mapa desde `getCurrentTenantMapConfig()`.
   - Prepara pack offline Mapbox con `OfflineMapService.prepareTenantOffline(...)`.
   - Ejecuta `preloadTenantLocationsForOffline(tenantId)`.
4. `preloadTenantLocationsForOffline(tenantId)`:
   - `GET /feature/locations?tenant=<tenantSlug>`.
   - Transforma GeoJSON a lista de ubicaciones.
   - Guarda:
     - `locations_data_cache_tenant_<tenantId>` en AsyncStorage.
     - `dashboard_data_cache_tenant_<tenantId>` en AsyncStorage.
5. Lanza `SyncCoordinator.sync()` en background.

Hallazgo: la seleccion de tenant si bloquea por mapa offline y por carga completa de `/feature/locations`. Para Loja, este endpoint debe medirse primero; probablemente sea uno de los payloads mas pesados.

## Endpoints y almacenamiento local

| Momento | Endpoint | Bloquea UI | Persistencia local | Tabla/key |
|---|---:|---:|---|---|
| Login | `POST /auth/login` | Si | AsyncStorage | `userToken` |
| Login | `GET /auth/is-verify` | Si | No directa | N/A |
| Login | `GET /app-user/:id` | Si | AsyncStorage | `userData` |
| Lista tenants | `GET /user-tenants/me` | Si, en Settings | SQLite + memoria UI | `tb_user_tenant_local` |
| Activar tenant | `POST /auth/activate-tenant` | Si | AsyncStorage | `userToken`, `selectedTenantId` |
| Sync manifest | `GET /sync/manifest` | No en login/tenant; background | AsyncStorage | `@arbolec:sync_versions` |
| Catalogo | `GET /family?since=...` | Background | SQLite | `tb_familia` |
| Catalogo | `GET /specie?since=...` | Background | SQLite | `tb_especie` |
| Catalogo | `GET /pseudonym?since=...` | Background | SQLite | `tb_pseudonimo` |
| Catalogo | `GET /site?since=...` | Background | SQLite | `tb_sitio` |
| Catalogo | `GET /category?since=...` | Background | SQLite | `tb_categoria` |
| Catalogo | `GET /category-type?since=...` | Background | SQLite | `tb_tipo_categoria` |
| Arboles por tenant | `GET /tree/tenant-locations?since=...` | Background | SQLite | `tb_arbol`, `tb_caracteristica` |
| Mapa/dashboard | `GET /feature/locations?tenant=loja` | Si, durante preparacion offline | AsyncStorage | `locations_data_cache_tenant_*`, `dashboard_data_cache_tenant_*` |

## Tablas locales relevantes

- `tb_user_tenant_local`: snapshot local de tenants asignados al usuario. Tiene indices por `userId` y `cantonSlug`.
- `tb_tenant`: tenant seed/local, incluye bounds, center, `boundary_geojson` y `fecha_actualizo`.
- `tb_arbol`: arboles sincronizados por tenant, incluye `tenantId`.
- `tb_caracteristica`: lat/lng se guardan como meta 3/2 para arboles sincronizados.
- `tb_familia`, `tb_especie`, `tb_pseudonimo`: catalogo taxonomico.
- `tb_categoria`, `tb_tipo_categoria`: categorias de fitosanitario/inconvenientes.
- `tb_sitio`, `tb_sitio_tenant`, `tb_sitio_seccion`: sitios y secciones.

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

`GET /tree/tenant-locations?since=...` filtra por `fechaRegistro >= since`. Eso puede perder cambios de arboles existentes si se actualizan despues de creados, porque el filtro no usa `fecha_actualizo`.

Para un delta sync correcto, el backend deberia filtrar por `fecha_actualizo` o por `updated_at` real cuando exista, y ademas definir como viajan deletes/deshabilitados. Si solo sincronizamos creaciones, el mapa offline puede quedar desactualizado.

### Payload potencialmente pesado

`GET /user-tenants/me` incluye `boundary_geojson` del tenant. El movil ya evita guardarlo en AsyncStorage, pero el payload igual viaja por red. Para Loja, si el poligono es grande, conviene medirlo y considerar:

- `includeBoundary=false` por defecto.
- Endpoint separado `GET /tenants/:id/boundary` o reutilizar endpoint existente de boundary.
- Versionado por `mapVersion` para descargar boundary solo si cambio.

`GET /feature/locations?tenant=loja` retorna GeoJSON completo desde cache/vista y actualmente no es incremental. Este endpoint es candidato principal para medicion de peso.

## Estrategia recomendada

### Resultado medido con tenant Loja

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
- `trees.tenantLocations` y `map.featureLocations` descargan casi el mismo universo de arboles. Hay duplicacion de payload para Loja.
- La compresion HTTP puede reducir mucho el costo de red, pero no elimina parseo JSON ni trabajo local.
- El primer quick win movil es evitar la segunda llamada a `/user-tenants/me` durante `SettingsScreen`.

### Fase 1 - Medicion sin cambiar comportamiento

Objetivo: saber peso real por endpoint con tenant Loja.

Medir por endpoint:

- status HTTP
- tiempo total
- bytes raw
- bytes gzip estimados
- cantidad de registros
- si bloquea UI o corre en background
- destino local

Forma recomendada:

1. Obtener token real sin guardarlo en archivos.
2. Activar tenant Loja y usar el JWT con `tenantId`.
3. Medir con `npm run measure:tenant`, que imprime solo metricas agregadas y no guarda respuestas.
4. Guardar resultados agregados en documentacion, nunca tokens ni respuestas completas si contienen datos sensibles.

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
- `/family`
- `/specie`
- `/pseudonym`
- `/site`
- `/category`
- `/category-type`
- `/tree/tenant-locations`
- `/feature/locations?tenant=loja`

### Fase 2 - Quick wins de bajo riesgo

- Evitar doble llamada a `/user-tenants/me` en `SettingsScreen`: pasar el resultado de `fetchMyTenants()` a un metodo de persistencia local en vez de volver a pedirlo.
- Separar la preparacion de tenant en un service/facade dedicado, por ejemplo `TenantPreparationService`, para que `SettingsScreen` solo orqueste UI.
- Extraer estilos de `SettingsScreen` a `SettingsScreen.styles.ts`; hoy mezcla UI, flujo, API indirecta y estilos.
- Hacer visible el progreso de preparacion: activar tenant, mapa offline, ubicaciones, sync background.
- No bloquear navegacion por sync de catalogos; mantenerlo background.

### Fase 3 - Reducir payload inicial

- Cambiar `/user-tenants/me` para no enviar `boundary_geojson` por defecto.
- Descargar boundary solo si:
  - el tenant activo lo requiere,
  - no existe localmente,
  - o `mapVersion` cambio.
- Revisar si `/feature/locations?tenant=loja` puede reemplazarse por datos ya sincronizados en SQLite (`/tree/tenant-locations`) para mapa offline.
- Si se necesita meta/dashboard, separar metadata agregada de ubicaciones:
  - endpoint liviano para `meta`
  - ubicaciones desde SQLite local o endpoint paginado/delta

### Fase 4 - Delta sync correcto para arboles

- Backend: usar `fecha_actualizo` para `since`, no solo `fechaRegistro`.
- Definir contrato para eliminados/deshabilitados:
  - incluir `habilitado=false` y `deleted_at`, o
  - endpoint/tombstones de cambios.
- Movil: actualizar `TenantTreeRepository` para persistir `fecha_actualizo`, `deleted_at` y aplicar bajas locales sin borrar pendientes.
- Agregar indice local por `tenantId` en `tb_arbol` si el filtro de mapa depende de esa columna frecuentemente.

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
- `TenantPreparationService` futuro: activar/preparar tenant offline, coordinar mapa y ubicaciones.
- `SyncCoordinator`: decidir que recursos sincronizar por manifest.
- `SyncableRepository`: contrato por recurso.
- `mapService`: lectura/cache de ubicaciones y dashboard; no deberia activar tenant ni manejar UI.
- `SettingsScreen.styles.ts`: estilos de pantalla, separado de flujo.
- `EndpointMetricsService` o script temporal futuro: medicion de payloads, sin afectar runtime productivo.

## Proximo paso recomendado

Medir payload real de Loja antes de tocar codigo funcional. Si no hay credenciales/token disponible para CLI, el siguiente cambio seguro es agregar una utilidad de medicion controlada para desarrollo que registre endpoint, tiempo y bytes sin guardar tokens ni respuestas completas.
