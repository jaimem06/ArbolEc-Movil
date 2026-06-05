# Módulo de Registro Colaborativo P2P (Access Point)

Este módulo permite que **hasta 3 usuarios (1 Maestro y hasta 2 Workers)** trabajen simultáneamente en el registro de un mismo árbol en campo, sin necesidad de conexión a internet, utilizando una red local privada (Hotspot Wi-Fi). Se ha rediseñado para implementar un **Control de Acceso basado en Secciones (Tarjetas)**, reasignación dinámica de permisos y sincronización concurrente robusta.

## 1. Arquitectura Técnica y Tecnologías Utilizadas

El sistema emplea una arquitectura **Master-Worker** (Maestro-Colaborador) centralizada en el dispositivo que actúa como Access Point (Punto de acceso):

- **Transporte de Red**: Sockets TCP nativos mediante `react-native-tcp-socket` para comunicación bidireccional, persistente y de baja latencia.
- **Descubrimiento y Conexión**: Códigos QR generados dinámicamente con la IP y el puerto del servidor local del Maestro.
- **Gestión de Estado Global**: `Zustand` (`collabSlice.ts`) para el control de la red, lista de pares, roles de sesión, y registro de observaciones (CRDT).
- **Gestión de Formularios**: `Legend-State` (`CollabProvider.tsx`) para un manejo atómico y reactivo del estado del formulario, permitiendo actualizaciones de alto rendimiento en campos individuales sin renderizar toda la pantalla. Soporta **Smart Partial Merge** para campos anidados (ej. `fitosanitario.copa`) mediante notación por puntos, evitando pérdida de datos.
- **Tolerancia a Fallos y Auto-Reasignación**: Sistema de detección de caídas mediante monitoreo de sockets y eventos `PEER_DISCONNECTED`.

## 2. Sistema de Roles Especializados

El modelo de seguridad se basa en tres roles forestales especializados principales (`collabConstants.ts`). La unidad de medida para los bloqueos son las **Pantallas y Secciones (Cards)**, no los campos individuales:

1. **Rol Georreferencial**: Acceso a Pantalla 1 (Ubicación) y Pantalla 2 (Información general).
2. **Rol Dasométrico**: Acceso a Pantalla 3 (Medidas avanzadas).
3. **Rol Fitosanitario**: Acceso a Pantalla 4 (Enfermedades) y Pantalla 5 (Riesgos).
4. *Pantalla 6 (Revisión)* es de solo lectura para todos.

### Lógica de Asignación Automática y Resiliencia
En la pantalla de asignación, el Maestro selecciona qué rol primario (base) desempeñará cada integrante conectado mediante una **interfaz compacta y adaptable**. El diseño emplea contenedores flexibles (`flex wrap`) que acomodan automáticamente a todos los trabajadores en pantalla completa, mostrando nombres completos sin necesidad de desplazamiento horizontal (scroll), agilizando la gestión. Además, **el sistema es resiliente a la falta de integrantes o a las desconexiones**:

- **Fusión Automática (Menos de 3 usuarios)**: Si el Maestro inicia la sesión con solo 1 o 2 integrantes, el sistema ejecuta el algoritmo `autoAssignMissingRoles` (`collabUtils.ts`). Las pantallas del rol ausente son heredadas automáticamente siguiendo estas reglas:
  1. Si falta **Dasométrico**, sus pantallas pasan a **Georreferencial**.
  2. Si falta **Fitosanitario**, sus pantallas pasan a **Dasométrico** (si no existe, a Georreferencial).
  3. Si falta **Georreferencial**, sus pantallas pasan a **Dasométrico** (si no existe, a Fitosanitario).

### Validación Dinámica de Permisos en Red
Anteriormente la red bloqueaba los datos basándose rígidamente en el título principal del usuario. Ahora el motor de red (`CollabProvider.tsx`) escanea dinámicamente los **candados de pantalla (roleLocks)** que el usuario posee en tiempo real. 
- Al transmitirse una actualización de red (`STATE_UPDATE`), el paquete incluye ahora de forma estricta el identificador nominal del usuario (`msg.senderName`).
- El nodo receptor cruza este `senderName` contra el mapa global de `roleLocks`. Si el usuario `Dasométrico` heredó las pantallas 4 y 5 (`Fitosanitario`), el motor receptor validará que los candados le pertenecen a ese nombre específico, permitiendo inyectar los datos en la base local sin pérdida de información heredada.

### Tolerancia Mejorada a Suspensión (Doze Mode y Cámara)
Para combatir el modo de suspensión profunda de Android/iOS (cuando los dispositivos bloquean su pantalla o abren aplicaciones nativas pesadas como la **Cámara**), el gestor de sockets (`CollabManager.ts`) ha sido reforzado drásticamente:
- **Detección de Suspensión por Delta Matemático**: En lugar de confiar en eventos asíncronos (`AppState`), el "latido de corazón" (Heartbeat) de 10 segundos calcula dinámicamente su propio tiempo de ejecución (`deltaTick`). Si detecta que estuvo "congelado" por más de 15 segundos (debido al Doze Mode o uso de la cámara), el sistema omite inteligentemente el chequeo de desconexión, evitando falsos positivos de pérdida de conexión y manteniendo vivo el estado.
- **Gracia de Reconexión de 30s**: Los trabajadores cuentan con una ventana masiva de 30 segundos (congelables en background) para abrir la cámara, tomar fotos y retornar sin que se cierre su sesión localmente.
- **Supresión de Alertas en Maestro**: El dispositivo Maestro ha sido configurado para no lanzar modales bloqueantes de "Usuario Desconectado" inmediatamente, previniendo alarmar al Líder por desconexiones rutinarias del sistema operativo.

### Reconexión Constante y Gestión de Memoria de Pares
- **Protección contra Condiciones de Carrera (TCP Bind)**: La creación de sesiones maestras cuenta con un blindaje contra intentos superpuestos. Si el usuario reinicia rápidamente la sesión o el puerto está ocupado (error `EADDRINUSE`), el gestor `CollabManager` cancela proactivamente los temporizadores de reintento (`retryTimer`) y aniquila subprocesos de conexión "zombie". Esto garantiza que la aplicación no degrade su rol a `none` por culpa de procesos fantasma, asegurando que la transmisión de tareas y el broadcast P2P nunca se interrumpa internamente.
- **Cierre Limpio de Trabajadores (Prevención de ECONNREFUSED)**: Cuando el Maestro finaliza una sesión de forma intencional (transmitiendo el mensaje `FINISH_SESSION`), los clientes (Trabajadores) interceptan este evento para apagar proactivamente todo su motor de red interno. Esto previene que los trabajadores interpreten el cierre del socket como un error de conexión, bloqueando así los bucles infinitos de reconexión fallida (`ECONNREFUSED`) y reduciendo el consumo de batería.
- **Memoria de Identidad (Name Caching)**: Al desconectarse bruscamente, el `CollabManager` guarda en memoria la identidad real del usuario (`senderName`). Al reconectarse (incluso si cambia su puerto IP dinámico), transmite esta identidad exacta, permitiendo que el servidor Master localice su nodo anterior y lo reactive (pasando de rojo a verde) sin clonar ni generar usuarios duplicados ("Worker").
- **Expulsión Definitiva (`removePeerCompletely`)**: Para casos de abandono real de la cuadrilla, el Maestro dispone de un mecanismo de eliminación permanente en el Modal de Equipo. Al presionar el botón de eliminar sobre un usuario offline, se purga de la lista, e internamente **se liberan forzosamente todos los bloqueos (roleLocks)** de las pantallas que tenía bajo su control, permitiendo reasignar sus tareas inmediatamente.

## 3. Feedback Visual y Bloqueo a Nivel de Tarjeta (SectionCard)

Para evitar una interfaz fragmentada, el bloqueo y la señalización visual se gestionan a nivel del contenedor principal de la interfaz: el componente `SectionCard`.

- **Identificación de Permisos**: La tarjeta consume los datos de `roleLocks` (ej. `step-4`). Si el usuario actual no es el dueño de esa sección, se interceptan todos los toques mediante `pointerEvents="none"` aplicados a la tarjeta completa.
- **Bordes Dinámicos**:
  - **Borde Verde Brillante**: Si la tarjeta corresponde al rol del usuario actual, se ilumina con un marco verde neón para guiar su atención hacia dónde debe trabajar.
  - **Borde Rojo Intenso**: Si la tarjeta está bloqueada (le pertenece a otra persona), recibe un marco rojo de alerta con opacidad de fondo.
- **Banner Minimalista**: En la parte superior de cada tarjeta aparece un elegante listón que indica clara y directamente: *"Tu sección - [Tu Rol]"* o *"Asignado a: [Nombre del Otro Usuario] ([Su Rol])"*.

## 4. Protocolo de Mensajería (TCP / JSON)

Los datos se transmiten serializados en JSON con un delimitador personalizado `###EOM###` (End Of Message) para evitar la fragmentación de paquetes TCP grandes. El motor de red es capaz de construir estructuras anidadas completas (ej. convertir `{'fitosanitario.copa': 'Irregular'}` a un objeto JSON profundo `{ fitosanitario: { copa: 'Irregular' } }`) justo antes de su serialización, lo que garantiza que los campos anidados sobrevivan el transporte a través del Socket TCP.

| Tipo | Dirección | Propósito |
| :--- | :--- | :--- |
| `JOIN` / `RECONNECT` | W → M | El Worker se conecta/reconecta enviando su identificador y nombre. |
| `PEER_DISCONNECTED` | Evento M | Evento local del Maestro cuando se detecta el cierre de un socket de Worker. Dispara redistribución. |
| `ROLE_ASSIGNMENT`| M → W | Distribuye la lista de pares y los candados correspondientes a cada sección y rol, además del estado global de `pipelineMode`. Activa la UI restrictiva. |
| `STATE_UPDATE` | M ↔ W | Envía el estado del formulario parcial. Obligatoriamente inyecta `senderName` y `senderSpecializedRole` para que el receptor verifique la autoría cruzando con `roleLocks`. |
| `OBS_SYNC` | M ↔ W | Sincroniza la bitácora de observaciones concurrente (CRDT). |
| `FINISH_SESSION` | M → W | Finaliza la sesión por decisión del Maestro. |

## 5. Sincronización Avanzada de Fotografías y CRDT
El sistema de transmisión P2P soporta captura, marcado interactivo y transmisión de fotografías en alta resolución para **todos los roles**, resolviendo las deficiencias de los CRDT tradicionales en campos de medios pesados:
- **Prevención de Bucles de Transmisión (Base64 Delta)**: Las fotos locales (ej. `ImagePicker`) se codifican a Base64 y se envían por la red. Para evitar envíos recursivos (cuellos de botella por I/O), el nodo emisor mantiene un mapa interno (`syncedLocalUris`). Una foto se convierte a Base64 una única vez; las actualizaciones posteriores del formulario transmiten únicamente el nombre de archivo como una referencia de texto ultraligera.
- **Protección de Rutas Locales y Alta Resolución**: Al recibir actualizaciones de otros dispositivos, el nodo receptor mapea los nombres de archivo entrantes contra su propio almacenamiento. Si detecta que la foto es propia, conserva su ruta local intacto sin sobrescribirlo con la ruta temporal de caché (`collab_tmp`) generada en el dispositivo destino.
- **Bitácora Concurrente de Observaciones**: Para la colaboración escrita sin conflictos:
  - Se mantiene un arreglo *append-only* de observaciones (`{ id, author, text, timestamp }`).
  - Los comentarios usan UUIDs. En un `OBS_SYNC`, los IDs se fusionan descartando duplicados y ordenando cronológicamente, mostrándose en un chat lateral unificado.

## 6. Flujo Práctico Consolidado
1. **Configuración**: El Maestro activa el Hotspot y los Workers leen el QR.
2. **Asignación Flexible**: El Maestro asigna roles base. El sistema rellena los huecos si faltan usuarios.
3. **Colaboración Guiada**: Las `SectionCards` se pintan de verde o rojo según corresponda, habilitando o bloqueando las interacciones a nivel de contenedor.
4. **Resiliencia P2P**: Si "Ana" (Fitosanitario) pierde la señal, el Maestro redistribuye silenciosamente sus pantallas a "Juan" (Dasométrico). Las tarjetas de Juan que antes eran rojas se vuelven verdes y se desbloquean.
5. **Cierre**: El Maestro aprueba la revisión general y persiste los datos en su disco local.
## 7. Modo Pipeline (Multilote)

El modo **Pipeline** optimiza la captura masiva de datos en campo permitiendo un trabajo continuo mediante colas de árboles asíncronas. Para comprender los detalles de diseño, arquitectura técnica (Zustand/TCP) y el comportamiento de sus componentes gráficos adaptativos (TreeQueueBar, PipelineReviewStep), por favor consulte el documento dedicado:

👉 **[Documentación del Módulo Pipeline](./PIPELINE_MODULE.md)**
