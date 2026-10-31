# Implementación de Base de Datos Local (SQLite)

> Actualizado el 30 de octubre de 2026 contra el código actual. El APK ya no lleva base ni seed.

## 1. Tecnologías

- **expo-sqlite**: driver nativo; base `arbolec.db` en `documentDirectory/SQLite/`.
- **drizzle-orm**: esquema tipado y consultas (`drizzle-orm/expo-sqlite` en la app).
- **drizzle-kit** + **better-sqlite3**: ya no intervienen en el arranque ni en el APK.

## 2. Archivos

| Archivo | Responsabilidad |
|---|---|
| `src/db/schema/*.ts` + `src/db/schema.ts` | Definición Drizzle de tablas y vistas (reexportadas por `schema.ts`). |
| `src/modules/database/config.ts` | `expoDb`, `db`, `getDb()`, `refreshDatabaseConnection()` e `initializeDatabase()`. |
| `src/db/runtimeMigration.ts` | Sincroniza el esquema real con Drizzle en cada arranque (columnas e índices). |
| `src/db/index.ts` | `runRuntimeMigrations(expoDb)`, envoltorio de `runSchemaSyncMigrations`. |
| `src/db/dataMigrations/legacySchemaGuard.ts` | Reconstruye el espejo de un APK anterior a `idSitioSeccion`, sin tocar el trabajo local. |
| `src/db/dataMigrations/purgeBundledData.ts` | Purga única de lo que llegó en APK anteriores (marca `f0_bundled_data_v1`). |
| `src/sync/services/publicCatalogBootstrap.ts` | Descarga los catálogos públicos del primer arranque y decide si la app puede abrir. |
| `src/sync/services/MetaFeatureCatalogService.ts` | Descarga `tb_meta_caracteristica`, que el manifest no versiona. |
| `drizzle.config.ts` / `src/db/migrations/` | Migraciones SQL de drizzle-kit. La app no las ejecuta. |

## 3. Arranque (`App.tsx`)

```typescript
await initializeDatabase();
runRuntimeMigrations(expoDb);
await purgeBundledData(expoDb); // una sola vez, con todas las tablas ya creadas
refreshDatabaseConnection(); // vacía la caché de sentencias preparadas tras cambios de esquema
```

Mientras tanto se muestra `LaunchBackground`. No existe un `DatabaseProvider` ni se usa
`useMigrations` de Drizzle en el dispositivo.

Después, `FirstRunGate` retiene la navegación hasta que hay catálogos públicos locales (ver
[Primer arranque](#primer-arranque)).

### `initializeDatabase()`

1. Cierra la conexión abierta al cargar el módulo y abre una nueva (en Android con New Architecture
   el handle inicial puede ser inválido). El archivo nace vacío: no se copia ninguna base.
2. `PRAGMA foreign_keys = ON` y `runLegacySchemaGuard`: un `tb_arbol` con `idSitio` y sin
   `idSitioSeccion` se borra junto con catálogos y geografía, y se fuerza una descarga completa.
3. `ALTER TABLE` idempotentes para columnas de tablas del servidor, y creación de las tablas `_local`
   y `tb_user_tenant_local`. Sobre un archivo vacío los `ALTER` no hacen nada: esas tablas las crea
   `runSchemaSyncMigrations`.

### `runSchemaSyncMigrations()` (`runtimeMigration.ts`)

- Recorre `SCHEMA_TABLES`, todas las tablas que la app consulta salvo `tb_user_tenant_local`. Obtiene
  las columnas esperadas con `getTableConfig` de Drizzle y las compara con `PRAGMA table_info`.
- Crea las tablas que faltan con sus `DEFAULT`, sin FK. Es el único origen del esquema.
- Aplica `ALTER TABLE ... ADD COLUMN` para las columnas que faltan y después `ensureIndexes`. Si se
  crea alguna tabla, los índices corren aunque el hash coincida.
- Guarda un hash del esquema para no repetir la verificación si no cambió.
- Tipos: `integer()` plano → afinidad INTEGER, `text()` → TEXT. Las columnas booleanas añadidas
  por ALTER en instalaciones antiguas pueden tener afinidad TEXT: en SQL crudo usar
  `CAST(COALESCE(col, 0) AS INTEGER)`.

## 4. Cómo cambiar el esquema

1. Editar el archivo correspondiente en `src/db/schema/`.
2. Si la tabla es nueva, añadirla a `SCHEMA_TABLES` (`runtimeMigration.ts`): sin eso no existe en
   ningún teléfono. Los nombres de índice son globales en SQLite: un nombre repetido en otra tabla no
   da error, pero el índice no se crea.
3. Si el dato llega por sync, subir el contrato de versión correspondiente en
   `src/sync/LocalVersionStore.ts` (ver [BD_DOCUMENTATION.md](./BD_DOCUMENTATION.md)).
4. Nunca hacer `DROP` de tablas con datos del usuario: comprobar `COUNT(*)` y migrar con `ALTER`.
5. No empaquetar datos: `metro.config.js` no admite `.db` ni `.sql` como assets, y
   `npm run verify:artifact` rechaza un artefacto que los lleve.

## Primer arranque

Los datos llegan en tres momentos, nunca en el APK:

| Momento | Qué llega | Disparador |
|---|---|---|
| A, sin sesión | `families`, `species`, `pseudonyms`, `categories`, `category_types`, `zone_types`, `site_types` y metacaracterísticas | `FirstRunGate` y `SyncProvider` (al montar, al recuperar la red y al volver a primer plano) |
| B, login | Asignaciones, fila de `tb_tenant` y límite del tenant activo, con `ensureTenantBoundaryCached` | Login, Splash y Configuración |
| C, «Preparar tenant» | Sitios, secciones, árboles, límite y mapa offline | Acción de la persona |

- **Sin catálogos y sin red** la app muestra «Conéctate para la primera configuración», con Reintentar y
  reintento automático al volver la red. Una instalación con catálogos nunca se bloquea.
- `sites` queda fuera del momento A: `GET /site` no filtra los tenants privados.
- El **límite** nunca se anula al cambiar `mapVersion`. Se guarda con su `boundaryVersion` y solo se
  reemplaza cuando la descarga nueva termina bien. «Preparar tenant» falla si no hay ningún límite.

## Purga única (`purgeBundledData`)

Corre tras la migración runtime. Si algo falla no escribe la marca y reintenta en el siguiente arranque.

- **Borra:** `tb_usuario`, `tb_rol`, `tb_tipo_solicitado`, `vw_location`, `__drizzle_migrations` y las
  tablas sin uso. Si apareciera otra FK hacia la identidad, anonimiza `tb_usuario` en vez de borrarla.
- **Fuera de alcance:** árboles, secciones y sitio-tenants de tenants que no estén sincronizados,
  asignados, seleccionados ni con trabajo local. Invalida sus versiones para que el sync los vuelva a pedir.
- **Restos del seed:** `tb_inconveniente`, geografía, metas distintas de 2, 3, 5 y 6, e `idParroquia`.
- **No toca:** tablas `_local`, cola de estado, `tb_arbol_sync_skip`, `tb_user_tenant_local`,
  `_schema_version`, `tb_tenant`, fotos, paquetes de mapa ni AsyncStorage (salvo esas versiones).
- **`prioridadAtencion` se conserva:** el sync no la trae y una edición sin red la reenvía al servidor.
- Usa `secure_delete` y vuelca el WAL: lo borrado no queda legible en el archivo.

## 5. Grupos de tablas

- **Espejo del servidor** (las escribe el sync): `tb_arbol`, `tb_caracteristica`, `tb_inconveniente`,
  `tb_familia`, `tb_especie`, `tb_pseudonimo`, `tb_sitio`, `tb_sitio_tenant`, `tb_sitio_seccion`,
  `tb_tipo_sitio`, `tb_tipo_zona`, `tb_categoria`, `tb_tipo_categoria`, `tb_tenant`, geografía, etc.
- **Registros del usuario** (`src/db/schema/local_drafts.ts`): `tb_arbol_local`, `tb_sitio_local`,
  `tb_caracteristica_local`, `tb_inconveniente_local`, `tb_arbol_detalle_local`,
  `tb_tree_status_change_local`. Ver [registro_local_arboles.md](./registro_local_arboles.md).
- **Soporte**: `tb_user_tenant_local` (tenants del usuario), `tb_arbol_sync_skip` (árboles omitidos
  por FK ausente), `tb_public_tree_location_cache` (modo público).
- Vista `vw_location` (`views.ts`): coordenadas pre-calculadas desde `tb_caracteristica`.

## 6. Consultar

```typescript
import { getDb } from '@modules/database/config';
import { tb_arbol } from '@db/schema';
import { eq } from 'drizzle-orm';

const arbol = await getDb().select().from(tb_arbol).where(eq(tb_arbol.codigo, codigo));
```

Usar `getDb()` (o el `db` exportado) **después** del arranque: `initializeDatabase()` reemplaza la
conexión.
