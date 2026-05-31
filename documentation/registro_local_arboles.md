# Documentación de Registro Local de Árboles (Offline)

Este documento detalla la estructura y lógica implementada para el manejo de la base de datos local, diseñada para replicar la estructura relacional del servidor ("Online") y soportar la sincronización futura.

## 1. Objetivo

Permitir el registro de árboles sin conexión a internet manteniendo la integridad de los datos y siguiendo la misma lógica relacional que el backend. Esto facilita la sincronización posterior y asegura que no se pierdan datos complejos (como mediciones múltiples o riesgos).

## 2. Esquema de Base de Datos (`src/db/schema/local_drafts.ts`)

Se han creado tablas "espejo" de las tablas principales del servidor para almacenar borradores locales.

### 2.1. `tb_arbol_local`
Es una copia exacta de la tabla `tb_arbol` del servidor, con dos columnas adicionales para control interno:
*   **Columnas principales**: `idInterno` (PK), `id_a` (UUID), `codigo`, `idEspecie`, `idSitio`, `colectorRegistro`, etc.
*   **Columnas extra**:
    *   `esLocal` (boolean): Indica que el registro fue creado en el dispositivo.
    *   `sincronizado` (boolean): `false` por defecto. Se pondrá en `true` cuando se suba al servidor.

### 2.2. Tablas Auxiliares
Para soportar la misma complejidad que el registro online, se usan tablas relacionales en lugar de guardar todo en un solo objeto JSON:

*   **`tb_sitio_local`**: Almacena la ubicación (Sitio, Tipo, Parroquia) localmente.
*   **`tb_caracteristica_local`**: Almacena las mediciones (DAP, Altura, Coordenadas, etc.).
    *   Usa un modelo **Clave-Valor**.
    *   Columna `key` (texto): Guarda el identificador del campo (ej: 'altitud', 'dap'). Esto es crucial porque offline no siempre tenemos los IDs de metadatos del servidor.
    *   Columna `valor` (texto): El valor ingresado.
*   **`tb_inconveniente_local`**: Almacena el estado fitosanitario, riesgos y plagas.
    *   Similar a características, usa `key` e `inforExtra` para guardar los valores.
*   **`tb_pseudonimo_local`**: Almacena nombres comunes nuevos ingresados localmente.

## 3. Lógica del Servicio (`localTreeService.ts`)

### 3.1. Guardado (`saveLocalTree`)
El proceso de guardado imita los pasos del registro online, ejecutándose dentro de una **transacción** para asegurar que se guarde todo o nada:

1.  **Sitio**: Se inserta el sitio en `tb_sitio_local` y se obtiene su ID.
2.  **Árbol**:
    *   Se genera un UUID único localmente para `id_a`.
    *   Se guarda el árbol en `tb_arbol_local` vinculándolo al ID del sitio.
3.  **Pseudónimo**: Si hay un nombre común nuevo, se guarda en `tb_pseudonimo_local`.
4.  **Características**:
    *   Se recorre el formulario y se mapean los campos (altura, latitud, etc.) a la tabla `tb_caracteristica_local` usando sus claves correspondientes (`ht`, `lat`, etc.).
5.  **Inconvenientes**:
    *   Se guardan los riesgos y estados de salud en `tb_inconveniente_local`.

### 3.2. Obtención de Datos (`getLocalTrees`)
Esta función reconstruye la información para que la pantalla "Mis Registros" pueda mostrarla correctamente:

1.  Realiza una consulta a `tb_arbol_local`.
2.  Hace **JOINS** con `tb_sitio_local` (para el nombre del sitio) y con las tablas maestras `tb_especie`/`tb_familia` (para nombres científicos).
3.  **Hidratación (Hydration)**: Para cada árbol recuperado, hace sub-consultas a `tb_caracteristica_local` e `tb_inconveniente_local` para "aplanar" los datos y convertirlos de nuevo al formato que espera la UI (ej: convertir la fila `key='ht', valor='10'` a la propiedad `alturaTotal: '10'`).

## 4. Ventajas de esta Estructura

*   **Consistencia**: Al usar UUIDs y tablas separadas, la estructura es idéntica a la que espera el servidor.
*   **Robustez**: No dependemos de un JSON gigante que puede corromperse o ser difícil de consultar.
*   **Sincronización**: Cuando se implemente la subida de datos, será muy sencillo leer de estas tablas y enviar las peticiones al API paso a paso (Sitio -> Árbol -> Features).
