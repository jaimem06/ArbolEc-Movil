# Estrategia de datos offline-first

> Actualizado el 18 de octubre de 2026. La versión anterior describía un patrón "intentar SQLite y,
> si está vacío, llamar a la API, y como último recurso AsyncStorage". Hoy las listas y el mapa leen
> **solo** SQLite, y el sync en segundo plano es quien la mantiene actualizada.

## 1. Principio

1. El servidor alimenta SQLite mediante el sync (`SyncCoordinator`, ver
   [BD_DOCUMENTATION.md](./BD_DOCUMENTATION.md)).
2. Las pantallas leen SQLite, con o sin conexión.
3. Lo que el usuario crea o edita se guarda primero en SQLite y se envía después
   ([registro_local_arboles.md](./registro_local_arboles.md)).

No se usa AsyncStorage como caché de ubicaciones ni de GeoJSON; solo para claves pequeñas
(sesión, tenant activo, versiones de sync, metadatos de preparación, recientes de los selectores).

## 2. Cómo se aplica

| Dato | Origen | Detalle |
|---|---|---|
| Marcadores del mapa y dashboard | SQLite | `mapService.fetchTrees` / `fetchDashboardData` / `fetchLocalTreeLocations(tenantId)` sobre `tb_arbol` + `tb_caracteristica`; los registros propios se añaden con `fetchLocalDraftLocations` y `mergeTreeLocationsWithLocalMarkers`. Caché en memoria por tenant (`invalidateDashboardCache`). |
| Lista de árboles | SQLite | `treeListService.fetchTreeData`, sin fallback al servidor. |
| Mis Registros | SQLite | `localTreeService.getLocalTrees(tenantId)`. |
| Por Corregir | SQLite | `correctionsService` sobre `tb_arbol` (`estadoRegistro = 'en_revision'`). |
| Catálogos de los selectores | SQLite | `localSelectService` / `RegisterCatalogsContext`. |
| Detalle de un árbol (bottom sheet) | API → SQLite | `mapService.fetchTreeDetailById`: marcadores `local:<id_a>` se resuelven desde `tb_arbol_local`; para los demás, con conexión se pide `GET /feature/:id` y, si falla o no hay red, `fetchLocalTreeDetailById` arma el detalle desde SQLite (en modo público no hay fallback local). |
| Mapa base | Pack offline Mapbox | Por tenant; ver [MAPA_IMPLEMENTACION_Y_FUNCIONAMIENTO.md](./MAPA_IMPLEMENTACION_Y_FUNCIONAMIENTO.md). |

## 3. Preparación para campo

Seleccionar un tenant solo activa el JWT. "Preparar tenant para campo" (`TenantPreparationService`)
descarga el pack offline y ejecuta `preloadTenantLocationsForOffline(tenantId)` (sync de catálogos y
`trees`). Hasta entonces el mapa y la lista del tenant pueden estar vacíos. Ver
[OPTIMIZACION_LOGIN_TENANT.md](./OPTIMIZACION_LOGIN_TENANT.md).

## 4. Reglas para código nuevo

- Leer de SQLite en la UI; no llamar a la API desde una pantalla para obtener listas.
- Si un dato nuevo debe estar disponible offline, añadirlo al payload del sync, persistirlo en el
  repositorio correspondiente y subir el contrato de versión.
- Filtrar siempre por el tenant activo.
