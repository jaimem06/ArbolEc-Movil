# Implementación de Registro Local y Pantalla "Mis Registros"

### Base de Datos y ORM
La implementación utiliza **SQLite** como motor de base de datos local y **Drizzle ORM** para la interacción tipada y segura.

### Esquema: `tb_arbol_local`
Se creó una nueva tabla `tb_arbol_local` en `src/db/schema/local_drafts.ts` diseñada para almacenar los borradores y registros locales.

**Estructura de campos:**
*   **Identificación y Ubicación (Paso 1):** Campos obligatorios como `parroquia`, `tipoSitio`, `sitio`, `lat`, `lng`. *La altitud es opcional.*
*   **Información General (Paso 2):** `familia`, `especie`, `nombreComun`, `colector` son obligatorios. Las fotografías se almacenan como un arreglo JSON de URIs locales.
*   **Mediciones (Paso 3):** Todos los campos de medición (`altura`, `diametro`, `copa`, etc.) son obligatorios para garantizar la calidad del dato.
*   **Fitosanitario y Riesgos (Pasos 4 y 5):** Todos los campos son opcionales.
*   **Metadatos:** Se añaden automáticamente `fechaRegistro`, `estadoActual` (Default: "Vivo") y `estadoRegistro` (Default: "No verificado").

## 1. Servicios Implementados

### `localTreeService.ts`
Ubicado en `src/modules/drawer/presentation/screens/RegisterTree/data/`, este servicio maneja la lógica de negocio:

*   **`saveLocalTree(form)`**: Recibe el objeto del formulario completa, transforma los datos (ej. serialización de fotos) y realiza la inserción en la base de datos usando Drizzle.
*   **`getLocalTrees()`**: Realiza una consulta `SELECT` a la tabla local, ordenando los resultados por fecha de registro descendente (lo más reciente primero).

## 2. Cambios en la Interfaz de Usuario (UI)

### Nueva Pantalla: Mis Registros (`MyRecordsScreen`)
*   **Ubicación:** Accesible desde el menú lateral (Drawer) bajo la opción "Mis Registros".
*   **Funcionalidad:** Muestra una lista de tarjetas con la información clave de cada árbol registrado localmente (Especie, Nombre Común, Sitio, Fecha).
*   **Diseño:** Tarjetas minimalistas con sombra suave, badge de estado "PENDIENTE" y diseño responsivo.

### Actualización: Registro de Árbol (`RegisterTreeScreen`)
1.  **Nuevo Paso de Revisión:** Se añadió un sexto paso al formulario (`StepReview`) que presenta un resumen detallado de todos los datos ingresados para validación final por parte del usuario.
2.  **Confirmación de Envío:** Al pulsar "Registrar", se muestra una alerta de confirmación nativa.
3.  **Flujo Post-Registro:** Al confirmar, se invoca `saveLocalTree`. Si es exitoso, una alerta informa al usuario y la navegación lo redirige automáticamente a la pantalla "Mis Registros".

## 5. Guía de Uso del Flujo

1.  **Navegación:** Ir al menú lateral y seleccionar **"Registro de Árbol"**.
2.  **Llenado de Datos:** Completar los pasos 1 al 5 (Ubicación, General, Mediciones, Fitosanitario, Riesgos).
3.  **Revisión:** En el paso 6, verificar que toda la información mostrada sea correcta.
4.  **Registro:** Presionar el botón **"Registrar"** y confirmar en el diálogo emergente.
5.  **Verificación:** La app redirigirá a **"Mis Registros"**, donde aparecerá el nuevo árbol en la lista con estado Pendiente.
