# Drizzle ORM y sincronización de datos (offline-first)

> Actualizado el 18 de octubre de 2026. La versión anterior describía un `DatabaseProvider` con
> `useDatabaseMigration`, un script `db:generate` que ejecutaba `drizzle-kit generate` y una función
> `syncApiToDb()` que borraba y reinsertaba árboles; nada de eso existe ya. La inicialización y la
> migración en dispositivo se detallan en [implementacion_sqlite.md](./implementacion_sqlite.md).

## 1. Resumen

Toda la persistencia local usa SQLite (`expo-sqlite`) con Drizzle. AsyncStorage se reserva para
datos pequeños: sesión, tenant activo, versiones de sync y preferencias. No guardar GeoJSON ni
listas grandes en AsyncStorage.

## 2. Esquema (`src/db/schema/`)

| Archivo | Tablas principales |
|---|---|
| `arbol.ts` | `tb_arbol` (espejo por tenant: `tenantId`, `estadoRegistro`, `observacionesRevision`, `comentario`, códigos Plus Code, `eventId`…) |
| `caracteristica.ts` | `tb_meta_caracteristica`, `tb_caracteristica` (EAV: lng=2, lat=3, DAP=5, HT=6…) |
| `categorias.ts` | `tb_categoria`, `tb_tipo_categoria` |
| `descripciones.ts` | `tb_conservacion_uicn`, `tb_procedencia`, `tb_habito_crecimiento`, `tb_descripcion_especie` |
| `especie.ts` / `familia.ts` | `tb_especie`, `tb_familia` |
| `extras.ts` | `tb_inconveniente`, `tb_pseudonimo`, `tb_favorito_arbol`, `tb_formula`, `tb_grupo_medicion`, `tb_servicio_ecosistemico` |
| `geografia.ts` | `tb_provincia`, `tb_canton`, `tb_canton_tenant`, `tb_parroquia` |
| `sitio.ts` | `tb_sitio`, `tb_tipo_sitio`, `tb_tipo_zona`, `tb_sitio_tenant`, `tb_sitio_seccion` |
| `usuario.ts` | `tb_tipo_solicitado`, `tb_rol`, `tb_tenant`, `tb_usuario`, `tb_user_tenant_local` |
| `local_drafts.ts` | Registros del usuario (`tb_arbol_local` y relacionadas) |
| `syncSkip.ts` | `tb_arbol_sync_skip` |
| `publicCache.ts` | `tb_public_tree_location_cache` |
| `views.ts` | `vw_location` |

Traducciones de tipos MySQL → SQLite usadas: `INT AUTO_INCREMENT` → `integer().primaryKey({ autoIncrement: true })`,
`CHAR(36)` → `text()`, `BIT(1)` → `integer({ mode: 'boolean' })`, `TIMESTAMP` → `integer({ mode: 'timestamp' })`,
`DECIMAL/FLOAT` → `real()`, `ENUM` → `text({ enum: [...] })`.

## 3. Herramientas

- `drizzle.config.ts`: esquema `./src/db/schema.ts`, salida `./src/db/migrations`, dialecto `sqlite`,
  driver `expo`.
- `npx drizzle-kit generate`: genera SQL de migración en `src/db/migrations/`.
- `npm run db:generate` → `tsx scripts/generate-db.ts`: aplica esas migraciones sobre una base nueva con
  better-sqlite3, importa `src/assets/bd/noviembre_20.sql` y escribe `assets/arbolec.db`.
- En el dispositivo el esquema lo mantiene `runtimeMigration.ts` (reflexión del esquema Drizzle), no
  las migraciones SQL.

## 4. Sync servidor → SQLite (`src/sync/`)

1. `SyncCoordinator.sync(resources?)` descarga `GET /sync/manifest` (versión, `updatedAt` y `count`
   por recurso).
2. Compara con `LocalVersionStore` (AsyncStorage `@arbolec:sync_versions`; `trees` se guarda por
   tenant como `trees:tenant:<id>`) y selecciona los recursos vencidos, expandiendo dependencias:

   | Recurso | Depende de |
   |---|---|
   | `species` | `families` |
   | `pseudonyms` | `species` |
   | `site_tenants` | `sites`, `zone_types`, `site_types` |
   | `site_sections` | `site_tenants` |
   | `category_types` | `categories` |
   | `trees` | `species`, `sites`, `site_tenants`, `site_sections` |

3. Cada repositorio (`src/sync/repositories/*Repository.ts`, contrato `SyncableRepository`) pide
   `?since=<updatedAt local>` (o todo en sync completo) y hace upsert en SQLite.
4. `TenantTreeRepository` (`GET /tree/tenant-locations`) persiste árboles, coordenadas, DAP/HT y
   estado; aplica bajas (`habilitado=false`, `deleted_at`) y **omite** los árboles cuya especie o
   sección no existe localmente, registrándolos en `tb_arbol_sync_skip` en vez de abortar.
5. `SyncEventBus` notifica el progreso a la UI.

### Contratos de versión (`LocalVersionStore.ts`)

- `TREE_CONTRACT_VERSION` (hoy `tenant_locations_v12`): al cambiar los campos del payload de árboles se
  incrementa, lo que borra las versiones locales de `trees` y fuerza un re-pull completo **una sola
  vez**. Sin el incremento, las instalaciones existentes nunca reciben el campo nuevo. Si el campo
  depende de un cambio del backend, desplegar el backend antes de distribuir la app.
- `FK_CHAIN_CONTRACT_VERSION` (hoy `v2`): invalida toda la cadena FK (familias → … → trees).

## 5. Lectura en pantallas

Mapa, dashboard, lista de árboles y "Por Corregir" leen SQLite. Ver
[estrategia_datos_local_first.md](./estrategia_datos_local_first.md).

## 6. Envío de registros (SQLite → servidor)

Ver [registro_local_arboles.md](./registro_local_arboles.md) y
[REGISTRO_ONLINE_ARBOLES.md](./REGISTRO_ONLINE_ARBOLES.md).
