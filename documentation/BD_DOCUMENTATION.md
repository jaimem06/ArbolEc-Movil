# Documentación: Implementación de Drizzle ORM (Offline-First)

## 1\. Resumen

Se ha implementado **Drizzle ORM** como la capa de acceso a datos para la persistencia local. Esta arquitectura reemplaza el uso previo de `AsyncStorage` (como `DatosArbolesMap`) por una base de datos **SQLite** relacional, con seguridad de tipos, permitiendo capacidades offline.

La integración utiliza `expo-sqlite` como el driver nativo, que ofrece un rendimiento y capacidades de migración modernas.

## 2\. Tecnologías:

  * **ORM:** `drizzle-orm` (El ORM principal).
  * **Driver SQLite:** `expo-sqlite` (Driver de base de datos nativo de Expo).
  * **Migraciones:** `drizzle-kit` (Herramienta de CLI para generar archivos SQL de migración basados en el esquema).

## 3\. Estructura de Archivos

Toda la configuración de la base de datos reside en `src/db/`:

```
src/
└── db/
    ├── migrations/   <-- (Generado por Drizzle Kit)
    │   ├── 0000_...sql
    │   └── meta/
    ├── schema/       <-- (Definición modular del esquema)
    ├── arbol.ts          (Contiene: tb_arbol)
    ├── caracteristica.ts (Contiene: tb_meta_caracteristica, tb_caracteristica)
    ├── categorias.ts     (Contiene: tb_categoria, tb_tipo_categoria)
    ├── descripciones.ts  (Contiene: tb_conservacion_uicn, tb_procedencia, tb_habito_crecimiento, tb_descripcion_especie)
    ├── especie.ts        (Contiene: tb_especie)
    ├── extras.ts         (Contiene: tb_favorito_arbol, tb_formula, tb_grupo_medicion, tb_inconveniente, tb_pseudonimo, tb_servicio_ecosistemico)
    ├── familia.ts        (Contiene: tb_familia)
    ├── geografia.ts      (Contiene: tb_provincia, tb_canton, tb_parroquia)
    ├── sitio.ts          (Contiene: tb_sitio)
    ├── usuario.ts        (Contiene: tb_tipo_solicitado, tb_rol, tb_usuario)
    └── views.ts          (Contiene: vw_location)
    ├── index.ts      <-- (Instancia y conexión de la DB)
    └── schema.ts     <-- (Exportador principal del esquema)
```

## 4\. Configuración

### 4.1. Configuración de Drizzle Kit

Se define un archivo de configuración en la raíz del proyecto para `drizzle-kit`. Este archivo le indica a la herramienta dónde encontrar el esquema y dónde guardar los archivos de migración SQL.

> `drizzle.config.ts`

```typescript
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dialect: "sqlite",
  driver: "expo",
});
```

### 4.2. Script de Package.json

Se añadió un script en `package.json` para facilitar la generación de migraciones.

```json
{
  "scripts": {
    "db:generate": "drizzle-kit generate"
  }
}
```

## 5\. Definición del Esquema (Schema)

El esquema de la base de datos, definido en `src/db/schema/`, es una traducción directa del DUMP SQL (`bdArbolEC.sql`) de MySQL a la sintaxis de Drizzle para SQLite.

### 5.1. Organización Modular

El esquema se dividió en archivos lógicos y se re-exportó desde `src/db/schema.ts` para mantener el código organizado.

### 5.2. Traducción de Tipos (MySQL -\> SQLite)

Se realizaron las siguientes conversiones de tipo notables:

  * **`INT AUTO_INCREMENT`**: Se usa `integer("id").primaryKey({ autoIncrement: true })`.
  * **`CHAR(36)` (UUIDs)**: Se usa `text("id", { length: 36 }).primaryKey()`.
  * **`BIT(1)` (Booleanos)**: Se usa `integer("habilitado", { mode: "boolean" })`.
  * **`TIMESTAMP`**: Se usa `integer("fecha_registro", { mode: "timestamp" })`.
  * **`DEFAULT CURRENT_TIMESTAMP`**: Se usa `default(sql`(strftime('%s', 'now'))`)`.
  * **`DECIMAL` / `FLOAT`**: Se usa `real("densidad")`.
  * **`ENUM(...)`**: Se usa `text("tipo", { enum: ["urbana", "rural"] })`.
  * **Foreign Keys e Índices**: Se utiliza el tercer argumento de `sqliteTable` (en la sintaxis de array moderna) para definir índices y relaciones.

### 5.3. Implementación de Vistas (Views)

La vista `vw_location` del SQL original se implementó usando `sqliteView` de Drizzle. Se optó por usar `sql` crudo dentro de la definición de la vista (`.as(sql`...`)`) porque es más legible y maneja directamente la lógica compleja de agregación (`MAX(CASE...)`) requerida.

Drizzle usará este SQL para generar la migración `CREATE VIEW` y proporcionará seguridad de tipos al consultar esta vista.

## 6\. Conexión y Migraciones en Runtime

### 6.1. Conexión de la Base de Datos

La conexión se centraliza en `src/db/index.ts`. Se utiliza `openDatabaseSync` de `expo-sqlite` para abrir (o crear) el archivo de base de datos `arbolec.db` y se envuelve con la instancia de Drizzle.

> `src/db/index.ts`

```typescript
import { drizzle } from "drizzle-orm/expo-sqlite";
import { openDatabaseSync } from "expo-sqlite";

const expoDb = openDatabaseSync("arbolec.db");
export const db = drizzle(expoDb);
```

### 6.2. Migraciones en Runtime (DatabaseProvider)

Para ejecutar las migraciones SQL generadas por `drizzle-kit` en el dispositivo del usuario, se creó un `DatabaseProvider`.

Este componente utiliza el hook `useDatabaseMigration` de `expo-sqlite/next` y `require.context` (de Metro/Webpack) para cargar todos los archivos `.sql` del directorio `src/db/migrations` y ejecutarlos en orden.

Este proveedor envuelve la aplicación (`AppNavigator`) en `App.tsx` o `index.ts`, asegurando que la base de datos esté migrada y lista antes de que la aplicación intente acceder a ella.

> `src/components/DatabaseProvider.tsx` (Fragmento)

```typescript
import React from "react";
import { useDatabaseMigration } from "expo-sqlite/next";
// ... (imports de UI)

// Cargar migraciones generadas por drizzle-kit
const migrations = require.context("../db/migrations", true, /\.sql$/);

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const { success, error } = useDatabaseMigration(migrations);

  if (error) {
    // Manejar error
  }

  if (!success) {
    // Mostrar pantalla de carga
  }

  return <>{children}</>;
}
```

## 7\. Flujo de Trabajo (Cómo se usa)

### 7.1. Flujo para modificar el esquema

1.  **Modificar Esquema:** Editar cualquier archivo en `src/db/schema/`.
2.  **Generar Migración:** Ejecutar `npm run db:generate`.
3.  **Verificar:** `drizzle-kit` creará un nuevo archivo `.sql` en `src/db/migrations` con los cambios (ej. `ALTER TABLE...`).
4.  **Ejecutar:** Reiniciar la aplicación. El `DatabaseProvider` detectará y ejecutará automáticamente la nueva migración en el dispositivo.

### 7.2. Lógica de Sincronización (Offline-First)

Esta arquitectura reemplaza `AsyncStorage` por la base de datos SQLite. La lógica de sincronización (ej. en `src/utils/syncService.ts`) ahora sigue este patrón:

1.  **Carga de Pantalla (ej. `MapScreen`)**:
      * Verifica el estado de la red (`NetInfo`).
2.  **Si está Offline**:
      * Consulta Drizzle: `db.select().from(vw_location)`.
      * Muestra los datos locales instantáneamente.
3.  **Si está Online**:
      * Ejecuta `syncApiToDb()`:
          * Llama a la API (`fetchTreesFromApi()`).
          * Ejecuta una transacción Drizzle: `db.transaction(async (tx) => { ... })`.
          * Borra datos antiguos: `tx.delete(trees)`.
          * Inserta datos frescos: `tx.insert(trees).values(apiTrees)`.
      * Muestra los datos frescos de la base de datos local (que ahora está sincronizada).

### 7.3. Consultar la Base de Datos

En cualquier parte de la aplicación (hooks, servicios, componentes), se puede importar `db` y `schema` para realizar consultas con seguridad de tipos:

```typescript
import { db } from "@db";
import { tb_arbol, vw_location } from "@db/schema";
import { eq } from "drizzle-orm";

// Obtener un árbol por código
const getArbol = async (codigo: string) => {
  return await db.select().from(tb_arbol).where(eq(tb_arbol.codigo, codigo));
}

// Obtener todas las ubicaciones usando la vista
const getLocations = async () => {
  return await db.select().from(vw_location);
}
```