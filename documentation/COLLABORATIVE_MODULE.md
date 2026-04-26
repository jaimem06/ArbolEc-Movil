# Módulo de Registro Colaborativo (P2P Offline)

Este módulo permite que hasta **3 usuarios** trabajen simultáneamente en el registro de un mismo árbol en campo, sin necesidad de conexión a internet, utilizando una red local privada.

## 1. Arquitectura Técnica

El sistema utiliza una arquitectura **Master-Worker** (Maestro-Colaborador) basada en sockets TCP nativos:

-   **Transporte**: `react-native-tcp-socket` para comunicación de baja latencia.
-   **Descubrimiento**: Código QR + Hotspot Wi-Fi.
-   **Estado Global**: `Zustand` para gestión de sesiones y candados (locks).
-   **Sincronización Reactiva**: `Legend-State` para propagación de cambios en campos del formulario en tiempo real.

## 2. Roles y Funciones

### Maestro (Master)
-   **Responsabilidad**: Actúa como el servidor central de la sesión.
-   **Funciones**:
    -   Levanta el servidor TCP en el puerto `8888`.
    -   Genera el código QR de conexión (contiene su IP local).
    -   Gestiona el **Bloqueo Pesimista (Locks)**: Decide quién puede editar qué sección.
    -   Consolida todos los cambios recibidos de los Workers.
    -   Es el **único** que puede guardar el registro final en la base de datos local (SQLite).

### Colaborador (Worker)
-   **Responsabilidad**: Ayuda en la recolección de datos (ej. uno mide, otro analiza riesgos).
-   **Funciones**:
    -   Escanea el QR para unirse a la sesión del Master.
    -   Solicita permiso (Lock) para editar una sección específica.
    -   Envía actualizaciones en tiempo real al Master mientras escribe.

## 3. Protocolo de Mensajería (JSON-RPC)

Los dispositivos se comunican mediante mensajes JSON terminados en salto de línea (`\n`).

| Tipo de Mensaje | Dirección | Propósito |
| :--- | :--- | :--- |
| `JOIN` | W → M | Unirse a la sesión compartida. |
| `STATE_UPDATE` | M ↔ W | Sincronizar los valores de los campos del formulario. |
| `LOCK_GRANTED` | M → W | Informar que una sección está bloqueada por un usuario. |
| `LOCK_RELEASED`| M → W | Informar que una sección ha quedado libre para edición. |
| `FINISH_SESSION`| M → W | Finalizar la sesión (el Master ha guardado el registro). |

## 4. Sistema de Bloqueo (Pessimistic Locking)

Para evitar conflictos de edición (que dos personas escriban en el mismo campo al mismo tiempo), el sistema bloquea secciones completas:

1.  Cuando un usuario entra a un paso del registro (ej. Paso 3: Mediciones), los inputs de esa sección se activan.
2.  Automáticamente, el sistema informa a los demás dispositivos que esa sección está "En uso".
3.  En los otros dispositivos, los campos aparecerán con un icono de candado 🔒 y estarán deshabilitados (`editable={false}`).
4.  Al salir de la sección o terminar la sesión, el candado se libera.

## 5. Instrucciones de Uso

1.  **Preparación**: El Master debe activar el **Punto de acceso Wi-Fi (Hotspot)** de su celular. Los Workers deben conectarse a esa red Wi-Fi.
2.  **Iniciar**: En la pantalla de Registro, tocar el icono de grupo (`account-group`) en el encabezado.
3.  **Configurar**:
    -   El **Master** selecciona "Crear Sesión". Aparecerá un QR.
    -   Los **Workers** seleccionan "Unirse" y escanean el QR.
4.  **Trabajar**: Los datos ingresados por cualquier integrante aparecerán instantáneamente en todos los celulares.
5.  **Finalizar**: Solo el Master presiona "Registrar". Esto cerrará la sesión para todos y guardará el árbol.

---
*Este módulo maximiza la eficiencia en inventarios forestales de alta densidad.*
