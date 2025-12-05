# Implementación de Base de Datos Local (SQLite)

Este documento detalla la implementación de la base de datos local utilizando **SQLite** y **Drizzle ORM** en la aplicación React Native.

## 1. Tecnologías Utilizadas

*   **SQLite**: Motor de base de datos ligero y autónomo, ideal para aplicaciones móviles.
*   **Expo SQLite (`expo-sqlite`)**: Biblioteca que proporciona acceso a la base de datos SQLite en dispositivos nativos (iOS/Android).
*   **Drizzle ORM (`drizzle-orm`)**: Un ORM (Object-Relational Mapping) moderno y ligero para TypeScript. Se utiliza para definir el esquema de la base de datos, realizar consultas y gestionar migraciones de manera segura y tipada.
*   **Better SQLite3 (`better-sqlite3`)**: Utilizado exclusivamente en los scripts de generación de datos (`scripts/generate-db.ts`) para ejecutar en el entorno de Node.js (PC) durante el desarrollo.

## 2. Estructura de Archivos

La lógica de la base de datos se encuentra organizada principalmente en `src/db` y `src/modules/database`.

### A. Configuración e Inicialización

*   **`src/modules/database/config.ts`**:
    *   Este es el punto de entrada principal para la base de datos en la aplicación.
    *   **Función `initializeDatabase()`**: Se encarga de preparar la base de datos al iniciar la app.
        *   Verifica si el archivo de base de datos (`arbolec.db`) existe en el sistema de archivos del dispositivo.
        *   Si no existe, o si es una versión antigua (detectada por tamaño), copia el archivo pre-poblado desde `assets/arbolec.db` al directorio de documentos de la aplicación.
    *   Exporta la instancia `db` de Drizzle, que se utiliza en toda la aplicación para realizar consultas.

*   **`src/db/index.ts`**:
    *   Archivo barril que exporta la instancia de la base de datos y asegura que el nombre de la base de datos sea consistente.

### B. Definición del Esquema (`src/db/schema/`)

En este directorio se definen las tablas y vistas de la base de datos utilizando la sintaxis de Drizzle. Cada archivo agrupa tablas relacionadas:

*   **`arbol.ts`**: Define la tabla principal `tb_arbol`. Contiene la información central de cada árbol (código, especie, sitio, fecha de registro, etc.).
*   **`caracteristica.ts`**:
    *   `tb_meta_caracteristica`: Catálogo de tipos de datos (ej. DAP, Altura, Coordenadas).
    *   `tb_caracteristica`: Almacena los valores específicos de cada característica para cada árbol (modelo Entidad-Atributo-Valor).
*   **`especie.ts`**: Define `tb_especie` (nombres científicos) y su relación con familias.
*   **`familia.ts`**: Define `tb_familia`.
*   **`sitio.ts`**: Define `tb_sitio` (ubicaciones, secciones, parques).
*   **`geografia.ts`**: Define `tb_parroquia`, `tb_canton`, `tb_provincia`.
*   **`categorias.ts`**: Define `tb_categoria` y `tb_tipo_categoria`. Usado para catalogar problemas de salud (plagas, enfermedades).
*   **`extras.ts`**: Tablas adicionales como `tb_inconveniente` (problemas de salud reportados), `tb_pseudonimo` (nombres comunes), `tb_favorito_arbol`.
*   **`views.ts`**:
    *   **`vw_location`**: Una vista SQL optimizada para el mapa. Pre-calcula las coordenadas (latitud/longitud) extrayéndolas de la tabla `tb_caracteristica` para un acceso rápido.

## 3. Generación de Datos (`scripts/`)

Dado que la aplicación funciona con una estrategia "Local-First" (primero local), necesitamos enviar la aplicación con una base de datos pre-cargada.

*   **`scripts/generate-db.ts`**:
    *   Este script se ejecuta en la computadora de desarrollo (no en el teléfono).
    *   **Propósito**: Convierte un volcado SQL de MySQL (`src/assets/bd/noviembre_20.sql`) a una base de datos SQLite.
    *   Lee el archivo `.sql` línea por línea.
    *   Transforma la sintaxis de MySQL a SQLite (ej. tipos de datos, comillas).
    *   Inserta los datos en un archivo local `arbolec.db`.
    *   Este archivo generado se coloca luego en `assets/` para ser empaquetado con la app.

## 4. Estrategia de Uso "Local-First"

La aplicación está diseñada para priorizar la velocidad y el funcionamiento offline.

### Flujo de Datos (Ejemplo: Mapa)

1.  **Componente**: `MapComponent.tsx` solicita datos.
2.  **Servicio**: `src/utils/mapService.ts`.
3.  **Paso 1 (Local)**: Llama a `fetchLocalTreeLocations()`.
    *   Consulta la vista `vw_location` en SQLite.
    *   Si hay datos, los muestra inmediatamente.
4.  **Paso 2 (Remoto)**: Si no hay datos locales (o si se requiere actualización), llama a la API del servidor.
5.  **Detalles**: Al hacer clic en un árbol:
    *   `fetchLocalTreeDetailById(id)` realiza un `JOIN` complejo entre `tb_arbol`, `tb_especie`, `tb_pseudonimo` (para nombre común), `tb_sitio`, `tb_caracteristica` (para DAP/Altura) y `tb_inconveniente` (para salud).

### Ventajas de esta implementación

*   **Velocidad**: Las consultas locales son casi instantáneas (ms) vs llamadas de red (segundos).
*   **Offline**: La app es completamente funcional sin internet (ver mapa, ver detalles, buscar árboles).
*   **Sincronización**: La estructura permite a futuro implementar sincronización bidireccional si fuera necesario.
