# Flujo Técnico Detallado: Guardado de Árbol Local

Este documento detalla el proceso técnico que ocurre cuando se guarda un árbol en modo local (offline) dentro de la aplicación.

## Vista General

El proceso de registro local se maneja en el servicio `localTreeService.ts` mediante la función `saveLocalTree`, la cual orquesta una transacción de base de datos para asegurar la integridad de los datos en múltiples tablas relacionales (`drizzle-orm` + `expo-sqlite`).

## 1. Inicio de la Transacción
Para garantizar la atomicidad (o se guardan todos los datos o ninguno), todo el proceso se envuelve en una transacción:
```typescript
await db.transaction(async (tx) => { ... });
```

## 2. Registro del Sitio Local (`tb_sitio_local`)
Antes de guardar el árbol, se debe crear o registrar el sitio asociado.
- **Tabla:** `tb_sitio_local`
- **Datos Insertados:** `nombre`, `tipo`, `acronimoSitio`, `seccion`, `idParroquia` (opcional).
- **Retorno:** Se obtiene el `id_s` generado automáticamente por SQLite.
- **Nota:** Se usa una tabla local para no depender de la sincronización de la tabla `tb_sitio` principal.

## 3. Generación de Identificador Único (UUID)
Se genera un identificador único universal (UUID) para el árbol.
- **Propósito:** Este `treeUUID` será la llave foránea (`idArbol`) que vinculará las características e inconvenientes con el árbol padre, replicando el comportamiento del backend.
- **Función:** `generateUUID()` (generación hexadecimal aleatoria).

## 4. Registro del Árbol (`tb_arbol_local`)
Se crea el registro principal del árbol usando el ID del sitio y el UUID generado.
- **Tabla:** `tb_arbol_local`
- **Campos Clave:**
    - `id_a`: El UUID generado.
    - `idSitio`: El ID del sitio creado en el paso 2.
    - `codigo`: Temporalmente se usa el acrónimo/código generado.
    - `esLocal`: `true` (bandera para identificar registros offline).
    - `sincronizado`: `false` (bandera para el proceso de sincronización futura).
    - `idUsuarioHabilito`: Se usa un placeholder o ID de usuario si está disponible.
- **Validaciones:** Se han relajado las restricciones de llaves foráneas (Foreign Keys) para `idUsuarioHabilito` e `idEspecie` para permitir el guardado offline incluso si esos catálogos no están perfectamente sincronizados.

## 5. Registro de Pseudónimo (`tb_pseudonimo_local`)
Si el usuario ingresó un nombre común manual.
- **Tabla:** `tb_pseudonimo_local`
- **Acción:** Se guarda el nombre común asociado al `idEspecie` si existe. Esto permite mostrar el nombre personalizado en la lista local.

## 6. Registro de Características (`tb_caracteristica_local`)
Se iteran los valores del formulario y se guardan en una tabla vertical (KeyValue) para replicar la estructura del servidor.
- **Tabla:** `tb_caracteristica_local`
- **Mapeo (Formulario -> ID Meta Característica):**
    - `altitud` -> ID 1
    - `lng` (Longitud) -> ID 2
    - `lat` (Latitud) -> ID 3
    - `circunferencia` (CAP) -> ID 4
    - `diametro` (DAP) -> ID 5
    - `alturaTotal` -> ID 6
    - `alturaComercial` -> ID 7
    - Otros: Copa, Follaje, Madurez, etc.
- **Relación:** Cada fila se vincula al árbol mediante `idArbol` (UUID).

## 7. Registro de Inconvenientes (`tb_inconveniente_local`)
Se registran los datos de salud, plagas y riesgos.
- **Tabla:** `tb_inconveniente_local`
- **Mapeo:**
    - Fitosanitario (Raíz, Fuste, etc.)
    - Riesgos (Caída, Construcciones, etc.)
    - Enfermedades y Plagas.
- **Relación:** Se vincula al árbol mediante `idArbol` (UUID).
- **Almacenamiento:** El valor real (texto o selección) se guarda en la columna `inforExtra`, mientras que `key` identifica el tipo de inconveniente.

## Diagrama de Relación Local
```mermaid
graph TD
    Arbol[tb_arbol_local] -->|idSitio| Sitio[tb_sitio_local]
    Caracteristica[tb_caracteristica_local] -->|idArbol| Arbol
    Inconveniente[tb_inconveniente_local] -->|idArbol| Arbol
    Pseudonimo[tb_pseudonimo_local] -.->|idEspecie| Arbol
```

Este diseño asegura que la estructura de datos local sea **relacional y robusta**, facilitando enormemente la futura sincronización con la base de datos central en la nube.
