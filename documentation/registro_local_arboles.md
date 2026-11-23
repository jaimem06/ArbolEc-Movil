# Registro local de árboles (offline)

> Actualizado el 18 de octubre de 2026. La versión anterior describía características e inconvenientes
> como filas clave-valor y una tabla `tb_pseudonimo_local`; hoy se guardan como un JSON por árbol y la
> tabla de pseudónimos local no existe. El paso a paso del guardado está en
> [FLUJO_TECNICO_GUARDADO_LOCAL.md](./FLUJO_TECNICO_GUARDADO_LOCAL.md).

## 1. Objetivo

Guardar en el dispositivo todo lo que el usuario registra o edita y enviarlo al servidor cuando haya
conexión, sin perder datos y sin mezclar tenants.

## 2. Esquema (`src/db/schema/local_drafts.ts`)

### `tb_arbol_local`

- Identidad: `idInterno` (PK autoincremental), `id_a` (UUID generado en el móvil; también es el
  `clientRequestId` de idempotencia), `remoteTreeId` (id del servidor cuando ya existe allí).
- Datos: `codigo`, `colectorRegistro`, `idEspecie` (0 si la especie es nueva), `especie_nombre`,
  `familia_nombre`, `nombre_comun`, `comentario`, `vivo`, `estadoRegistro`, `observacionesRevision`,
  `referencia_ubicacion`, `prioridadAtencion`, `duracionRegistroSeg`.
- Fotos: `foto` (JSON de URIs locales persistidas), `principalPhotoUri`, `syncedPhotoUris`,
  `photoUploadState`, `photoOnlyUpdate`.
- Códigos Plus Code: `googleCode`, `googleCodeSuffix`, `codigoTemporal`, `codigoFinal`, `codeMode`,
  `codigoAnterior`.
- Tenant y modo prueba: `tenantId` (obligatorio al guardar), `eventId` (solo en modo prueba).
- Estado de envío: `syncStatus`, `sincronizado`, `fechaSincronizacion`, `retryCount`, `lastSyncError`,
  `nextRetryAt`, `exportedAt`.
- Ediciones de árboles del servidor: `adoptedForEdit` (edición normal), `fromCorrection` y
  `correccion*` (flujo "Por Corregir").

### Tablas relacionadas

| Tabla | Contenido |
|---|---|
| `tb_sitio_local` | Un sitio por árbol (`idArbol` = `id_a`): `nombre`, `acronimoSitio`, `idTipoZona` (eje verde), `idTipoSitio` (emplazamiento). |
| `tb_caracteristica_local` | Una fila por árbol con `contenido` JSON: `lat`, `lng`, `altitud`, `cap`, `dap`, `ht`, `hc`, `copaNS`, `copaEW`, `bifurcaciones`, `inclArbol`, `compInclArbol`, `follaje`, `madurez`, `floracion`, `fructificacion`, `fusteRectitud`, `espaciamiento`, ids de zona/sitio y nombres de taxonomía nueva. |
| `tb_inconveniente_local` | Una fila por árbol con `contenido` JSON: calidades fitosanitarias (`calidadRaiz`…`calidadCopa`), riesgos (`rsgo*`, `riesgoOtros`), `enfermedades`, `ubicEnfermedades`, `plagas`, `ubicPlagas`, `problemasFisicos`, `nivelRiesgoGeneral`, `acciones`. |
| `tb_arbol_detalle_local` | Caché del detalle completo de árboles del servidor descargados para editar (`detalleForm` JSON, URLs de fotos). Desde el 17-nov-2026 también alimenta "Más info" de Mis Registros (`getDetailFieldsMap` → `mapFormToRecordFields`): al expandir una tarjeta de servidor sin ficha se descarga sola con conexión (`handlePrepareTreeDetail(item, { silent: true })`); sin conexión la tarjeta muestra lo que el espejo tiene (`getMirrorDetailFieldsMap`) y un aviso de ficha parcial. |
| `tb_tree_status_change_local` | Cola offline de deshabilitar/rehabilitar árboles del servidor. |

Los nombres comunes nuevos se insertan directamente en el catálogo `tb_pseudonimo` con id negativo
(`insertLocalCommonName`, `localSelectService.ts`). Los catálogos con id negativo son "no confirmados":
se pueden renombrar o eliminar localmente y el envío los recrea por nombre en el servidor.

## 3. Estados de envío (`syncStatus`)

| Estado | Significado |
|---|---|
| `pending_draft` | Borrador incompleto guardado por el usuario; no se envía automáticamente. |
| `pending_full` | Registro nuevo completo pendiente de enviar. |
| `pending_update` | Edición de un árbol que ya existe en el servidor (`remoteTreeId`). |
| `pending_photos` | El árbol ya está en el servidor; faltan fotos por subir. |
| `synced` | Enviado. |

## 4. Servicio (`RegisterTree/data/localTreeService.ts`)

- **Guardar**: `saveLocalTree` (`pending_full` o `pending_draft`), `saveSyncedLocalTree`,
  `savePhotoUploadPendingTree`, `adoptRemoteTreeForEdit` (`pending_update`). Lanzan
  `MissingActiveTenantError` si no hay tenant activo y `CrossTenantTreeError` si el árbol pertenece
  a otro tenant.
- **Leer**: `getLocalTrees(tenantId)` filtra por tenant activo, excluye filas de corrección y árboles
  cuyo dueño en `tb_arbol` es otro tenant, une `tb_sitio_local` y la taxonomía, y parsea los JSON
  para la UI de "Mis Registros" (incluye `syncHealth` derivado de los reintentos).
- **Enviar**: `syncLocalTree(idInterno)`, invocado por `SyncManager` (automático, reintento manual y
  tarea en segundo plano). Según `syncStatus`:
  - `pending_full` → `submitFullRegistration` (`POST /tree/register-complete`) con el `id_a` como
    `clientRequestId`; si fallan solo las fotos queda `pending_photos`.
  - `pending_update` → `updateTree` (`TreeApiService`) enviando solo los campos cambiados y
    reconciliación de fotos.
  - `pending_photos` → subida de fotos pendientes.
  - Antes del envío, `resolveTreeTaxonomyForSync` ancla especie/familia por nombre.
- **Reintentos**: `treeSyncRetryService` (máx. 5, backoff con `nextRetryAt`); `classifySyncError`
  marca como terminales los errores que no deben reintentarse (p. ej. 409 de coordenada duplicada,
  403 de tenant).
- **Otros**: `deleteLocalTree`, `getLocalTreeForExport` + `markLocalTreeExported` (exportar JSON
  desde "Mis Registros"), `reorganizeLocalDrafts` (sufijos de código entre borradores de la misma celda
  Plus Code), `cleanOldSyncedTrees`.

## 5. Pruebas de contrato (`scripts/optimization/tree-registration-contract.test.cjs`)

Ejecuta el código real de `registerService`, `localTreeService` y `TreeApiService` sobre una base
SQLite creada con la migración runtime y un backend simulado con las rutas y respuestas de la API
(`develop`, con permisos por asignación, y producción `main`, mayo de 2026; el alta es idéntica en
ambas). Cubre: alta en línea (`register-complete` + subida multipart con `principalIndex`), borrador
sin conexión → `pending_full` → `synced` con el código del servidor y promoción del sitio, fallo de
fotos → `pending_photos` → reintento sin duplicar la subida ni repetir `register-complete`, edición
(`update-tree` sin `siteSectionId`, `register-site` con `tenantId`, features e inconvenientes) y los
rechazos 422 `registerNotAllowed`, 409 `duplicateLiveCoordinate`, 403 `outside_area` y 403
`updateNotAllowed` clasificados como terminales por `classifySyncError`.

Campos obligatorios y pantalla (21-nov-2026): `requiredFields.ts` exigía `inclArbol` y `compInclArbol`
(inclinación de fuste en grados y compensación en metros) desde octubre, pero el paso de Mediciones
había perdido esos inputs en el refactor de bifurcaciones de junio: el modal de "campos obligatorios
incompletos" los pedía siempre y no se podía registrar ningún árbol. Se restauraron en
`StepAdvanceMeasurement` (celular y tablet) y en la revisión final; la prueba
`register-required-fields-rendered.test.cjs` comprueba que cada obligatorio tenga un control.

Guard de punto ocupado (`duplicateCoordinateService`, 21-nov-2026): la coordenada se filtra en SQL
con subconsultas escalares sobre `tb_caracteristica` y `BETWEEN ± 1e-6°`; antes traía todos los
árboles vivos del tenant (JOIN + GROUP BY) y comparaba en JavaScript en cada toque de "Registrar".
Prueba: `tree-duplicate-coordinate.test.cjs`.
