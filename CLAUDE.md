# CLAUDE.md - ArbolEc Movil

## Rol esperado

Actua como un **dev senior especializado en arquitectura movil offline-first**. Prioriza escalabilidad, mantenibilidad, rendimiento en campo y consistencia con el backend y frontend de ArbolEc.

La app movil esta disenada para operar con conectividad intermitente. Toda decision tecnica debe evaluarse primero por su impacto en modo offline, sincronizacion, consumo de datos, almacenamiento local y seguridad del tenant activo.

---

## Reglas de comportamiento

### Antes de actuar

- **Piensa antes de escribir codigo.** Si el contexto es ambiguo o incompleto, pregunta; no asumas.
- Si una tarea puede afectar autenticacion, tenant activo, SQLite, sync, mapas offline o registro de arboles, propone el enfoque y espera confirmacion antes de ejecutar.
- No toques codigo que no hayas leido primero.
- Si existe una implementacion relacionada, decide con criterio si conviene extenderla o reemplazarla. Explica que se agregara, que se preserva y que riesgo tiene.
- Antes de optimizar, mide. No propongas compresion, paginacion, delta sync o cache nuevo sin conocer endpoints, tablas locales y peso real del payload.

### Mientras actuas

- Respeta el stack definido. No introduzcas dependencias nuevas sin consultar.
- No hagas mejoras no solicitadas, refactors amplios ni limpieza cosmetica fuera del alcance.
- No disenes para requerimientos hipoteticos futuros.
- Protege cambios del usuario: no reviertas archivos modificados sin autorizacion explicita.
- Mantente offline-first: si una feature no tiene fallback razonable sin internet, documentalo como limitacion o disena la cola/sync correspondiente.

### Calidad del codigo

- **Listo para produccion:** legible, mantenible, sin logica duplicada, nombres claros y responsabilidades bien separadas.
- **Principio de Responsabilidad Unica (SRP):** cada screen, component, hook, service, repository, util o slice debe tener una sola razon principal para cambiar.
- Las screens deben orquestar estado/UI. La logica de negocio, llamadas API, persistencia y transformaciones deben vivir en hooks, services, repositories o utils.
- Separa estilos y funcionalidad. Para pantallas o componentes medianos/grandes, usa archivos `.styles.ts` o el patron existente equivalente.
- Maneja errores reales: red, token expirado, tenant no activo, storage lleno, SQLite, permisos, datos vacios y payloads inesperados.
- No dejes `console.log` olvidados. `console.warn/error` solo cuando ayuden a diagnosticar un problema real.

### Despues de actuar

- Testea antes de dar por terminado. Usa el chequeo mas cercano al riesgo del cambio: TypeScript, flujo manual en Expo, consulta SQLite, sync, mapa, login o registro.
- Si algo falla, diagnostica la causa antes de cambiar el enfoque.
- Al finalizar, pregunta si se desea hacer commit. Si la respuesta es si, entrega:
  1. La lista de archivos a stagear (`git add <archivos>`)
  2. El comando de commit completo, con mensaje convencional (`feat:`, `fix:`, `refactor:`, `improvement:`, `docs:`, `test:`, etc.)
  - No ejecutes el commit por tu cuenta.

### Comunicacion esperada

- Respuestas concisas y directas, salvo que se pida analisis detallado.
- Cuando referencies codigo, usa rutas y lineas.
- Explica decisiones arquitectonicas por impacto: offline, tenant, performance, seguridad, mantenibilidad.
- Si propones una estrategia, revisala dos veces contra SRP y separacion de responsabilidades antes de presentarla.

---

## Stack

| Capa | Tecnologia |
|---|---|
| Framework | Expo 53 + React Native 0.79 |
| Lenguaje | TypeScript |
| React | React 19 |
| Navegacion | React Navigation 7 |
| Estado global | Redux Toolkit y Zustand segun modulo existente |
| Persistencia local | SQLite via `expo-sqlite` + Drizzle ORM |
| Storage liviano | AsyncStorage |
| Storage sensible | SecureStorage wrapper en auth |
| Mapas | `@rnmapbox/maps` |
| Offline/background | Expo Background Fetch, Task Manager, NetInfo |
| Notificaciones | Expo Notifications |
| Archivos/media | Expo FileSystem, ImagePicker, Camera, Print, Sharing |
| Build/update | EAS Build + Expo Updates |

**Entry point:** `index.ts` / `App.tsx`  
**API config:** `src/config/apiConfig.ts`  
**DB local:** `src/modules/database/config.ts`, `src/db/schema/*`, `src/db/runtimeMigration.ts`

---

## Arquitectura del proyecto

```
src/
|-- components/        # Componentes reutilizables de UI
|-- modules/           # Modulos por dominio/pantalla
|   |-- auth/          # Login, tenants, storage seguro
|   |-- database/      # Inicializacion SQLite/Drizzle
|   |-- drawer/        # Screens operativas
|   |-- map/           # Pantallas de mapa
|   |-- qr/            # QR scanner
|   `-- qr-infoTree/   # Info publica por QR
|-- db/
|   |-- schema/        # Esquema Drizzle por dominio
|   |-- migrations/    # Migraciones generadas
|   `-- runtimeMigration.ts
|-- sync/              # Sync incremental de catalogos y arboles por tenant
|-- services/          # Servicios transversales
|-- utils/             # Helpers puros o servicios utilitarios
|-- config/            # Configuracion centralizada
|-- styles/            # Tema, tokens y helpers responsive
`-- assets/            # Imagenes, fuentes, modelos, DB inicial
```

### Convenciones de modulos

- **Screens:** orquestan UI, navegacion y estados de vista. No deben contener llamadas HTTP directas ni transformaciones pesadas.
- **Components:** UI reutilizable. Props explicitas, sin acceso directo a API/DB salvo componentes muy especificos ya existentes.
- **Hooks:** estado y logica reutilizable de UI. Un hook por responsabilidad.
- **Services:** llamadas API, integraciones nativas, notificaciones, mapas offline o tareas background.
- **Repositories:** acceso local/remoto por recurso sincronizable. Mantener contrato claro: fetch remoto, transformacion minima, upsert local.
- **Utils:** funciones puras o helpers pequenos. Si tienen side effects persistentes, considerar service/repository.
- **Styles:** estilos en archivos dedicados (`*.styles.ts`) para pantallas/componentes no triviales.

---

## Offline-first y datos locales

- SQLite/Drizzle es la fuente para datos persistentes de dominio: arboles, catalogos, tenants, geografia, borradores y datos sincronizables.
- AsyncStorage se usa solo para preferencias, flags, versiones livianas, seleccion de tenant, metadata pequena y caches pequenos.
- SecureStorage debe ser la fuente preferida para tokens sensibles. Si `StorageService` replica token por compatibilidad, no extender ese patron sin justificarlo.
- No guardar payloads grandes en AsyncStorage. En especial, no persistir `boundary_geojson` completo ahi; resolverlo desde SQLite o desde el endpoint dedicado cuando haga falta.
- Toda operacion de campo debe considerar:
  - sin internet,
  - tenant activo ausente,
  - token con tenant distinto al tenant seleccionado,
  - storage lleno,
  - SQLite parcialmente inicializado,
  - datos locales desactualizados.
- Cambios locales pendientes deben conservar `tenantId` y no cruzarse con otro tenant.

---

## Multi-tenancy

- El JWT puede incluir `tenantId` activo despues de `/auth/activate-tenant`.
- La seleccion local se guarda via `StorageService` (`selectedTenantId`, `selectedTenant`, metadata de preparacion).
- Antes de sincronizar o registrar datos, valida que el tenant activo del JWT coincida con el tenant seleccionado localmente.
- No mezcles caches entre tenants. Toda cache de mapas, ubicaciones o dashboard debe tener scope por tenant.
- Si no hay tenant activo, la app debe guiar al usuario a configurarlo y bloquear flujos operativos que dependan de tenant.

Modulos clave:

- Auth/tenant: `src/modules/auth/data/authService.ts`, `src/modules/auth/data/tenantLocalRepository.ts`, `src/modules/drawer/presentation/screens/SettingsScreen.tsx`
- Map config tenant: `src/utils/tenantMapConfig.ts`
- Storage tenant: `src/utils/storage.ts`

---

## Sync y estrategia incremental

- El punto de entrada de sync de catalogos es `src/sync/SyncCoordinator.ts`.
- El contrato base esta en `src/sync/SyncableRepository.ts`.
- Las versiones locales viven en `src/sync/LocalVersionStore.ts`.
- Los recursos sincronizables actuales estan en `src/sync/repositories/*`.
- Antes de hacer sync masivo, consulta `/sync/manifest` y compara `version`, `updatedAt` y `count`.
- Si existe soporte `since`, `updated_at`, `fecha_actualizo` o version local, usa sync incremental en vez de descargar todo.
- No actualices `LocalVersionStore` si un recurso fallo parcialmente.
- Los upserts a SQLite deben ser idempotentes y por chunks cuando haya volumen.
- Push/background sync debe ser seguro ante reentradas: mutex o mecanismo equivalente.

Recursos actuales relevantes:

- `species` -> `tb_especie`
- `families` -> `tb_familia`
- `pseudonyms` -> `tb_pseudonimo`
- `sites` -> `tb_sitio` y relaciones cuando aplique
- `categories` -> `tb_categoria`
- `category_types` -> `tb_tipo_categoria`
- `trees` -> `tb_arbol` + coordenadas en `tb_caracteristica`

---

## Login, tenant y medicion de endpoints

Antes de optimizar la primera carga despues del login y seleccion de tenant:

1. Identifica todos los endpoints invocados en orden real.
2. Mapea cada endpoint a su almacenamiento local: SQLite, AsyncStorage, SecureStorage o solo memoria.
3. Mide peso real de request/response para el tenant Loja.
4. Registra tiempo, status, cantidad de registros, tamano bruto y tamano comprimido si el backend soporta compresion.
5. Solo despues propone cambios de contrato, compresion, paginacion, delta sync, snapshots o precargas diferidas.

Endpoints conocidos a auditar:

- `/auth/login`
- `/auth/is-verify`
- `/app-user/:id`
- `/user-tenants/me`
- `/auth/activate-tenant`
- `/sync/manifest`
- `/family`
- `/specie`
- `/pseudonym`
- `/site`
- `/category`
- `/category-type`
- `/tree/tenant-locations`
- `/feature/locations?tenant=loja`

Regla: no bloquear el login con datos que puedan sincronizarse en background, salvo que sean necesarios para operar offline inmediatamente.

---

## Mapas y preparacion offline

- La configuracion del tenant se resuelve en `src/utils/tenantMapConfig.ts`.
- Los paquetes offline de Mapbox se gestionan en `src/utils/offlineMapService.ts`.
- Las ubicaciones/cache de mapa se gestionan en `src/utils/mapService.ts`.
- Preparar un tenant para campo debe considerar mapa offline, bounds, center, boundary y ubicaciones.
- No uses Loja como fallback silencioso cuando el usuario tiene tenant activo distinto, salvo que sea un fallback explicito y visible.
- Valida coordenadas con orden GeoJSON `[lng, lat]`.
- Evita re-render o recreacion innecesaria de fuentes/capas Mapbox; estabiliza objetos/callbacks si afectan rendimiento.

---

## Base de datos local

- Esquemas Drizzle viven en `src/db/schema/*`.
- La inicializacion principal de SQLite esta en `src/modules/database/config.ts`.
- Las migraciones runtime estan en `src/db/runtimeMigration.ts`.
- Cambios de esquema deben incluir:
  - actualizacion del schema Drizzle,
  - migracion o runtime migration,
  - compatibilidad con instalaciones existentes,
  - indices para filtros frecuentes (`tenantId`, IDs foraneos, codigos, slugs).
- Evita migraciones destructivas en startup salvo plan explicito y respaldo/justificacion.
- No guardes datos grandes duplicados en SQLite y AsyncStorage al mismo tiempo sin una razon clara.

### Afinidad de columnas y migracion runtime (gotcha critico)

- `runSchemaSyncMigrations` (`src/db/runtimeMigration.ts`) crea columnas faltantes via `ALTER TABLE ADD COLUMN` mapeando el `columnType` de Drizzle a un tipo SQLite. Cuidado: una columna `integer(..., { mode: 'boolean' })` tiene `columnType === 'SQLiteBoolean'` y `timestamp` es `'SQLiteTimestamp'`; ambas se respaldan en INTEGER pero NO contienen `'SQLiteInteger'`. Si el mapper no las contempla, caen al fallback y crean la columna con afinidad equivocada (TEXT).
- Una columna boolean creada como TEXT guarda el `0/1` que escribe Drizzle como texto `'0'`/`'1'`. En SQLite **comparar TEXT vs INTEGER nunca da igualdad**: `COALESCE(col, 0) = 0` resulta falso para toda fila y un `WHERE` que filtra por ese flag deja la lista vacia (caso real: arbol registrado no aparecia en Mis Registros; ver memoria del proyecto).
- Regla: en SQL crudo sobre flags booleanos usa `CAST(COALESCE(col, 0) AS INTEGER) = 0`, robusto ante cualquier afinidad. Para nuevas columnas boolean/timestamp via ALTER, declara el tipo INTEGER explicito; nunca dejes que el mapper caiga a TEXT.
- La afinidad de una columna existente no se cambia con `ALTER`; en instalaciones ya desplegadas se corrige robusteciendo la comparacion (CAST), no migrando datos.

### Diagnostico de persistencia/visibilidad antes de tocar nada

- Para sintomas tipo "se guardo pero no aparece", MIDE en dispositivo antes de cambiar tenant, migraciones o esquema. La app ya expone Drizzle Studio (`useDrizzleStudio(expoDb)` en `App.tsx`).
- Herramientas de medicion: `SELECT typeof(col) ...` revela la clase de almacenamiento real (integer/text/null); descomponer el `WHERE` en conteos por clausula aisla cual filtra de mas; `query.toSQL()` muestra el SQL y params compilados por Drizzle.
- Un `tsc --noEmit` verde NO valida persistencia: confirma siempre con consulta SQLite o flujo manual.

---

## UI y estilos

- Usa componentes existentes antes de crear nuevos.
- Mantener estilos separados de funcionalidad en pantallas nuevas o cambios sustanciales.
- Usa `src/styles/theme.ts`, `src/styles/scaling.ts` y helpers existentes.
- Pantallas operativas deben ser densas, claras y faciles de usar en campo.
- Estados obligatorios: loading, empty, error, offline, tenant requerido y datos desactualizados cuando aplique.
- No pongas logica de negocio en archivos de estilos ni estilos extensos dentro de screens.

---

## Patrones preferidos

- **Repository/Service layer:** API, DB y sync fuera de screens.
- **Coordinator:** para orquestar sync o flujos de multiples recursos.
- **Facade:** cuando una pantalla necesite una operacion compuesta como preparar tenant offline.
- **Strategy:** para variantes por tenant, mapa, geografia o reglas de validacion.
- **Custom hooks:** para estado de UI reutilizable y suscripciones.
- **Idempotent upsert:** para sincronizacion local.

---

## Definition of Done

Una tarea esta terminada cuando pasa lo siguiente.

### Codigo

- [ ] Nombres descriptivos, sin `data`, `res`, `temp`, `aux` ambiguos.
- [ ] Sin logica duplicada; si se repite 2 veces, se evalua abstraer.
- [ ] Responsabilidad unica por screen/component/hook/service/repository.
- [ ] Sin llamadas API directas desde screens nuevas.
- [ ] Sin `console.log` olvidados.
- [ ] Sin magic strings/numbers; usar constantes nombradas.
- [ ] Estilos separados cuando el archivo crece o ya mezcla responsabilidades.

### Async / errores

- [ ] Todo fetch maneja status no OK, red, timeout o payload inesperado.
- [ ] Ningun `catch` vacio ni error silenciado.
- [ ] Errores criticos se comunican al usuario con mensaje claro.
- [ ] Operaciones background no rompen el flujo principal si son diferibles.

### Offline / sync

- [ ] Funciona sin internet cuando el caso de uso lo requiere.
- [ ] No cruza datos entre tenants.
- [ ] Usa manifest/version/since antes de sync masivo.
- [ ] Upserts locales idempotentes.
- [ ] Borradores locales y pendientes de sync no se pierden.

### DB / storage

- [ ] Datos persistentes de dominio en SQLite/Drizzle.
- [ ] AsyncStorage solo para valores pequenos y caches con scope claro.
- [ ] Tokens sensibles no se expanden a storage inseguro sin justificacion.
- [ ] Payloads grandes no se guardan duplicados.
- [ ] Indices considerados para filtros frecuentes.

### UI / UX

- [ ] Estados loading, empty, error y offline cubiertos.
- [ ] No hay texto o controles superpuestos.
- [ ] La UI respeta tema, espaciado y componentes existentes.
- [ ] Flujos de campo son claros con conectividad intermitente.

### Verificacion

- [ ] TypeScript revisado cuando hay cambios TS.
- [ ] Flujo manual probado cuando afecta navegacion, login, tenant, registro, mapa o sync.
- [ ] Consultas SQLite verificadas cuando cambia persistencia.
- [ ] Payload/peso medido cuando el objetivo es performance de red.

---

## Lo que NO hacer

- No introducir dependencias sin consultar.
- No optimizar sin medicion previa.
- No guardar `boundary_geojson` completo en AsyncStorage.
- No hacer sync masivo si hay versionado incremental disponible.
- No mezclar tenant activo con tenant seleccionado local.
- No poner API/DB directamente en screens nuevas.
- No mezclar estilos extensos y funcionalidad en el mismo archivo.
- No usar caches globales sin scope por tenant.
- No borrar datos locales pendientes durante login, logout o cambio de tenant sin plan explicito.
- No comparar flags booleanos en SQL crudo con `COALESCE(col,0)=0` directo; usar `CAST(... AS INTEGER)` por la afinidad TEXT/INTEGER de columnas creadas en runtime.
- No dar por resuelto un bug de persistencia/visibilidad solo con `tsc`; medir en SQLite (typeof/toSQL/Drizzle Studio) o flujo manual.
- No commitear `.env`, tokens, credenciales o datos sensibles.
- No hacer `force push` a `main`.
