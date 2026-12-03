# Mapa: implementación y funcionamiento

> Actualizado el 18 de octubre de 2026. La versión anterior describía un único pack offline de Loja
> (`Loja_Offline`) descargado desde el paso de ubicación del registro con `downloadMap(...)`. Hoy el
> pack es **por tenant** y se descarga desde Configuración al preparar el tenant para campo.

## 1. Objetivos

1. Vista satelital apta para identificar árboles en campo.
2. Uso offline con un pack de Mapbox del área del tenant activo.
3. Una sola fuente para centro, bounds y límites del área (tenant, con Loja como respaldo).
4. Límites y etiquetas visibles en el mapa principal y en el modal de ubicación.

## 2. Archivos

| Archivo | Responsabilidad |
|---|---|
| `src/utils/lojaGeoConfig.ts` | `LOJA_GEOJSON` (`src/assets/geo/loja.geojson`), `getGeoJsonBounds()`, `getGeoJsonCenter()`, `LOJA_BOUNDARY_LAYER_STYLES`. Respaldo cuando no hay datos del tenant. |
| `src/utils/tenantMapConfig.ts` | `TenantMapConfig` (`tenantId`, `tenantSlug`, `center`, `bounds`, `boundaryGeoJson`, `mapVersion`, `packName`), `getCurrentTenantMapConfig()`, `syncTenantBoundaryFromApi()` (`GET /tenants/:slug/boundary` → `tb_tenant.boundary_geojson`), `getTenantOfflinePackName()`, `TENANT_BOUNDARY_LAYER_STYLES`. |
| `src/utils/offlineMapService.ts` | `OFFLINE_MAP_CONFIG`, `getOfflineMapPackVersion()`, `isPackUsable()`, `OfflineMapService.prepareTenantOffline / checkPackExists / deletePack`. |
| `src/modules/auth/data/tenantPreparationService.ts` | `prepareForField(tenant)`: pack offline + `preloadTenantLocationsForOffline`. Lo invoca `SettingsScreen`. |
| `src/components/MapComponent/MapComponent.tsx` | MapView reutilizable (incluido el mapa colaborativo): cámara, marcadores, límites, ubicación, detalle (`TreeDetailBottomSheet`), medición. |
| `src/modules/map/presentation/screens/MapScreen.tsx` | Mapa de la pestaña principal (inventario y modo público): estilo, iluminación, conectividad y forzado del estilo offline. |
| `src/modules/drawer/presentation/screens/RegisterTree/components/MapModal.tsx` | Selección precisa de coordenadas en el registro. |
| `src/modules/drawer/presentation/screens/RegisterTree/steps/1_StepLocation/StepLocation.tsx` | Mini mapa de vista previa; indica si existe el pack offline del tenant. |
| `src/utils/mapService.ts` | Ubicaciones y dashboard desde SQLite (ver `estrategia_datos_local_first.md`). |
| `src/utils/geoBoundaryUtils.ts` | Validación y normalización de límites GeoJSON, `isPointInsideBoundary` (punto dentro del área del tenant). |
| `src/components/MapComponent/treeLayerStyles.ts` | Colores, radio y borde de marcadores por tipo y zoom. |

## 3. Configuración del mapa por tenant

`getCurrentTenantMapConfig()` arma la configuración desde el tenant activo (AsyncStorage
`selectedTenant` / `selectedTenantId`) y `tb_tenant` (bounds, centro, `boundary_geojson`,
`fecha_actualizo` como `mapVersion`). Sin datos del tenant y con `allowDefaultFallback` usa Loja
(`mapVersion: 'default-loja'`); con el fallback desactivado devuelve una configuración "unresolved".

`packName = getTenantOfflinePackName(slug, id)` → `tenant_<slug>_offline`.

## 4. Pack offline (`offlineMapService.ts`)

`OFFLINE_MAP_CONFIG`:

| Clave | Valor | Uso |
|---|---|---|
| `STYLE_URL` | `Mapbox.StyleURL.SatelliteStreet` | Render y descarga |
| `MIN_ZOOM` / `MAX_ZOOM` | 5 / 22 | Rango de visualización |
| `OFFLINE_MIN_ZOOM` / `OFFLINE_MAX_ZOOM` | 12 / 22 | Rango descargado |
| `VERSION` | 7 | Parte de la versión del pack |

`getOfflineMapPackVersion(mapVersion)` combina `offline-v<VERSION>`, el rango de zoom, el estilo y la
versión de mapa del tenant. Cambiar cobertura, zoom o estilo exige subir `VERSION` para no reutilizar
packs con otra calidad.

`prepareTenantOffline(input, onProgress)`:

1. Calcula los bounds del tenant.
2. **Elimina todos los packs excepto el del tenant** (`deleteAllPacksExcept`): solo se conserva un
   pack a la vez.
3. Si ya existe un pack con la misma versión, lo reutiliza (`reused: true`).
4. Si no, crea el pack con `offlineManager.createPack` e informa el progreso.

`checkPackExists(name, expectedVersion, expectedStyle)` usa `isPackUsable`: un pack de otra versión o
estilo cuenta como inexistente.

`OFFLINE_MAX_ZOOM = 22` es intencional para trabajo de campo. Para acortar la descarga, reducir el área
(por zona o sitio) antes que bajar el zoom.

## 5. Pantallas

### `MapScreen`
1. Obtiene la configuración del tenant.
2. Consulta `NetInfo` y `checkPackExists(packName, versión, estilo)`.
3. Si **no hay conexión** y **existe el pack**, fuerza el estilo offline; al reconectar restaura el
   estilo preferido.
4. En modo público y sin conexión vacía las ubicaciones públicas y marca el selector como offline.

### `MapComponent`
- Cámara inicial desde la configuración del tenant (override con `initialCenter` / `initialZoom`).
- Capa de límites con `boundaryGeoJson` y `TENANT_BOUNDARY_LAYER_STYLES`.
- Marcadores: una sola capa cuyos `interpolate` por zoom están al tope y los `case` por tipo como
  salidas (una expresión `['zoom']` no puede anidarse dentro de `case`).
- Es compartido por el mapa colaborativo: evitar meter lógica de una pantalla concreta.

### `MapModal` y `StepLocation`
Usan el mismo estilo y rango de zoom que `OFFLINE_MAP_CONFIG` y los mismos límites. `StepLocation`
solo comprueba si existe el pack del tenant; ya no descarga mapas.

## 6. Flujo de punta a punta

1. El usuario activa un tenant en Configuración.
2. Pulsa "Preparar tenant para campo": se descarga o reutiliza el pack y se sincronizan catálogos y
   árboles a SQLite.
3. Sin conexión, `MapScreen` cambia al estilo offline si el pack existe; los marcadores salen de SQLite.
4. Al volver la conexión se restaura el estilo preferido.

## 7. Mantenimiento

1. Si cambia el GeoJSON de respaldo de Loja, validar la propiedad `NOMBRE` usada por las etiquetas.
2. Si cambia cobertura, zoom o estilo del pack, incrementar `OFFLINE_MAP_CONFIG.VERSION`.
3. El estilo 3D (`src/utils/mapStyles.ts`) pertenece a la misma cuenta Mapbox que el token del `.env`.
4. Validar en dispositivo: preparación, modo avión, render, reconexión y cambio de tenant (que borra
   el pack anterior).
