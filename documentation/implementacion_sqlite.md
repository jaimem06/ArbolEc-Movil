# Implementación de Base de Datos Local (SQLite)

> Actualizado el 18 de octubre de 2026 contra el código actual.

## 1. Tecnologías

- **expo-sqlite**: driver nativo; base `arbolec.db` en `documentDirectory/SQLite/`.
- **drizzle-orm**: esquema tipado y consultas (`drizzle-orm/expo-sqlite` en la app).
- **drizzle-kit** + **better-sqlite3**: solo en la PC de desarrollo, para generar la base pre-poblada.

## 2. Archivos

| Archivo | Responsabilidad |
|---|---|
| `src/db/schema/*.ts` + `src/db/schema.ts` | Definición Drizzle de tablas y vistas (reexportadas por `schema.ts`). |
| `src/modules/database/config.ts` | `expoDb`, `db`, `getDb()`, `refreshDatabaseConnection()` e `initializeDatabase()`. |
| `src/db/runtimeMigration.ts` | Sincroniza el esquema real con Drizzle en cada arranque (columnas e índices). |
| `src/db/index.ts` | `runRuntimeMigrations(expoDb)`, envoltorio de `runSchemaSyncMigrations`. |
| `src/modules/database/services/SeedService.ts` | Siembra desde `src/assets/bd/data_sqlite.sql` si la tabla de árboles está vacía o no existe. |
| `scripts/generate-db.ts` | Genera `assets/arbolec.db` desde el dump MySQL `src/assets/bd/noviembre_20.sql`. |
| `drizzle.config.ts` / `src/db/migrations/` | Migraciones SQL de drizzle-kit, usadas por `generate-db.ts`. |

## 3. Arranque (`App.tsx`)

```typescript
await initializeDatabase();
runRuntimeMigrations(expoDb);
refreshDatabaseConnection(); // vacía la caché de sentencias preparadas tras cambios de esquema
```

Mientras tanto se muestra `LaunchBackground`. No existe un `DatabaseProvider` ni se usa
`useMigrations` de Drizzle en el dispositivo.

### `initializeDatabase()`

1. Crea el directorio `SQLite/` si falta.
2. Si `arbolec.db` no existe o pesa menos de 100 KB, copia el asset `assets/arbolec.db`
   (`FileSystem.downloadAsync`, que soporta `asset://` en Android release).
3. Cierra la conexión abierta al cargar el módulo y abre una nueva (en Android con New Architecture
   el handle inicial puede ser inválido).
4. `PRAGMA foreign_keys = ON`, detección de esquemas antiguos (p. ej. `tb_arbol` con `idSitio` sin
   `idSitioSeccion` → re-seed de tablas de catálogo) y `ALTER TABLE` idempotentes para columnas de
   tablas del servidor.

### `runSchemaSyncMigrations()` (`runtimeMigration.ts`)

- Recorre `LOCAL_TABLES` (borradores `*_local`, jerarquía de sitios, `tb_arbol`, `tb_caracteristica`,
  `tb_inconveniente`, `tb_arbol_sync_skip`…), obtiene las columnas esperadas con `getTableConfig` de
  Drizzle y las compara con `PRAGMA table_info`.
- Aplica `ALTER TABLE ... ADD COLUMN` para las que faltan y `ensureIndexes` para los índices Drizzle.
- Guarda un hash del esquema para no repetir la verificación si no cambió.
- Tipos: `integer()` plano → afinidad INTEGER, `text()` → TEXT. Las columnas booleanas añadidas
  por ALTER en instalaciones antiguas pueden tener afinidad TEXT: en SQL crudo usar
  `CAST(COALESCE(col, 0) AS INTEGER)`.

## 4. Cómo cambiar el esquema

1. Editar el archivo correspondiente en `src/db/schema/`.
2. Si la tabla es nueva y debe crearse/migrarse en dispositivos, añadirla a `LOCAL_TABLES`
   (`runtimeMigration.ts`). Para tablas de catálogo del servidor, revisar también el DDL/ALTER de
   `initializeDatabase()`.
3. Si el dato llega por sync, subir el contrato de versión correspondiente en
   `src/sync/LocalVersionStore.ts` (ver [BD_DOCUMENTATION.md](./BD_DOCUMENTATION.md)).
4. Nunca hacer `DROP` de tablas con datos del usuario: comprobar `COUNT(*)` y migrar con `ALTER`.
5. Para regenerar la base empaquetada: `npm run db:generate` (opcionalmente `npx drizzle-kit generate`
   antes, para actualizar `src/db/migrations/`). Cambiar el asset solo afecta a instalaciones nuevas
   o con base menor a 100 KB.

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
